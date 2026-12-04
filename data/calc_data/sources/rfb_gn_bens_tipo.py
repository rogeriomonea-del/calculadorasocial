"""Bens e direitos por tipo (Grandes Números DIRPF 2025, AC 2024) → `bens_por_tipo.parquet`.

Lê a Tab20 ("Valor dos bens e direitos por grupo, tipo e localização"). Entram os grupos que
interessam à liquidez: "04 - Aplicações e Investimentos", "06 - Depósito à Vista e Numerário",
"07 - Fundos" (todos os tipos) e, do grupo "03 - Participações Societárias", só o tipo
"01 - Ações (inclusive as listadas em bolsa)". São totais de valor declarado (31/12/2024, custo de
aquisição, não valor de mercado) de todos os declarantes, sem contagem de pessoas. VGBL e previdência
estão no grupo 99 (fora desta tabela); o grupo "Financeiros" dos centis (`financeiros_centil`) não é
definido pela Receita e esta tabela não prova de quais grupos ele é feito.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import openpyxl  # type: ignore[import-untyped]
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

from calc_data.erros import LayoutInesperado
from calc_data.fonte import Falha, Fonte
from calc_data.log import evento
from calc_data.sources import rfb_grandes_numeros as gn

ID = "rfb_gn_bens_tipo"
TABELA = "bens_por_tipo"
DATASET = "RFB_GN_AC2024_TAB20"
ABA = "Tab20"
TITULO = (
    "Tabela 20 - Resumo das declarações. Valor dos bens e direitos por grupo, tipo e localização. "
    "Valores em R$"
)
CABECALHO = ("Grupo", "Tipo do Bem/Direito", "Valor_Brasil", "Valor_Exterior")
PRIMEIRA_LINHA = 3
LINHAS_DE_DADOS = 62  # linhas 3 a 64
GRUPOS = ("04 - Aplicações e Investimentos", "06 - Depósito à Vista e Numerário", "07 - Fundos")
GRUPO_ACOES = "03 - Participações Societárias"
TIPO_ACOES = "01 - Ações (inclusive as listadas em bolsa)"
TOL_REAIS = 1.0
NOTA = (
    "valor declarado em 31/12/2024 (custo de aquisição), não de mercado; soma de todos os declarantes "
    "(sem número de pessoas); valor_total = Brasil + Exterior"
)
COLUNAS: tuple[str, ...] = (
    "dataset_id", "ano_ref", "fonte", "url", "localizacao", "grupo_codigo", "grupo", "tipo_codigo", "tipo",
    "valor_brasil_brl", "valor_exterior_brl", "valor_total_brl", "moeda", "base_preco", "notas",
)  # fmt: skip


def _codigo(rotulo: str) -> str:
    cod, _, resto = rotulo.partition(" - ")
    if not cod.isdigit() or not resto:
        raise LayoutInesperado(f"{ABA}: rótulo sem código numérico: {rotulo!r}")
    return cod


def _num(v: Any, ref: str) -> float:
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        raise LayoutInesperado(f"{ABA}!{ref}: esperado número, veio {v!r}")
    return float(v)


def tipos(caminho: Path) -> pd.DataFrame:
    livro = openpyxl.load_workbook(caminho, read_only=True, data_only=True)
    try:
        if ABA not in livro.sheetnames:
            raise LayoutInesperado(f"{caminho.name}: sem a aba {ABA}")
        linhas = list(livro[ABA].iter_rows(values_only=True))
    finally:
        livro.close()
    if not linhas or linhas[0][0] != TITULO:
        raise LayoutInesperado(f"{ABA}!A1: esperado {TITULO!r}, veio {linhas[0][0] if linhas else None!r}")
    if tuple(linhas[1][:4]) != CABECALHO:
        raise LayoutInesperado(f"{ABA}!A2:D2: esperado {CABECALHO}, veio {tuple(linhas[1][:4])}")
    dados = [
        (n, r) for n, r in enumerate(linhas, start=1) if n >= PRIMEIRA_LINHA and any(v is not None for v in r)
    ]
    if len(dados) != LINHAS_DE_DADOS:
        raise LayoutInesperado(f"{ABA}: esperadas {LINHAS_DE_DADOS} linhas de dados, vieram {len(dados)}")
    saida: list[dict[str, Any]] = []
    for n, r in dados:
        grupo, tipo = str(r[0]), str(r[1])
        if not (grupo in GRUPOS or (grupo == GRUPO_ACOES and tipo == TIPO_ACOES)):
            continue
        br, ext = _num(r[2], f"C{n}"), _num(r[3], f"D{n}")
        saida.append(
            {
                "dataset_id": DATASET,
                "ano_ref": gn.ANO_REF,
                "fonte": gn.FONTE_ID,
                "url": gn.ARQUIVO.url,
                "localizacao": f"{ABA}!A{n}:D{n}",
                "grupo_codigo": _codigo(grupo),
                "grupo": grupo,
                "tipo_codigo": _codigo(tipo),
                "tipo": tipo,
                "valor_brasil_brl": br,
                "valor_exterior_brl": ext,
                "valor_total_brl": br + ext,
                "moeda": "BRL",
                "base_preco": gn.BASE_ESTOQUE,
                "notas": NOTA,
            }
        )
    return pd.DataFrame(saida, columns=list(COLUNAS))


def extrair_de(caminho: Path, staging_dir: Path) -> list[str]:
    t = tipos(caminho)
    staging_dir.mkdir(parents=True, exist_ok=True)
    pq.write_table(pa.Table.from_pandas(t, preserve_index=False), staging_dir / f"{TABELA}.parquet")
    evento("tabela_gravada", fonte=ID, tabela=TABELA, linhas=len(t))
    return [TABELA]


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    return extrair_de(raw_dir / gn.ARQUIVO.nome, staging_dir)


def validar_tabela(t: pd.DataFrame) -> list[Falha]:
    falhas = []
    esperados = {*GRUPOS, GRUPO_ACOES}
    if set(t["grupo"]) != esperados:
        falhas.append(Falha("bens_tipo_grupos", TABELA, f"grupos {sorted(set(t['grupo']))}"))
    acoes = t[t["grupo"] == GRUPO_ACOES]
    if list(acoes["tipo"]) != [TIPO_ACOES]:
        falhas.append(Falha("bens_tipo_acoes", TABELA, "grupo 03 deve ter só o tipo de ações"))
    if t.duplicated(["grupo_codigo", "tipo_codigo"]).any():
        falhas.append(Falha("bens_tipo_unico", TABELA, "grupo/tipo duplicado"))
    cols = ["valor_brasil_brl", "valor_exterior_brl"]
    if (t[cols] < 0).any().any():
        falhas.append(Falha("bens_tipo_negativo", TABELA, "valor negativo"))
    if ((t["valor_brasil_brl"] + t["valor_exterior_brl"] - t["valor_total_brl"]).abs() > TOL_REAIS).any():
        falhas.append(Falha("bens_tipo_total", TABELA, "valor_total != Brasil + Exterior"))
    return falhas


def validar(diretorio: Path) -> list[Falha]:
    caminho = diretorio / f"{TABELA}.parquet"
    if not caminho.exists():
        return [Falha("tabela_ausente", TABELA, f"{caminho} não existe (rode extract de {ID})")]
    return validar_tabela(pq.read_table(caminho).to_pandas())


FONTE = Fonte(id=ID, arquivos=(gn.ARQUIVO,), extrair=extrair, validar=validar)
