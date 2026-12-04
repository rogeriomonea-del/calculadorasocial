"""IBGE SIDRA 7438: limites superiores P5..P99 da renda domiciliar per capita (PNAD Contínua anual).

Brasil e 27 UFs, 2012-2025, a preços médios de cada ano. Porta `ingest.py` (bloco SIDRA 7438) sem
mudar a lógica; antes de ler, valida as âncoras de layout da resposta da API (`ler_sidra`).
"""

from __future__ import annotations

import json
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Any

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

ID = "sidra_7438"
DATASET = "IBGE_SIDRA_7438"
URL = "https://apisidra.ibge.gov.br/values/t/7438/n1/all/n3/all/v/10769/p/all/c1019/all"
ARQUIVO = Arquivo(nome="sidra7438.json", url=URL, fonte_id=DATASET)
VERIFICACAO = f"verificado: extraido da fonte primaria (calc_data.sources.{ID})"

# Cabeçalho (primeiro elemento) da resposta da API SIDRA para /n1/n3 x variável x ano x c1019.
CAMPOS_SIDRA: dict[str, str] = {
    "NC": "Nível Territorial (Código)",
    "NN": "Nível Territorial",
    "MC": "Unidade de Medida (Código)",
    "MN": "Unidade de Medida",
    "V": "Valor",
    "D1C": "Brasil e Unidade da Federação (Código)",
    "D1N": "Brasil e Unidade da Federação",
    "D2C": "Variável (Código)",
    "D2N": "Variável",
    "D3C": "Ano (Código)",
    "D3N": "Ano",
    "D4C": "Classes de percentual das pessoas em ordem crescente de rendimento domiciliar per capita "
    "(Código)",
    "D4N": "Classes de percentual das pessoas em ordem crescente de rendimento domiciliar per capita",
}
CLASSE_TOTAL = "Total"
CLASSES: tuple[str, ...] = ("P5", "P10", "P20", "P30", "P40", "P50", "P60", "P70", "P80", "P90", "P95", "P99")
VALORES_AUSENTES = ("...", "-", "X", "..")  # marcas do SIDRA para valor inexistente/sigiloso
UNIDADE = "Reais"


@dataclass(frozen=True)
class LayoutSidra:
    """Âncoras esperadas numa resposta SIDRA de limites de percentil (c1019)."""

    tabela: str
    variavel: str
    n_recortes: int = 28  # Brasil + 27 UFs
    anos: tuple[int, ...] = tuple(range(2012, 2026))


LAYOUT = LayoutSidra(tabela="7438", variavel="10769")


def ler_sidra(caminho: Path, layout: LayoutSidra) -> list[dict[str, str]]:
    """Valida as âncoras e devolve as linhas de dados (todas: Total e P5..P99, com ou sem valor)."""
    dados: Any = json.loads(caminho.read_text(encoding="utf-8"))
    if not isinstance(dados, list) or not dados:
        raise LayoutInesperado(f"{caminho}: esperada uma lista JSON não vazia, veio {type(dados).__name__}")
    cabecalho, linhas = dados[0], dados[1:]
    if cabecalho != CAMPOS_SIDRA:
        raise LayoutInesperado(f"{caminho}: cabeçalho {cabecalho} difere do esperado {CAMPOS_SIDRA}")

    def unicos(campo: str) -> list[str]:
        return sorted({r[campo] for r in linhas})

    variaveis = unicos("D2C")
    if variaveis != [layout.variavel]:
        raise LayoutInesperado(f"{caminho}: esperada só a variável {layout.variavel}, vieram {variaveis}")
    unidades = unicos("MN")
    if unidades != [UNIDADE]:
        raise LayoutInesperado(f"{caminho}: esperada a unidade {UNIDADE}, vieram {unidades}")
    esperadas = sorted({CLASSE_TOTAL, *CLASSES})
    classes = unicos("D4N")
    if classes != esperadas:
        faltam = sorted(set(esperadas) - set(classes))
        sobram = sorted(set(classes) - set(esperadas))
        raise LayoutInesperado(
            f"{caminho}: categorias da c1019 esperadas {esperadas}, vieram {classes} "
            f"(faltam {faltam}, sobram {sobram})"
        )
    recortes = unicos("D1N")
    if len(recortes) != layout.n_recortes:
        raise LayoutInesperado(
            f"{caminho}: esperados {layout.n_recortes} recortes geográficos, vieram {len(recortes)}"
        )
    anos = unicos("D3N")
    anos_esperados = sorted(str(a) for a in layout.anos)
    if anos != anos_esperados:
        raise LayoutInesperado(f"{caminho}: anos esperados {anos_esperados}, vieram {anos}")
    n_esperado = layout.n_recortes * len(layout.anos) * len(esperadas)
    repetidas = [k for k, n in Counter((r["D1N"], r["D3N"], r["D4N"]) for r in linhas).items() if n > 1]
    if len(linhas) != n_esperado or repetidas:
        raise LayoutInesperado(
            f"{caminho}: esperadas {n_esperado} linhas (recorte x ano x categoria, sem repetição), "
            f"vieram {len(linhas)} com {len(repetidas)} repetidas"
        )
    return linhas


def _linha(**campos: object) -> dict[str, str]:
    """Linha no formato do CSV do pacote: "NA" no que não foi dado, tudo como texto."""
    r = dict.fromkeys(COLUNAS_DISTRIBUICAO, MARCA_NULO)
    r.update({k: MARCA_NULO if v is None else str(v) for k, v in campos.items()})
    return r


def linhas_percentil(linhas: list[dict[str, str]], tabela: str) -> list[dict[str, str]]:
    """Só as linhas P5..P99 com valor; a Total e os valores ausentes saem com registro no log."""
    fora_total = [r for r in linhas if r["D4N"] == CLASSE_TOTAL]
    sem_valor = [r for r in linhas if r["D4N"] != CLASSE_TOTAL and r["V"] in VALORES_AUSENTES]
    evento(
        "sidra_linhas_fora",
        tabela=tabela,
        total=len(fora_total),
        total_com_valor=sum(r["V"] not in VALORES_AUSENTES for r in fora_total),
        percentis_sem_valor=[f"{r['D1N']} {r['D3N']} {r['D4N']} V={r['V']}" for r in sem_valor],
    )
    return [r for r in linhas if r["D4N"] != CLASSE_TOTAL and r["V"] not in VALORES_AUSENTES]


def tabela_distribuicao(linhas: list[dict[str, str]]) -> pd.DataFrame:
    saida = []
    for r in linhas_percentil(linhas, LAYOUT.tabela):
        cls = r["D4N"]
        saida.append(
            _linha(
                dataset_id=DATASET,
                nivel_fonte="2",
                orgao="IBGE",
                documento="PNAD Continua anual - Tabela 7438, var. 10769 "
                "(limites superiores, precos medios do ano)",
                url=URL,
                localizacao=f"t7438 v10769 c1019={cls} {r['D1N']} {r['D3N']}",
                ano_ref=r["D3N"],
                pais="BRA",
                recorte_geo=r["D1N"],
                unidade_analise="pessoa",
                populacao_coberta="Populacao residente (inclui sem rendimento)",
                variavel_ordenacao="rendimento_domiciliar_per_capita",
                variavel="rendimento_domiciliar_per_capita",
                estatistica="limite_superior",
                percentil_inf=0,
                percentil_sup=float(cls[1:]),
                faixa_idade="total",
                sexo="total",
                valor=r["V"],
                moeda="BRL",
                base_preco=f"precos_medios_{r['D3N']}",
                periodicidade="mensal",
            )
        )
    tabela = pd.DataFrame(saida, columns=list(COLUNAS_DISTRIBUICAO))
    tabela[COLUNA_VERIFICACAO] = VERIFICACAO
    return normalizar_distribuicao(tabela)


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    tabela = tabela_distribuicao(ler_sidra(raw_dir / ARQUIVO.nome, LAYOUT))
    nome = gravar_distribuicao(tabela, staging_dir, ID)
    evento("tabela_gravada", fonte=ID, tabela=nome, linhas=len(tabela))
    return [nome]


FONTE = Fonte(id=ID, arquivos=(ARQUIVO,), extrair=extrair, datasets=(DATASET,))
