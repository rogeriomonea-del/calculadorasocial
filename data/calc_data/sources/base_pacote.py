"""Fonte-andaime: carrega os dois CSVs da raiz do repositório como estão.

- `distribuicoes.csv`: todas as linhas (ingeridas da fonte primária por `ingest.py`).
- `distribuicoes_extraidas_pdf.csv`: só as linhas cuja `verificacao` começa com "verificado".

Deixa de fornecer todo `dataset_id` declarado em `Fonte.datasets` por outra fonte registrada:
a fonte real substitui o andaime sem editar este módulo.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

import pandas as pd

from calc_data import registry
from calc_data.erros import LayoutInesperado
from calc_data.fonte import Fonte
from calc_data.log import evento
from calc_data.paths import raiz_repositorio
from calc_data.schema import (
    COLUNA_VERIFICACAO,
    gravar_distribuicao,
    ler_csv_distribuicao,
    normalizar_distribuicao,
)

ID = "base_pacote"
VERIFICACAO_PRINCIPAL = "verificado: ingerido da fonte primaria (ingest.py)"
PREFIXO_VERIFICADO = "verificado"
DATASET_CENSUS = "CENSUS_P60_289_T6"
ROTULO_LINHA = re.compile(r"\(linha '([^']*)'\)")
CSV_PRINCIPAL = "distribuicoes.csv"
CSV_PDF = "distribuicoes_extraidas_pdf.csv"
ARQUIVOS_LOCAIS: tuple[str, ...] = (CSV_PRINCIPAL, CSV_PDF)  # relativos à raiz do repositório


@dataclass(frozen=True)
class QuebraCensus:
    """Ano que aparece em dobro na table6 do Census: uma linha por metodologia."""

    ano: int
    nova: str  # rótulo da linha na metodologia nova (a que se liga aos anos seguintes)
    antiga: str
    nota: str


# Notas de rodapé da table6.xlsx (P60-289), conferidas no arquivo publicado.
QUEBRAS_CENSUS: tuple[QuebraCensus, ...] = (
    QuebraCensus(
        2013,
        "2013 4",
        "2013 5",
        "nota 4: questoes de renda redesenhadas da CPS ASEC 2014, comparavel a 2014 em diante",
    ),
    QuebraCensus(
        2017,
        "2017 3",
        "2017",
        "nota 3: sistema de processamento atualizado, comparavel a 2018 em diante",
    ),
)


def _numero(v: float) -> str:
    return str(int(v)) if float(v).is_integer() else repr(float(v))


def resolver_quebras_census(tabela: pd.DataFrame) -> pd.DataFrame:
    """Mantém só a linha da metodologia nova de cada ano em `QUEBRAS_CENSUS`.

    A linha mantida registra em `notas` o valor da série antiga; a outra é descartada.
    """
    t = tabela.copy()
    rotulos = t["localizacao"].fillna("").str.extract(ROTULO_LINHA, expand=False)
    descartar = pd.Series(False, index=t.index)
    for q in QUEBRAS_CENSUS:
        do_ano = (t["dataset_id"] == DATASET_CENSUS) & (t["ano_ref"] == q.ano)
        if not do_ano.any():
            continue
        encontrados = sorted(set(rotulos[do_ano]))
        if encontrados != sorted({q.nova, q.antiga}):
            raise LayoutInesperado(
                f"Census {q.ano}: esperadas as linhas '{q.nova}' e '{q.antiga}', encontradas {encontrados}"
            )
        nova = t[do_ano & (rotulos == q.nova)]
        antiga = t[do_ano & (rotulos == q.antiga)]
        chave = ["estatistica", "percentil_sup"]
        antigos = antiga.set_index(chave)["valor"]
        chaves_nova = list(nova.set_index(chave).index)
        if sorted(chaves_nova) != sorted(antigos.index) or antigos.index.has_duplicates:
            raise LayoutInesperado(
                f"Census {q.ano}: as linhas '{q.nova}' e '{q.antiga}' não têm os mesmos percentis"
            )
        t.loc[nova.index, "notas"] = [
            f"Quebra de serie {q.ano}: mantida a metodologia nova (linha '{q.nova}'; {q.nota}); "
            f"serie antiga (linha '{q.antiga}') = {_numero(antigos[k])}"
            for k in chaves_nova
        ]
        descartar |= do_ano & (rotulos == q.antiga)
        evento(
            "census_quebra_resolvida",
            ano=q.ano,
            mantida=q.nova,
            descartada=q.antiga,
            linhas_descartadas=len(antiga),
        )
    return t[~descartar].reset_index(drop=True)


def carregar(csv_principal: Path, csv_pdf: Path) -> pd.DataFrame:
    principal = ler_csv_distribuicao(csv_principal, com_verificacao=False)
    principal[COLUNA_VERIFICACAO] = VERIFICACAO_PRINCIPAL
    pdf = ler_csv_distribuicao(csv_pdf, com_verificacao=True)
    verificadas = pdf[pdf[COLUNA_VERIFICACAO].str.lower().str.startswith(PREFIXO_VERIFICADO)]
    evento(
        "base_pacote_lido",
        linhas_principal=len(principal),
        linhas_pdf=len(pdf),
        linhas_pdf_verificadas=len(verificadas),
    )
    tabela = normalizar_distribuicao(pd.concat([principal, verificadas], ignore_index=True))
    return resolver_quebras_census(tabela)


def datasets_de_outras_fontes() -> frozenset[str]:
    """dataset_ids declarados em `datasets` pelas demais fontes registradas."""
    return frozenset(d for f in registry.descobrir().values() if f.id != ID for d in f.datasets)


def extrair_de(
    csv_principal: Path, csv_pdf: Path, staging_dir: Path, excluir: frozenset[str] = frozenset()
) -> list[str]:
    tabela = carregar(csv_principal, csv_pdf)
    if excluir:
        fora = tabela["dataset_id"].isin(excluir)
        evento("base_pacote_excluidos", datasets=sorted(excluir), linhas=int(fora.sum()))
        tabela = tabela[~fora].reset_index(drop=True)
    nome = gravar_distribuicao(tabela, staging_dir, ID)
    evento("tabela_gravada", fonte=ID, tabela=nome, linhas=len(tabela))
    return [nome]


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    raiz = raiz_repositorio()
    return extrair_de(raiz / CSV_PRINCIPAL, raiz / CSV_PDF, staging_dir, datasets_de_outras_fontes())


FONTE = Fonte(id=ID, arquivos=(), extrair=extrair)
