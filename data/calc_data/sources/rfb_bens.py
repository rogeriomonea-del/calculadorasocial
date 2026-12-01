"""Receita Federal: bens e direitos por centis de BENS, 2006-2021 (Tabela III; abas BR7..BR22).

Porta `ingest.py` (bloco "RFB bens e direitos") sem mudar a lógica de layout: dados a partir da
linha 8; centil hierárquico em B (0..100), C (101..110 como 1..10) e D (111..120 como 1..10);
E contagem, F limite superior, G soma em R$ milhões (x 1e6), I média, Z dívidas em R$ milhões
(x 1e6); a linha do centil 0 (bens zerados) só tem contagem.

Diferenças em relação ao script, todas para erro explícito em vez de leitura silenciosa:
- confere as abas, o título da linha 3 (o ano da DIRPF tem de ser o da aba e o "Ano-Calendário"
  o anterior), o conceito da linha 4, os rótulos das colunas lidas e as unidades "[R$]" e
  "[R$ milhões]" da linha 7;
- cada aba tem exatamente 121 linhas de dados (centil 0 + 120 centis) na ordem hierárquica
  esperada; o script descartava em silêncio linhas sem centil ou sem contagem numérica;
- célula lida vazia ou não numérica levanta `LayoutInesperado`, exceto a dívida (Z) vazia: o script
  gravava `(Z or 0) * 1e6`, e esse valor (0) é mantido, mas a linha leva a marca em `notas` e a
  contagem dessas células vai para o log (evento `dividas_vazias`).
"""

from __future__ import annotations

from collections.abc import Sequence
from pathlib import Path
from typing import Any

import pandas as pd
from openpyxl.utils import column_index_from_string  # type: ignore[import-untyped]

from calc_data.erros import LayoutInesperado
from calc_data.fonte import Arquivo, Fonte
from calc_data.log import evento
from calc_data.schema import COLUNAS_STAGING, gravar_distribuicao, normalizar_distribuicao
from calc_data.sources.rfb_centis_br import (
    Ancora,
    exigir_ancoras,
    exigir_largura,
    ler_abas,
    linha_distribuicao,
    linhas_de_dados,
    loc,
    numero,
    rfb_band,
)

ID = "rfb_bens"
ARQUIVO = Arquivo(
    nome="rfb_bens_t3.xlsx",
    url=(
        "https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/estudos/distribuicao-da-renda/"
        "distribuicao-dos-bens-e-direitos-por-centis-de-2006-a-2021/distribuicao-de-bens-e-direitos-3.xlsx"
        "/@@download/file"
    ),
    fonte_id="RFB_BENS_T3",
)
DATASET = "RFB_BENS_CENTIS_T3"
DOCUMENTO = "Distribuicao dos Bens e Direitos por Centis 2006-2021 - Tabela III (pub. 15/06/2023)"
VERIFICACAO = "verificado: extraido da fonte primaria com ancoras de layout (calc_data.sources.rfb_bens)"
# aba BR<n> = DIRPF 2000+n, Ano-Calendário 1999+n; AC2006..AC2021
ABAS: tuple[str, ...] = tuple(f"BR{n}" for n in range(7, 23))
LINHAS_DADOS = 121  # centil 0 (bens zerados) + centis 1..120
COLUNAS_MINIMAS = 26  # até Z
ANCORAS: dict[str, Ancora] = {
    "B4": "Classificada pela soma de Bens e Direitos",
    "B5": "Centil",
    "E5": "Quantidade de Contribu intes",
    "F5": "Total de Bens e Direitos",
    "F6": "Limite superior de Bens e Direitos do Centil",
    "G6": "Soma de Bens e Direitos do Centil",
    "I6": "Média de Bens e Direitos do Centil",
    "Z5": "Dívidas e Ônus",
    "F7": "[R$]",
    "G7": "[R$ milhões]",
    "I7": "[R$]",
    "Z7": "[R$ milhões]",
}
COLUNAS_CENTIL = ("B", "C", "D")
NOTA_DIVIDA = "Original em R$ milhoes; dividas dentro do centil de BENS"
NOTA_DIVIDA_VAZIA = "celula vazia no original; gravado 0 como no pacote (ingest.py: (Z or 0)*1e6)"


def _centil_esperado(c: int) -> tuple[str, int]:
    """Coluna e valor em que o centil `c` aparece no layout hierárquico."""
    if c <= 100:
        return "B", c
    if c <= 110:
        return "C", c - 100
    return "D", c - 110


def _exigir_centil(aba: str, r: tuple[Any, ...], n: int, c: int) -> None:
    col, esperado = _centil_esperado(c)
    v = numero(aba, r, n, col)
    if v != esperado:
        raise LayoutInesperado(f"{aba}!{col}{n}: esperado {esperado} (centil {c}), veio {v!r}")
    if c == 0:
        return  # a linha do centil 0 traz 0 também em C
    for outra in COLUNAS_CENTIL:
        w = r[COLUNAS_CENTIL.index(outra) + 1]
        if outra != col and w is not None:
            raise LayoutInesperado(f"{aba}!{outra}{n}: esperado vazio (centil {c} fica em {col}), veio {w!r}")


def _ano(aba: str, linhas: Sequence[tuple[Any, ...]]) -> int:
    """Ano-calendário da aba, conferido no título: aba BR<n> = DIRPF 2000+n = Ano-Calendário 1999+n."""
    dirpf = 2000 + int(aba.removeprefix("BR"))
    titulo = f"Tabela III - Informações da DIRPF {dirpf} (Ano-Calendário {dirpf - 1}) agrupadas por Centis"
    exigir_ancoras(aba, linhas, {"B3": titulo, **ANCORAS})
    return dirpf - 1


def _nova(
    base: dict[str, Any],
    aba: str,
    n: int,
    col: str,
    variavel: str,
    estatistica: str,
    valor: float,
    **extra: Any,
) -> dict[str, Any]:
    return linha_distribuicao(
        base,
        localizacao=loc(aba, col, n),
        variavel=variavel,
        estatistica=estatistica,
        valor=valor,
        **extra,
    )


def _linhas_da_aba(aba: str, linhas: Sequence[tuple[Any, ...]]) -> tuple[list[dict[str, Any]], list[str]]:
    ano = _ano(aba, linhas)
    exigir_largura(aba, linhas, COLUNAS_MINIMAS)
    saida: list[dict[str, Any]] = []
    vazias: list[str] = []
    for c, (n, r) in enumerate(linhas_de_dados(aba, linhas, LINHAS_DADOS)):
        _exigir_centil(aba, r, n, c)
        lo, hi = (0, 0) if c == 0 else rfb_band(c)
        base = {
            "dataset_id": DATASET,
            "nivel_fonte": "1",
            "orgao": "Receita Federal (CETAD/COEST)",
            "documento": DOCUMENTO,
            "url": ARQUIVO.url,
            "ano_ref": ano,
            "pais": "BRA",
            "recorte_geo": "Brasil",
            "unidade_analise": "declarante_irpf",
            "populacao_coberta": (
                "Declarantes com bens zerados/sem informacao"
                if c == 0
                else "Declarantes DIRPF com bens > 0 (percentis calculados so entre eles)"
            ),
            "variavel_ordenacao": "bens_e_direitos_brutos",
            "percentil_inf": lo,
            "percentil_sup": hi,
            "faixa_idade": "total",
            "sexo": "total",
            "outro_recorte": "centil_0_bens_zerados" if c == 0 else f"centil_rfb_{c}",
            "moeda": "BRL",
            "base_preco": f"corrente_{ano}",
            "periodicidade": "estoque_31dez",
            "verificacao": VERIFICACAO,
        }
        saida.append(
            _nova(
                base,
                aba,
                n,
                "E",
                "contribuintes",
                "contagem",
                numero(aba, r, n, "E"),
                moeda="PESSOAS",
                base_preco=None,
            )
        )
        if c == 0:
            continue
        saida.append(
            _nova(
                base,
                aba,
                n,
                "F",
                "bens_e_direitos_brutos",
                "limite_superior",
                numero(aba, r, n, "F"),
                notas="Maximo absoluto do grupo, nao corte" if c in (100, 110, 120) else None,
            )
        )
        saida.append(
            _nova(
                base,
                aba,
                n,
                "G",
                "bens_e_direitos_brutos",
                "soma",
                round(numero(aba, r, n, "G") * 1e6, 2),
                notas="Original em R$ milhoes; convertido para R$",
            )
        )
        saida.append(_nova(base, aba, n, "I", "bens_e_direitos_brutos", "media", numero(aba, r, n, "I")))
        if r[column_index_from_string("Z") - 1] is None:
            vazias.append(loc(aba, "Z", n))
            divida, nota = 0.0, f"{NOTA_DIVIDA}; {NOTA_DIVIDA_VAZIA}"
        else:
            divida, nota = round(numero(aba, r, n, "Z") * 1e6, 2), NOTA_DIVIDA
        saida.append(_nova(base, aba, n, "Z", "dividas_e_onus", "soma", divida, notas=nota))
    return saida, vazias


def ler(caminho: Path, abas: Sequence[str] = ABAS) -> pd.DataFrame:
    """Tabela de distribuições (tipos de staging) das abas `abas`, que devem ser as do arquivo."""
    desconhecidas = [a for a in abas if a not in ABAS]
    if desconhecidas:
        raise LayoutInesperado(f"abas desconhecidas {desconhecidas}; esperadas {list(ABAS)}")
    planilhas = ler_abas(caminho, abas)
    linhas: list[dict[str, Any]] = []
    vazias: list[str] = []
    for aba in abas:
        da_aba, vazias_aba = _linhas_da_aba(aba, planilhas[aba])
        linhas.extend(da_aba)
        vazias.extend(vazias_aba)
    evento("dividas_vazias", fonte=ID, celulas=len(vazias), exemplos=vazias[:10])
    return normalizar_distribuicao(pd.DataFrame(linhas, columns=list(COLUNAS_STAGING)))


def extrair_de(caminho: Path, staging_dir: Path, abas: Sequence[str] = ABAS) -> list[str]:
    tabela = ler(caminho, abas)
    nome = gravar_distribuicao(tabela, staging_dir, ID)
    evento("tabela_gravada", fonte=ID, tabela=nome, linhas=len(tabela))
    return [nome]


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    return extrair_de(raw_dir / ARQUIVO.nome, staging_dir)


FONTE = Fonte(id=ID, arquivos=(ARQUIVO,), extrair=extrair, datasets=(DATASET,))
