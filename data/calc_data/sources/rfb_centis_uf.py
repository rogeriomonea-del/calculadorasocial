"""Receita Federal: centis de RB4 por UF AC2024 (27 UFs + exterior; abas sigla+"V", EXV = exterior).

Porta `ingest.py` (bloco "RFB RB4 by UF") sem mudar a lógica de layout: mesmo layout da aba BRV
nacional; dados a partir da linha 8, C contagem, E limite superior, H média.

Antes de ler, confere as abas (as 28 esperadas, na ordem do arquivo) e, em cada aba, as âncoras do
layout de renda de `rfb_centis_br` com o título da linha 3 nomeando a UF da aba. Cada aba tem
exatamente 120 linhas com centis 1..120; centil ou valor não numérico levanta `LayoutInesperado`
(o script descartava a linha ou gravava "NA"). Como em `rfb_centis_br`, o limite superior dos centis
100, 110 e 120 leva em `notas` o aviso de que é o máximo absoluto do grupo, não um corte (o pacote
não trazia esse aviso nessas linhas).
"""

from __future__ import annotations

from collections.abc import Sequence
from pathlib import Path
from typing import Any

import pandas as pd

from calc_data.erros import LayoutInesperado
from calc_data.fonte import Arquivo, Fonte
from calc_data.log import evento
from calc_data.schema import COLUNAS_STAGING, gravar_distribuicao, normalizar_distribuicao
from calc_data.sources.rfb_centis_br import (
    NOTA_MAXIMO,
    RFB_BASE,
    TITULO_AC2024,
    ancoras_renda,
    centis_de_renda,
    exigir_ancoras,
    ler_abas,
    linha_distribuicao,
    loc,
    numero,
    rfb_band,
)

ID = "rfb_centis_uf"
ARQUIVO = Arquivo(
    nome="rfb_centis_rb4_uf_ac2024.xlsx",
    url=RFB_BASE + "centis-rb4-ufv-ac2024.xlsx/@@download/file",
    fonte_id="RFB_CENTIS_RB4_UF_AC2024",
)
DATASET = "RFB_CENTIS_AC2024_RB4_UF"
CONCEITO = "RB4"
EXTERIOR = "EX"
VERIFICACAO = "verificado: extraido da fonte primaria com ancoras de layout (calc_data.sources.rfb_centis_uf)"

# sigla -> complemento do título da linha 3 ("... agrupadas por Centis para <complemento>"),
# conferido no arquivo publicado; ordem das abas no arquivo.
LOCAIS: dict[str, str] = {
    "AC": "o Estado do Acre",
    "AL": "o Estado de Alagoas",
    "AM": "o Estado do Amazonas",
    "AP": "o Estado do Amapá",
    "BA": "o Estado da Bahia",
    "CE": "o Estado do Ceará",
    "DF": "o Distrito Federal",
    "ES": "o Estado do Espírito Santo",
    "GO": "o Estado de Goiás",
    "MA": "o Estado do Maranhão",
    "MG": "o Estado de Minas Gerais",
    "MS": "o Estado de Mato Grosso do Sul",
    "MT": "o Estado de Mato Grosso",
    "PA": "o Estado do Pará",
    "PB": "o Estado da Paraíba",
    "PE": "o Estado de Pernambuco",
    "PI": "o Estado de Piauí",
    "PR": "o Estado do Paraná",
    "RJ": "o Estado do Rio de Janeiro",
    "RN": "o Estado de Rio Grande do Norte",
    "RO": "o Estado de Rondônia",
    "RR": "o Estado de Roraima",
    "RS": "o Estado de Rio Grande do Sul",
    "SC": "o Estado de Santa Catarina",
    "SE": "o Estado de Sergipe",
    "SP": "o Estado de São Paulo",
    "TO": "o Estado de Tocantins",
    EXTERIOR: "o Exterior",
}
ABAS: tuple[str, ...] = tuple(f"{uf}V" for uf in LOCAIS)


def _linhas_da_aba(aba: str, linhas: Sequence[tuple[Any, ...]]) -> list[dict[str, Any]]:
    uf = aba[:-1]
    titulo = f"Tabela V - {TITULO_AC2024} para {LOCAIS[uf]}"
    exigir_ancoras(aba, linhas, ancoras_renda(CONCEITO, titulo))
    saida: list[dict[str, Any]] = []
    for c, (n, r) in enumerate(centis_de_renda(aba, linhas), start=1):
        lo, hi = rfb_band(c)
        base = {
            "dataset_id": DATASET,
            "nivel_fonte": "1",
            "orgao": "Receita Federal (CETAD/COEST)",
            "documento": "Distribuicao da Renda por Centis AC2024 - RB4 por UF",
            "url": ARQUIVO.url,
            "ano_ref": 2024,
            "pais": "BRA",
            "recorte_geo": "Exterior (residentes no exterior)" if uf == EXTERIOR else uf,
            "unidade_analise": "declarante_irpf",
            "populacao_coberta": f"Declarantes DIRPF 2025 - {uf}",
            "variavel_ordenacao": CONCEITO,
            "percentil_inf": lo,
            "percentil_sup": hi,
            "faixa_idade": "total",
            "sexo": "total",
            "outro_recorte": f"centil_rfb_{c}",
            "moeda": "BRL",
            "base_preco": "corrente_2024",
            "periodicidade": "anual",
            "verificacao": VERIFICACAO,
        }
        for col, variavel, estatistica, extra in (
            ("C", "contribuintes", "contagem", {"moeda": "PESSOAS", "base_preco": None}),
            ("E", CONCEITO, "limite_superior", {"notas": NOTA_MAXIMO} if c in (100, 110, 120) else {}),
            ("H", CONCEITO, "media", {}),
        ):
            saida.append(
                linha_distribuicao(
                    base,
                    localizacao=loc(aba, col, n),
                    variavel=variavel,
                    estatistica=estatistica,
                    valor=numero(aba, r, n, col),
                    **extra,
                )
            )
    return saida


def ler(caminho: Path, abas: Sequence[str] = ABAS) -> pd.DataFrame:
    """Tabela de distribuições (tipos de staging) das abas `abas`, que devem ser as do arquivo."""
    desconhecidas = [a for a in abas if not a.endswith("V") or a[:-1] not in LOCAIS]
    if desconhecidas:
        raise LayoutInesperado(f"abas desconhecidas {desconhecidas}; esperadas {list(ABAS)}")
    planilhas = ler_abas(caminho, abas)
    linhas: list[dict[str, Any]] = []
    for aba in abas:
        linhas.extend(_linhas_da_aba(aba, planilhas[aba]))
    return normalizar_distribuicao(pd.DataFrame(linhas, columns=list(COLUNAS_STAGING)))


def extrair_de(caminho: Path, staging_dir: Path, abas: Sequence[str] = ABAS) -> list[str]:
    tabela = ler(caminho, abas)
    nome = gravar_distribuicao(tabela, staging_dir, ID)
    evento("tabela_gravada", fonte=ID, tabela=nome, linhas=len(tabela))
    return [nome]


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    return extrair_de(raw_dir / ARQUIVO.nome, staging_dir)


FONTE = Fonte(id=ID, arquivos=(ARQUIVO,), extrair=extrair, datasets=(DATASET,))
