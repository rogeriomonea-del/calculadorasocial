"""IBGE SIDRA 7526: limites superiores P5..P99 da renda domiciliar per capita a preços médios de 2025.

É a mesma variável da 7438 deflacionada pelo IBGE ("a preços médios do último ano"; o último ano é
2025). Grava a tabela auxiliar `sidra_7526.parquet` (recorte_geo, ano, percentil, valor, moeda,
base_preco + as 5 colunas de rastreabilidade; `fonte` é o id em fontes.csv) e serve de validação
cruzada: em 2025, 7526 == 7438. O ano de `base_preco` vem do maior período da tabela, ancorado em
ANO_BASE.
"""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from calc_data.erros import LayoutInesperado
from calc_data.fonte import Arquivo, Falha, Fonte
from calc_data.log import evento
from calc_data.schema import ler_distribuicoes
from calc_data.sources.sidra_7438 import DATASET as DATASET_7438
from calc_data.sources.sidra_7438 import LayoutSidra, ler_sidra, linhas_percentil

ID = "sidra_7526"
DATASET = "IBGE_SIDRA_7526"
TABELA = "sidra_7526"
URL = "https://apisidra.ibge.gov.br/values/t/7526/n1/all/n3/all/v/10838/p/all/c1019/all"
ARQUIVO = Arquivo(nome="sidra7526.json", url=URL, fonte_id=DATASET)
LAYOUT = LayoutSidra(tabela="7526", variavel="10838")
ANO_BASE = 2025  # "preços médios do último ano": o último ano de LAYOUT.anos
CHECAGEM = "sidra_7526_igual_7438"
COLUNAS: tuple[str, ...] = (
    "dataset_id",
    "ano_ref",
    "fonte",
    "url",
    "localizacao",
    "recorte_geo",
    "ano",
    "percentil",
    "valor",
    "moeda",
    "base_preco",
)
MOEDA = "BRL"


def tabela_auxiliar(linhas: list[dict[str, str]]) -> pd.DataFrame:
    percentis = linhas_percentil(linhas, LAYOUT.tabela)
    ultimo = max((int(r["D3N"]) for r in percentis), default=None)
    if ultimo != ANO_BASE:
        raise LayoutInesperado(
            f"SIDRA 7526: valores a preços médios do último ano; esperado {ANO_BASE}, veio {ultimo}"
        )
    base_preco = f"precos_medios_{ultimo}"
    saida = [
        {
            "dataset_id": DATASET,
            "ano_ref": int(r["D3N"]),
            "fonte": DATASET,
            "url": URL,
            "localizacao": f"t7526 v10838 c1019={r['D4N']} {r['D1N']} {r['D3N']}",
            "recorte_geo": r["D1N"],
            "ano": int(r["D3N"]),
            "percentil": float(r["D4N"][1:]),
            "valor": float(r["V"]),
            "moeda": MOEDA,
            "base_preco": base_preco,
        }
        for r in percentis
    ]
    return pd.DataFrame(saida, columns=list(COLUNAS))


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    tabela = tabela_auxiliar(ler_sidra(raw_dir / ARQUIVO.nome, LAYOUT))
    staging_dir.mkdir(parents=True, exist_ok=True)
    tabela.to_parquet(staging_dir / f"{TABELA}.parquet", index=False)
    evento("tabela_gravada", fonte=ID, tabela=TABELA, linhas=len(tabela))
    return [TABELA]


def validar(diretorio: Path) -> list[Falha]:
    """Em ANO_BASE, 7526 == 7438 em todos os recortes e percentis; falha se faltar uma das tabelas."""
    aux = diretorio / f"{TABELA}.parquet"
    if not aux.exists():
        return [Falha("tabela_ausente", TABELA, f"{aux} não existe (rode fetch/extract de {ID})")]
    try:
        dist = ler_distribuicoes(diretorio)
    except FileNotFoundError:
        dist = None
    if dist is None or not (dist["dataset_id"] == DATASET_7438).any():
        return [
            Falha(
                "tabela_ausente",
                DATASET_7438,
                f"{DATASET_7438} não está nas distribuições de {diretorio}; sem ela a 7526 não é conferida",
            )
        ]
    d = dist[
        (dist["dataset_id"] == DATASET_7438)
        & (dist["ano_ref"] == ANO_BASE)
        & (dist["estatistica"] == "limite_superior")
    ]
    t = pd.read_parquet(aux)
    t = t[t["ano"] == ANO_BASE]
    v7438 = {
        (str(g), float(p)): float(v)
        for g, p, v in zip(d["recorte_geo"], d["percentil_sup"], d["valor"], strict=True)
    }
    v7526 = {
        (str(g), float(p)): float(v)
        for g, p, v in zip(t["recorte_geo"], t["percentil"], t["valor"], strict=True)
    }
    falhas = []
    for g, p in sorted(v7438.keys() | v7526.keys()):
        a, b = v7438.get((g, p)), v7526.get((g, p))
        if a == b:
            continue
        detalhe = f"7526={_numero(b)} 7438={_numero(a)}"
        falhas.append(Falha(CHECAGEM, f"{g} P{_numero(p)} {ANO_BASE}", detalhe))
    return falhas


def _numero(v: float | None) -> str:
    if v is None:
        return "ausente"
    return str(int(v)) if v.is_integer() else repr(v)


FONTE = Fonte(id=ID, arquivos=(ARQUIVO,), extrair=extrair, validar=validar)
