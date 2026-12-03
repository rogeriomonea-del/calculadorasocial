"""Lista "World's Billionaires 2026" da Forbes → `bilionarios.parquet`.

O bruto (`raw/forbes_bilionarios_2026.json`) foi obtido da API pública do site da Forbes, paginado
(limit=200, start=0..3400), e guardado como {origem, acesso, lista}. Como a URL é paginada, o arquivo
não se baixa em uma só requisição: ele é registrado em `raw/manifest.json` (sha256, url, data de acesso)
pelo próprio fluxo de aquisição, e `fetch` só o trata como em dia enquanto o sha256 bater.

O patrimônio é uma ESTIMATIVA da revista em um dia de corte (`data_corte`), não um valor declarado.
A lista só traz quem a Forbes identificou com patrimônio acima de US$ 1 bilhão, e `pais` é a
nacionalidade (countryOfCitizenship) segundo a revista. `finalWorth` vem em US$ milhões; a tabela
guarda US$ (x 1.000.000). Ranks empatam (a Forbes dá o mesmo rank a patrimônios iguais).
"""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

from calc_data.erros import LayoutInesperado
from calc_data.fonte import Arquivo, Falha, Fonte
from calc_data.log import evento

ID = "forbes_bilionarios"
TABELA = "bilionarios"
DATASET = "FORBES_BILIONARIOS_2026"
FONTE_ID = "FORBES_BILIONARIOS_2026"
ANO_REF = 2026
URL = "https://www.forbes.com/forbesapi/person/billionaires/2026/position/true.json"
ARQUIVO = Arquivo("forbes_bilionarios_2026.json", URL, FONTE_ID)
MILHAO = 1_000_000
ESPERADO_PESSOAS = 3428
ESPERADO_TOTAL_USD_MI = 20_050_300.0  # US$ 20.050,3 bi, conferido na baixa
ESPERADO_BRASIL = 70
ESPERADO_BRASIL_USD_MI = 264_800.0  # US$ 264,8 bi
PAIS_BRASIL = "Brazil"
CAMPOS = ("year", "uri", "rank", "finalWorth", "personName", "source", "countryOfCitizenship", "date")
COLUNAS: tuple[str, ...] = (
    "dataset_id", "ano_ref", "fonte", "url", "localizacao", "uri", "rank", "nome", "patrimonio_usd",
    "origem_da_fortuna", "pais", "data_corte", "moeda", "notas",
)  # fmt: skip
NOTA = (
    "patrimônio estimado pela revista Forbes na data de corte, não declarado; lista só com quem a "
    "revista identificou acima de US$ 1 bilhão; país = nacionalidade segundo a revista"
)


def ler_bruto(caminho: Path) -> tuple[str, str, list[dict[str, Any]]]:
    try:
        dados = json.loads(caminho.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        raise LayoutInesperado(f"{caminho.name}: esperado JSON, veio texto inválido ({e})") from e
    if not isinstance(dados, dict) or not {"origem", "acesso", "lista"} <= set(dados):
        raise LayoutInesperado(f"{caminho.name}: esperadas as chaves origem, acesso e lista")
    lista = dados["lista"]
    if not isinstance(lista, list) or not lista:
        raise LayoutInesperado(f"{caminho.name}: lista vazia ou não é lista")
    for i, p in enumerate(lista):
        faltam = [c for c in CAMPOS if not isinstance(p, dict) or p.get(c) in (None, "")]
        if faltam:
            raise LayoutInesperado(f"{caminho.name}: item {i} sem {', '.join(faltam)}")
    return str(dados["origem"]), str(dados["acesso"]), lista


def bilionarios(lista: list[dict[str, Any]], acesso: str) -> pd.DataFrame:
    linhas = []
    for i, p in enumerate(lista):
        corte = datetime.fromtimestamp(int(p["date"]) / 1000, UTC).date().isoformat()
        linhas.append(
            {
                "dataset_id": DATASET,
                "ano_ref": int(p["year"]),
                "fonte": FONTE_ID,
                "url": URL,
                "localizacao": f"lista[{i}] uri={p['uri']} (acesso {acesso})",
                "uri": str(p["uri"]),
                "rank": int(p["rank"]),
                "nome": str(p["personName"]),
                "patrimonio_usd": float(p["finalWorth"]) * MILHAO,
                "origem_da_fortuna": str(p["source"]),
                "pais": str(p["countryOfCitizenship"]),
                "data_corte": corte,
                "moeda": "USD",
                "notas": NOTA,
            }
        )
    return pd.DataFrame(linhas, columns=list(COLUNAS))


def extrair_de(caminho: Path, staging_dir: Path) -> list[str]:
    _, acesso, lista = ler_bruto(caminho)
    t = bilionarios(lista, acesso)
    staging_dir.mkdir(parents=True, exist_ok=True)
    pq.write_table(pa.Table.from_pandas(t, preserve_index=False), staging_dir / f"{TABELA}.parquet")
    evento("tabela_gravada", fonte=ID, tabela=TABELA, linhas=len(t))
    return [TABELA]


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    return extrair_de(raw_dir / ARQUIVO.nome, staging_dir)


def validar_tabela(t: pd.DataFrame) -> list[Falha]:
    falhas = []
    dup = int(t["uri"].duplicated().sum())
    if dup:
        falhas.append(Falha("bilionarios_uri_unica", TABELA, f"{dup} uri(s) duplicada(s)"))
    if not t["rank"].is_monotonic_increasing:
        falhas.append(
            Falha("bilionarios_rank_ordenado", TABELA, "rank não é não decrescente na ordem da lista")
        )
    if not t["patrimonio_usd"].is_monotonic_decreasing:
        falhas.append(Falha("bilionarios_patrimonio_ordenado", TABELA, "patrimônio não é não crescente"))
    por_patrimonio = t.groupby("patrimonio_usd")["rank"].nunique()
    if (por_patrimonio > 1).any():
        falhas.append(Falha("bilionarios_rank_empate", TABELA, "patrimônios iguais com ranks diferentes"))
    if (t["patrimonio_usd"] <= 0).any():
        falhas.append(Falha("bilionarios_patrimonio_positivo", TABELA, "patrimônio não positivo"))
    if t["data_corte"].nunique() != 1:
        falhas.append(
            Falha("bilionarios_data_corte", TABELA, f"datas de corte: {sorted(set(t['data_corte']))}")
        )
    if len(t) != ESPERADO_PESSOAS:
        falhas.append(
            Falha("bilionarios_total_pessoas", TABELA, f"{len(t)} linhas; esperado {ESPERADO_PESSOAS}")
        )
    soma_mi = round(float(t["patrimonio_usd"].sum()) / MILHAO, 3)
    if abs(soma_mi - ESPERADO_TOTAL_USD_MI) > 50:  # a conferência da baixa é em US$ 0,1 bi
        falhas.append(
            Falha(
                "bilionarios_soma",
                TABELA,
                f"soma US$ {soma_mi:,.1f} mi; esperado {ESPERADO_TOTAL_USD_MI:,.1f} mi",
            )
        )
    br = t[t["pais"] == PAIS_BRASIL]
    soma_br = round(float(br["patrimonio_usd"].sum()) / MILHAO, 3)
    if len(br) != ESPERADO_BRASIL or abs(soma_br - ESPERADO_BRASIL_USD_MI) > 50:
        falhas.append(
            Falha(
                "bilionarios_brasil",
                TABELA,
                f"{len(br)} brasileiros, US$ {soma_br:,.1f} mi; "
                f"esperado {ESPERADO_BRASIL}, {ESPERADO_BRASIL_USD_MI:,.1f} mi",
            )
        )
    return falhas


def validar(diretorio: Path) -> list[Falha]:
    caminho = diretorio / f"{TABELA}.parquet"
    if not caminho.exists():
        return [Falha("tabela_ausente", TABELA, f"{caminho} não existe (rode extract de {ID})")]
    return validar_tabela(pq.read_table(caminho).to_pandas())


FONTE = Fonte(id=ID, arquivos=(ARQUIVO,), extrair=extrair, validar=validar)
