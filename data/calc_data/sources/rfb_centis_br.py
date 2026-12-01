"""Receita Federal: distribuição da renda por centis AC2024, 11 rankings nacionais (abas BRI..BRXI).

Porta `ingest.py` (bloco "RFB centis AC2024") sem mudar a lógica de layout: dados a partir da
linha 8, coluna B = centil (1..120), C contagem, E limite superior, F soma, H média, AS bens,
BH dívidas; só no RB4 também W (lucros e dividendos) e AR (imposto devido).

Diferenças em relação ao script, todas para erro explícito em vez de leitura silenciosa:
- antes de ler, confere as âncoras de cabeçalho (título na linha 3, conceito na linha 4, rótulos
  das colunas lidas nas linhas 5-6, unidade "[R$]" na linha 7) e as abas do arquivo;
- cada aba tem exatamente 120 linhas de dados com centis 1..120 em ordem (o script descartava em
  silêncio toda linha cujo centil não fosse número);
- célula lida vazia ou não numérica levanta `LayoutInesperado` (o script gravava "NA").

As utilidades deste módulo (âncoras, faixas de centil) são reusadas por `rfb_centis_uf` e `rfb_bens`.
"""

from __future__ import annotations

import re
from collections.abc import Callable, Mapping, Sequence
from pathlib import Path
from typing import Any

import openpyxl  # type: ignore[import-untyped]
import pandas as pd
from openpyxl.utils import column_index_from_string, coordinate_to_tuple  # type: ignore[import-untyped]

from calc_data.erros import LayoutInesperado
from calc_data.fonte import Arquivo, Fonte
from calc_data.log import evento
from calc_data.schema import COLUNAS_STAGING, gravar_distribuicao, normalizar_distribuicao

ID = "rfb_centis_br"
RFB_BASE = (
    "https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/estudos/"
    "distribuicao-da-renda/distribuicao-de-renda-por-centis-estudo-ampliado-2017-a-2023/2024/"
)
ARQUIVO = Arquivo(
    nome="rfb_centis_br_ac2024.xlsx",
    url=RFB_BASE + "centis-br-ac2024.xlsx/@@download/file",
    fonte_id="RFB_CENTIS_BR_AC2024",
)
# aba -> conceito de renda que ordena o ranking (ordem do arquivo)
CONCEITOS: dict[str, str] = {
    "BRI": "RTB",
    "BRII": "RB1",
    "BRIII": "RB2",
    "BRIV": "RB3",
    "BRV": "RB4",
    "BRVI": "RB5",
    "BRVII": "RB6",
    "BRVIII": "RB7",
    "BRIX": "RB8",
    "BRX": "RB9",
    "BRXI": "RB10",
}
DATASETS: tuple[str, ...] = tuple(f"RFB_CENTIS_AC2024_{c}" for c in CONCEITOS.values())
VERIFICACAO = "verificado: extraido da fonte primaria com ancoras de layout (calc_data.sources.rfb_centis_br)"

PRIMEIRA_LINHA_DADOS = 8
CENTIS = 120
COLUNAS_MINIMAS = 60
TITULO_AC2024 = "Informações da DIRPF 2025 (Ano-Calendário 2024) agrupadas por Centis"
TEXTO_RTB = "Renda Tributável Bruta"
NOTA_MAXIMO = "Centil 100 e 110 trazem o maximo do grupo (=maximo absoluto), nao um corte"

Ancora = str | re.Pattern[str]


# ---------- utilidades de layout (reusadas pelas outras fontes RFB) ----------


def rfb_band(c: int) -> tuple[float, float]:
    """Código do centil -> (pct_inf, pct_sup) da distribuição de declarantes (igual a ingest.py)."""
    if c <= 100:
        return c - 1, c
    if c <= 110:
        return round(99 + (c - 101) / 10, 3), round(99 + (c - 100) / 10, 3)
    return round(99.9 + (c - 111) / 100, 4), round(99.9 + (c - 110) / 100, 4)


def _texto(v: Any) -> str:
    """Texto de célula com espaços colapsados (diferença só de espaços não é mudança de layout)."""
    return " ".join(str(v).split())


def ler_abas(
    caminho: Path, esperadas: Sequence[str], *, ordenadas: bool = True
) -> dict[str, list[tuple[Any, ...]]]:
    """Lê as abas do arquivo como linhas de valores; as abas têm de ser exatamente as esperadas."""
    wb = openpyxl.load_workbook(caminho, read_only=True, data_only=True)
    try:
        nomes = list(wb.sheetnames)
        if (nomes if ordenadas else sorted(nomes)) != (list(esperadas) if ordenadas else sorted(esperadas)):
            raise LayoutInesperado(f"{caminho.name}: abas esperadas {list(esperadas)}, vieram {nomes}")
        abas: dict[str, list[tuple[Any, ...]]] = {}
        for nome in nomes:
            linhas = list(wb[nome].iter_rows(values_only=True))
            largura = max((len(r) for r in linhas), default=0)
            abas[nome] = [tuple(r) + (None,) * (largura - len(r)) for r in linhas]
        return abas
    finally:
        wb.close()


def celula(linhas: Sequence[tuple[Any, ...]], ref: str) -> Any:
    i, j = coordinate_to_tuple(ref)
    if i > len(linhas) or j > len(linhas[i - 1]):
        return None
    return linhas[i - 1][j - 1]


def exigir_ancoras(aba: str, linhas: Sequence[tuple[Any, ...]], ancoras: Mapping[str, Ancora]) -> None:
    """Cada célula tem o texto esperado (str: igual; regex: casa inteira); senão `LayoutInesperado`."""
    erros = []
    for ref, esperado in ancoras.items():
        v = celula(linhas, ref)
        veio = None if v is None else _texto(v)
        ok = veio is not None and (
            esperado.fullmatch(veio) is not None
            if isinstance(esperado, re.Pattern)
            else veio == _texto(esperado)
        )
        if not ok:
            alvo = esperado.pattern if isinstance(esperado, re.Pattern) else esperado
            erros.append(f"{aba}!{ref}: esperado {alvo!r}, veio {v!r}")
    if erros:
        raise LayoutInesperado("layout inesperado: " + "; ".join(erros))


def exigir_largura(aba: str, linhas: Sequence[tuple[Any, ...]], minimo: int) -> None:
    largura = max((len(r) for r in linhas), default=0)
    if largura < minimo:
        raise LayoutInesperado(f"{aba}: esperadas ao menos {minimo} colunas, vieram {largura}")


def linhas_de_dados(
    aba: str, linhas: Sequence[tuple[Any, ...]], esperadas: int, primeira: int = PRIMEIRA_LINHA_DADOS
) -> list[tuple[int, tuple[Any, ...]]]:
    """(nº da linha na planilha, valores) das linhas de dados; exige exatamente `esperadas` linhas.

    Só linhas inteiramente vazias ao fim da aba são ignoradas; qualquer outra conta.
    """
    dados = list(enumerate(linhas[primeira - 1 :], start=primeira))
    vazias = 0
    while dados and all(v is None for v in dados[-1][1]):
        dados.pop()
        vazias += 1
    if vazias:
        evento("linhas_vazias_ignoradas", aba=aba, linhas=vazias)
    if len(dados) != esperadas:
        raise LayoutInesperado(
            f"{aba}: esperadas {esperadas} linhas de dados a partir da linha {primeira}, vieram {len(dados)}"
        )
    return dados


def numero(aba: str, linha: tuple[Any, ...], n: int, coluna: str) -> float | int:
    v = linha[column_index_from_string(coluna) - 1]
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        raise LayoutInesperado(f"{aba}!{coluna}{n}: esperado número, veio {v!r}")
    return v


def exigir_centil(aba: str, linha: tuple[Any, ...], n: int, coluna: str, esperado: int) -> None:
    v = numero(aba, linha, n, coluna)
    if v != esperado:
        raise LayoutInesperado(f"{aba}!{coluna}{n}: esperado centil {esperado}, veio {v!r}")


def linha_distribuicao(base: Mapping[str, Any], **campos: Any) -> dict[str, Any]:
    """Uma linha com todas as colunas de staging; ausentes ficam nulas (como "NA" no pacote)."""
    r: dict[str, Any] = dict.fromkeys(COLUNAS_STAGING)
    r.update(base)
    r.update(campos)
    return r


def loc(aba: str, coluna: str, n: int) -> str:
    return f"{aba}!{coluna}{n}"


# ---------- âncoras das planilhas de centis por renda (nacional e por UF) ----------


def ancoras_renda(conceito: str, titulo: Ancora) -> dict[str, Ancora]:
    """Âncoras comuns às abas de centis de renda AC2024 (layout de 61 colunas)."""
    de = "da" if conceito == "RTB" else "de"  # no RTB: "Limite superior de", mas "Soma da"/"Média da"
    conceito_linha4: Ancora = (
        f"Classificada pela {TEXTO_RTB}"
        if conceito == "RTB"
        else re.compile(rf"Classificada por {re.escape(conceito)} \({re.escape(conceito)} = .*\)")
    )
    return {
        "B3": titulo,
        "B4": conceito_linha4,
        "B5": "Centil",
        "C5": "Quantidade de Contribu intes",
        "E5": f"{conceito} ({TEXTO_RTB})" if conceito == "RTB" else conceito,
        "E6": f"Limite superior de {conceito} do Centil",
        "F6": f"Soma {de} {conceito} do Centil",
        "H6": f"Média {de} {conceito} do Centil",
        "W5": "Rendimentos Isentos",
        "W6": "Lucros e dividendos",
        "AR5": "Imposto Devido",
        "AS5": "Bens e Direitos",
        "AS6": "Total Bens e Direitos",
        "BH5": "Dívidas e Ônus",
        **{f"{c}7": "[R$]" for c in ("E", "F", "H", "W", "AR", "AS", "BH")},
    }


def centis_de_renda(aba: str, linhas: Sequence[tuple[Any, ...]]) -> list[tuple[int, tuple[Any, ...]]]:
    """Linhas de dados de uma aba de centis de renda: 120 linhas, coluna B = 1..120 em ordem."""
    exigir_largura(aba, linhas, COLUNAS_MINIMAS)
    dados = linhas_de_dados(aba, linhas, CENTIS)
    for c, (n, r) in enumerate(dados, start=1):
        exigir_centil(aba, r, n, "B", c)
    return dados


# ---------- extração ----------


def _somador(
    saida: list[dict[str, Any]], base: Mapping[str, Any], aba: str, r: tuple[Any, ...], n: int
) -> Callable[..., None]:
    """add(coluna, variavel, estatistica, **campos): acrescenta a linha lida da célula `coluna``n`."""

    def add(col: str, variavel: str, estatistica: str, **extra: Any) -> None:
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

    return add


def _linhas_da_aba(aba: str, conc: str, linhas: Sequence[tuple[Any, ...]]) -> list[dict[str, Any]]:
    romano = aba.removeprefix("BR")
    exigir_ancoras(aba, linhas, ancoras_renda(conc, f"Tabela {romano} - {TITULO_AC2024}"))
    saida: list[dict[str, Any]] = []
    for c, (n, r) in enumerate(centis_de_renda(aba, linhas), start=1):
        lo, hi = rfb_band(c)
        base = {
            "dataset_id": f"RFB_CENTIS_AC2024_{conc}",
            "nivel_fonte": "1",
            "orgao": "Receita Federal (CETAD/COEST)",
            "documento": "Distribuicao da Renda por Centis AC2024 (pub. 30/03/2026)",
            "url": ARQUIVO.url,
            "ano_ref": 2024,
            "pais": "BRA",
            "recorte_geo": "Brasil",
            "unidade_analise": "declarante_irpf",
            "populacao_coberta": "Declarantes DIRPF 2025",
            "variavel_ordenacao": conc,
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
        add = _somador(saida, base, aba, r, n)

        add("C", "contribuintes", "contagem", moeda="PESSOAS", base_preco=None)
        add("E", conc, "limite_superior", notas=NOTA_MAXIMO if c in (100, 110, 120) else None)
        add("F", conc, "soma")
        add("H", conc, "media")
        add(
            "AS",
            "bens_e_direitos_total",
            "soma",
            notas="Bens somados DENTRO de centil de renda; nao serve para ranking de patrimonio",
        )
        add("BH", "dividas_e_onus", "soma", notas="Dividas somadas DENTRO de centil de renda")
        if conc == "RB4":
            add("W", "lucros_e_dividendos", "soma")
            add("AR", "imposto_devido", "soma")
    return saida


def ler(caminho: Path, abas: Mapping[str, str] = CONCEITOS) -> pd.DataFrame:
    """Tabela de distribuições (tipos de staging) das abas `abas` ({aba: conceito})."""
    planilhas = ler_abas(caminho, list(abas))
    linhas: list[dict[str, Any]] = []
    for aba, conc in abas.items():
        linhas.extend(_linhas_da_aba(aba, conc, planilhas[aba]))
    return normalizar_distribuicao(pd.DataFrame(linhas, columns=list(COLUNAS_STAGING)))


def extrair_de(caminho: Path, staging_dir: Path, abas: Mapping[str, str] = CONCEITOS) -> list[str]:
    tabela = ler(caminho, abas)
    nome = gravar_distribuicao(tabela, staging_dir, ID)
    evento("tabela_gravada", fonte=ID, tabela=nome, linhas=len(tabela))
    return [nome]


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    return extrair_de(raw_dir / ARQUIVO.nome, staging_dir)


FONTE = Fonte(id=ID, arquivos=(ARQUIVO,), extrair=extrair, datasets=DATASETS)
