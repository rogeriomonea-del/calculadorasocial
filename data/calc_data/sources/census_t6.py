"""U.S. Census Bureau P60-289, Table 6: limiares P10..P95 da renda domiciliar, 1967-2025, USD de 2025.

Porta `ingest.py` (bloco Census) sem mudar a lógica e resolve 2013/2017 exatamente como
`base_pacote.resolver_quebras_census` (fica só a metodologia nova; o valor antigo vai para `notas`).
Antes de ler, valida aba, título, menção a dólares de 2025 e cabeçalhos das colunas de percentil.
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

import openpyxl  # type: ignore[import-untyped]  # sem stubs no ambiente; ver relatório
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
from calc_data.sources.base_pacote import resolver_quebras_census

ID = "census_t6"
DATASET = "CENSUS_P60_289_T6"
URL = "https://www2.census.gov/programs-surveys/demo/tables/p60/289/table6.xlsx"
ARQUIVO = Arquivo(nome="census_t6.xlsx", url=URL, fonte_id=DATASET)
VERIFICACAO = f"verificado: extraido da fonte primaria (calc_data.sources.{ID})"

ABAS: list[str] = ["table6"]
TITULO = "Table 6. Selected Measures of Household Income Dispersion: 1967 to 2025"  # A2
DOLARES = "(Income in 2025 dollars"  # início de A3
PERCENTIS: tuple[int, ...] = (10, 20, 30, 40, 50, 60, 70, 80, 90, 95)
CABECALHOS_PERCENTIL: tuple[str, ...] = tuple(  # B7..K7
    "50th percentile (median)" if p == 50 else f"{p}th percentile" for p in PERCENTIS
)
COLUNAS_PERCENTIL = "BCDEFGHIJK"  # letras das colunas de PERCENTIS
LINHA_CABECALHO = 7  # 1-based
ANOS: frozenset[int] = frozenset(range(1967, 2026))
ROTULO_ANO = re.compile(r"^(\d{4})(?:\s*\(?\d+\)?)?$")  # o mesmo padrão de ingest.py
PARECE_ANO = re.compile(r"^\d{4}\b")
# Linhas de ano que ingest.py não lê (o rótulo não casa com ROTULO_ANO) e que, por isso, não estão
# no pacote. Ficam fora de propósito e com registro; qualquer outra linha assim levanta erro.
LINHAS_IGNORADAS: dict[str, str] = {
    "1974 20, 21": "rotulo com duas notas nao casa com o padrao de ingest.py; ano ausente do pacote",
}
# Anos que o arquivo traz mas que não são emitidos (exclusão explícita, decisão pendente com o dono do
# produto). A completude conta as linhas emitidas: estes anos não podem ser emitidos e têm de estar no
# arquivo como linha ignorada.
ANOS_EXCLUIDOS_CONHECIDOS: frozenset[int] = frozenset(int(r[:4]) for r in LINHAS_IGNORADAS)
ANOS_EMITIDOS: frozenset[int] = ANOS - ANOS_EXCLUIDOS_CONHECIDOS


def _texto(v: Any) -> str:
    return " ".join(str(v).split()) if v is not None else ""


def ler_table6(caminho: Path) -> list[tuple[int, tuple[Any, ...]]]:
    """Valida as âncoras e devolve [(nº da linha 1-based, valores)] de todas as linhas da aba."""
    wb = openpyxl.load_workbook(caminho, read_only=True, data_only=True)
    try:
        if wb.sheetnames != ABAS:
            raise LayoutInesperado(f"{caminho}: abas esperadas {ABAS}, vieram {wb.sheetnames}")
        linhas = list(enumerate(wb[ABAS[0]].iter_rows(values_only=True), start=1))
    finally:
        wb.close()
    if len(linhas) < LINHA_CABECALHO + 1:
        raise LayoutInesperado(
            f"{caminho}: esperadas ao menos {LINHA_CABECALHO + 1} linhas, vieram {len(linhas)}"
        )
    titulo = _texto(linhas[1][1][0])
    if titulo != TITULO:
        raise LayoutInesperado(f"{caminho}: título (A2) esperado {TITULO!r}, veio {titulo!r}")
    nota = _texto(linhas[2][1][0])
    if not nota.startswith(DOLARES):
        raise LayoutInesperado(
            f"{caminho}: A3 deveria começar com {DOLARES!r} (2025 dollars), veio {nota[:60]!r}"
        )
    cab = tuple(_texto(v) for v in linhas[LINHA_CABECALHO - 1][1][1 : 1 + len(PERCENTIS)])
    if cab != CABECALHOS_PERCENTIL:
        raise LayoutInesperado(
            f"{caminho}: cabeçalhos B{LINHA_CABECALHO}:K{LINHA_CABECALHO} esperados "
            f"{list(CABECALHOS_PERCENTIL)}, vieram {list(cab)}"
        )
    emitidos: set[int] = set()  # anos das linhas que tabela_distribuicao emite
    excluidos: set[int] = set()  # anos das linhas ignoradas de propósito
    for n, r in linhas:
        y = str(r[0]).strip() if r[0] is not None else ""
        m = ROTULO_ANO.match(y)
        numerico = len(r) > 1 and isinstance(r[1], (int, float))
        if m and numerico:
            emitidos.add(int(m.group(1)))
        elif PARECE_ANO.match(y) and numerico:
            if y not in LINHAS_IGNORADAS:
                raise LayoutInesperado(
                    f"{caminho}: linha {n} com rótulo de ano {y!r} fora do padrão; "
                    f"esperados {ROTULO_ANO.pattern} ou um de {sorted(LINHAS_IGNORADAS)}"
                )
            excluidos.add(int(y[:4]))
    if emitidos != ANOS_EMITIDOS or excluidos != ANOS_EXCLUIDOS_CONHECIDOS:
        raise LayoutInesperado(
            f"{caminho}: anos emitidos esperados {min(ANOS)}-{max(ANOS)} menos os excluídos "
            f"conhecidos {sorted(ANOS_EXCLUIDOS_CONHECIDOS)}; faltam {sorted(ANOS_EMITIDOS - emitidos)}, "
            f"sobram {sorted(emitidos - ANOS_EMITIDOS)}; excluídos conhecidos no arquivo "
            f"{sorted(excluidos)}"
        )
    return linhas


def _linha(**campos: object) -> dict[str, str]:
    """Linha no formato do CSV do pacote: "NA" no que não foi dado, tudo como texto."""
    r = dict.fromkeys(COLUNAS_DISTRIBUICAO, MARCA_NULO)
    r.update({k: MARCA_NULO if v is None else str(v) for k, v in campos.items()})
    return r


def tabela_distribuicao(linhas: list[tuple[int, tuple[Any, ...]]]) -> pd.DataFrame:
    saida = []
    for n, r in linhas:
        y = str(r[0]).strip() if r[0] is not None else ""
        if y in LINHAS_IGNORADAS:
            evento("census_linha_ignorada", linha=n, rotulo=y, motivo=LINHAS_IGNORADAS[y])
        m = ROTULO_ANO.match(y)
        if not m or not isinstance(r[1], (int, float)):
            continue
        ano = m.group(1)
        dup = y != ano
        for k, p in enumerate(PERCENTIS):
            saida.append(
                _linha(
                    dataset_id=DATASET,
                    nivel_fonte="3",
                    orgao="U.S. Census Bureau",
                    documento="Income in the United States: 2025 (P60-289), Table 6",
                    url=URL,
                    localizacao=f"table6!{COLUNAS_PERCENTIL[k]}{n} (linha '{y}')",
                    ano_ref=ano,
                    pais="USA",
                    recorte_geo="Estados Unidos",
                    unidade_analise="domicilio",
                    populacao_coberta="Domicilios (CPS ASEC)",
                    variavel_ordenacao="household_money_income",
                    variavel="household_money_income",
                    estatistica="limite_superior",
                    percentil_inf=0,
                    percentil_sup=p,
                    faixa_idade="total",
                    sexo="total",
                    outro_recorte=("serie_com_nota_quebra" if dup else "NA"),
                    valor=r[k + 1],
                    moeda="USD",
                    base_preco="constante_2025_C-CPI-U",
                    periodicidade="anual",
                    notas=(
                        "Linha com nota de rodape (quebra de serie); ver nota no arquivo" if dup else None
                    ),
                )
            )
    tabela = pd.DataFrame(saida, columns=list(COLUNAS_DISTRIBUICAO))
    tabela[COLUNA_VERIFICACAO] = VERIFICACAO
    resolvida = resolver_quebras_census(normalizar_distribuicao(tabela))
    repetidas = resolvida.duplicated(["ano_ref", "percentil_sup"], keep=False)
    if repetidas.any():
        locais = sorted(resolvida.loc[repetidas, "localizacao"].unique())
        raise LayoutInesperado(
            f"Census: mais de uma linha por (ano, percentil) depois das quebras de 2013/2017: {locais}"
        )
    return resolvida


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    tabela = tabela_distribuicao(ler_table6(raw_dir / ARQUIVO.nome))
    nome = gravar_distribuicao(tabela, staging_dir, ID)
    evento("tabela_gravada", fonte=ID, tabela=nome, linhas=len(tabela))
    return [nome]


FONTE = Fonte(id=ID, arquivos=(ARQUIVO,), extrair=extrair, datasets=(DATASET,))
