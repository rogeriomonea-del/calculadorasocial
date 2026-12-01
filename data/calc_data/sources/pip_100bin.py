"""World Bank PIP Percentiles (world_100bin.csv, PPP 2021): limites superiores P1..P99, só BRA e USA.

Porta `ingest.py` (bloco PIP) sem mudar a lógica. Antes de ler, valida as colunas do CSV; nas linhas
de BRA/USA exige `reporting_level = national`, um único `welfare_type` por país-ano, os percentis
1..100 completos e `quantile` vazio só no P100 (que não tem limite superior e fica fora).
"""

from __future__ import annotations

import csv
from collections import defaultdict
from pathlib import Path

import pandas as pd

from calc_data.erros import LayoutInesperado
from calc_data.fonte import Arquivo, Fonte
from calc_data.log import evento
from calc_data.schema import (
    COLUNA_VERIFICACAO,
    COLUNAS_DISTRIBUICAO,
    MARCA_NULO,
    gravar_distribuicao,
    normalizar_distribuicao,
)

ID = "pip_100bin"
DATASET = "WB_PIP_PERCENTILES_2021PPP"
URL = "https://datacatalogfiles.worldbank.org/ddh-published/0063646/DR0090357/world_100bin.csv"
ARQUIVO = Arquivo(nome="pip_world_100bin.csv", url=URL, fonte_id="WB_PIP_PCT", grande=True)
VERIFICACAO = f"verificado: extraido da fonte primaria (calc_data.sources.{ID})"

COLUNAS: list[str] = [
    "country_code",
    "year",
    "reporting_level",
    "welfare_type",
    "percentile",
    "avg_welfare",
    "pop_share",
    "welfare_share",
    "quantile",
    "pop",
]
PAISES: tuple[str, ...] = ("BRA", "USA")
NIVEL = "national"
PERCENTIS: list[int] = list(range(1, 101))
PERCENTIL_SEM_LIMITE = 100


def _linha(**campos: object) -> dict[str, str]:
    """Linha no formato do CSV do pacote: "NA" no que não foi dado, tudo como texto."""
    r = dict.fromkeys(COLUNAS_DISTRIBUICAO, MARCA_NULO)
    r.update({k: MARCA_NULO if v is None else str(v) for k, v in campos.items()})
    return r


def ler_pip(caminho: Path) -> list[dict[str, str]]:
    """Valida as âncoras e devolve as linhas de BRA/USA com `quantile` (P1..P99)."""
    welfare: dict[tuple[str, str], set[str]] = defaultdict(set)
    percentis: dict[tuple[str, str], list[int]] = defaultdict(list)
    linhas: list[dict[str, str]] = []
    sem_limite = 0
    with caminho.open(newline="", encoding="utf-8") as f:
        rd = csv.DictReader(f)
        if rd.fieldnames != COLUNAS:
            raise LayoutInesperado(f"{caminho}: colunas esperadas {COLUNAS}, vieram {rd.fieldnames}")
        for n, r in enumerate(rd, start=2):
            if r["country_code"] not in PAISES:
                continue
            par = (r["country_code"], r["year"])
            onde = f"{caminho}: linha {n} ({r['country_code']} {r['year']} percentile={r['percentile']})"
            if r["reporting_level"] != NIVEL:
                raise LayoutInesperado(
                    f"{onde}: reporting_level esperado {NIVEL!r}, veio {r['reporting_level']!r}"
                )
            welfare[par].add(r["welfare_type"])
            pct = int(float(r["percentile"]))
            percentis[par].append(pct)
            if not r["quantile"]:
                if pct != PERCENTIL_SEM_LIMITE:
                    raise LayoutInesperado(f"{onde}: quantile vazio; esperado só no percentile=100")
                sem_limite += 1
                continue
            linhas.append(r)
    for (pais, ano), tipos in sorted(welfare.items()):
        if len(tipos) != 1:
            raise LayoutInesperado(
                f"{caminho}: {pais} {ano} com mais de um welfare_type: {sorted(tipos)}; esperado um só"
            )
    for (pais, ano), ps in sorted(percentis.items()):
        if sorted(ps) != PERCENTIS:
            faltam = sorted(set(PERCENTIS) - set(ps))
            raise LayoutInesperado(
                f"{caminho}: {pais} {ano}: esperados os percentis 1..100 uma vez cada, "
                f"vieram {len(ps)} (faltam {faltam[:10]})"
            )
    evento("pip_lido", pares_pais_ano=len(percentis), linhas=len(linhas), p100_sem_limite_fora=sem_limite)
    return linhas


def tabela_distribuicao(linhas: list[dict[str, str]]) -> pd.DataFrame:
    saida = []
    for r in linhas:
        pct = int(float(r["percentile"]))
        saida.append(
            _linha(
                dataset_id=DATASET,
                nivel_fonte="4",
                orgao="World Bank (PIP)",
                documento="PIP Percentiles vintage 20260922 (world_100bin.csv)",
                url=URL,
                localizacao=f"country_code={r['country_code']} year={r['year']} percentile={r['percentile']}",
                ano_ref=r["year"],
                pais=r["country_code"],
                recorte_geo=r["reporting_level"],
                unidade_analise="pessoa",
                populacao_coberta="Populacao (pesquisa domiciliar harmonizada)",
                variavel_ordenacao=f"welfare_{r['welfare_type']}",
                variavel="welfare_per_capita_dia",
                estatistica="limite_superior",
                percentil_inf=pct - 1,
                percentil_sup=pct,
                valor=r["quantile"],
                moeda="USD_PPP2021",
                base_preco="PPP_2021",
                periodicidade="diario",
                notas=f"avg_welfare={r['avg_welfare']}; welfare_share={r['welfare_share']}; "
                f"pop_share={r['pop_share']}",
            )
        )
    tabela = pd.DataFrame(saida, columns=list(COLUNAS_DISTRIBUICAO))
    tabela[COLUNA_VERIFICACAO] = VERIFICACAO
    return normalizar_distribuicao(tabela)


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    tabela = tabela_distribuicao(ler_pip(raw_dir / ARQUIVO.nome))
    nome = gravar_distribuicao(tabela, staging_dir, ID)
    evento("tabela_gravada", fonte=ID, tabela=nome, linhas=len(tabela))
    return [nome]


FONTE = Fonte(id=ID, arquivos=(ARQUIVO,), extrair=extrair, datasets=(DATASET,))
