"""Fonte rfb_centis_br: centis nacionais AC2024 (11 rankings), âncoras de layout e paridade com o pacote."""

from __future__ import annotations

import math
import os
from collections.abc import Callable, Iterable
from functools import cache
from pathlib import Path

import openpyxl
import pandas as pd
import pytest
from openpyxl.worksheet.worksheet import Worksheet

from calc_data import registry
from calc_data.erros import LayoutInesperado
from calc_data.paths import raiz_repositorio
from calc_data.schema import (
    COLUNA_VERIFICACAO,
    COLUNAS_DISTRIBUICAO,
    COLUNAS_FLOAT,
    ler_csv_distribuicao,
    ler_distribuicoes,
    normalizar_distribuicao,
)
from calc_data.sources import rfb_centis_br

FIXTURES = Path(__file__).parent / "fixtures"
FIXTURE_BRV = FIXTURES / "rfb_centis_br" / "brv.xlsx"
URL_INGEST = (
    "https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/estudos/distribuicao-da-renda/"
    "distribuicao-de-renda-por-centis-estudo-ampliado-2017-a-2023/2024/centis-br-ac2024.xlsx/@@download/file"
)
CHAVE = [
    "dataset_id",
    "pais",
    "recorte_geo",
    "ano_ref",
    "variavel",
    "estatistica",
    "faixa_idade",
    "sexo",
    "outro_recorte",
    "percentil_inf",
    "percentil_sup",
]
TOLERANCIA_RELATIVA = 1e-9


# ---------- comparação com o pacote (usada também pelos testes de rfb_centis_uf e rfb_bens) ----------


@cache
def _pacote() -> pd.DataFrame:
    t = ler_csv_distribuicao(raiz_repositorio() / "distribuicoes.csv", com_verificacao=False)
    t[COLUNA_VERIFICACAO] = "pacote"
    return normalizar_distribuicao(t)


def linhas_do_pacote(filtro: Callable[[pd.DataFrame], pd.Series]) -> pd.DataFrame:
    p = _pacote()
    return p[filtro(p)].reset_index(drop=True)


def diferencas(saida: pd.DataFrame, esperado: pd.DataFrame) -> list[str]:
    """Mesmo conjunto de chaves; `valor` igual com tolerância relativa; demais colunas iguais."""
    a = saida.set_index(CHAVE)
    b = esperado.set_index(CHAVE)
    difs: list[str] = []
    for nome, t in (("saida", a), ("pacote", b)):
        if t.index.has_duplicates:
            difs.append(f"chave duplicada em {nome}: {list(t.index[t.index.duplicated()][:3])}")
    so_saida = a.index.difference(b.index)
    so_pacote = b.index.difference(a.index)
    if len(so_saida):
        difs.append(f"{len(so_saida)} chaves só na saída, ex. {list(so_saida[:3])}")
    if len(so_pacote):
        difs.append(f"{len(so_pacote)} chaves só no pacote, ex. {list(so_pacote[:3])}")
    if difs:
        return difs
    b = b.loc[a.index]
    for col in COLUNAS_DISTRIBUICAO:
        if col in CHAVE:
            continue
        for k, x, y in zip(a.index, a[col], b[col], strict=True):
            if col in COLUNAS_FLOAT:
                iguais = (pd.isna(x) and pd.isna(y)) or (
                    not pd.isna(x) and not pd.isna(y) and math.isclose(x, y, rel_tol=TOLERANCIA_RELATIVA)
                )
            else:
                iguais = (pd.isna(x) and pd.isna(y)) or x == y
            if not iguais:
                difs.append(f"{k} {col}: saida={x!r} pacote={y!r}")
    return difs


# ---------- utilidades de fixture ----------


def copia_alterada(origem: Path, destino: Path, alterar: Callable[[openpyxl.Workbook], None]) -> Path:
    wb = openpyxl.load_workbook(origem)
    alterar(wb)
    wb.save(destino)
    return destino


def _aba(wb: openpyxl.Workbook, nome: str) -> Worksheet:
    ws = wb[nome]
    assert isinstance(ws, Worksheet)
    return ws


def _contagem(t: pd.DataFrame, colunas: Iterable[str]) -> dict[tuple[str, ...], int]:
    return {tuple(map(str, k)): int(v) for k, v in t.groupby(list(colunas)).size().items()}


# ---------- contrato ----------


def test_registry_descobre_a_fonte_e_seus_datasets() -> None:
    fonte = registry.descobrir()["rfb_centis_br"]
    assert fonte is rfb_centis_br.FONTE
    assert fonte.datasets == tuple(
        f"RFB_CENTIS_AC2024_{c}" for c in ("RTB", *(f"RB{i}" for i in range(1, 11)))
    )
    (arq,) = fonte.arquivos
    assert (arq.nome, arq.url, arq.fonte_id) == (
        "rfb_centis_br_ac2024.xlsx",
        URL_INGEST,
        "RFB_CENTIS_BR_AC2024",
    )


@pytest.mark.parametrize(
    ("centil", "faixa"),
    [
        (1, (0, 1)),
        (100, (99, 100)),
        (101, (99.0, 99.1)),
        (110, (99.9, 100.0)),
        (111, (99.9, 99.91)),
        (120, (99.99, 100.0)),
    ],
)
def test_rfb_band(centil: int, faixa: tuple[float, float]) -> None:
    assert rfb_centis_br.rfb_band(centil) == faixa


# ---------- paridade com o pacote (fixture: aba BRV recortada do arquivo real) ----------


def test_fixture_brv_reproduz_as_linhas_rb4_do_pacote() -> None:
    saida = rfb_centis_br.ler(FIXTURE_BRV, {"BRV": "RB4"})
    esperado = linhas_do_pacote(lambda p: p["dataset_id"] == "RFB_CENTIS_AC2024_RB4")
    assert len(saida) == len(esperado) == 960
    assert diferencas(saida, esperado) == []
    assert saida["verificacao"].str.startswith("verificado").all()


def test_extrair_de_grava_distribuicao_da_fonte(tmp_path: Path) -> None:
    nomes = rfb_centis_br.extrair_de(FIXTURE_BRV, tmp_path, {"BRV": "RB4"})
    assert nomes == ["distribuicoes/rfb_centis_br"]
    t = ler_distribuicoes(tmp_path)
    assert _contagem(t, ["variavel", "estatistica"]) == {
        ("RB4", "limite_superior"): 120,
        ("RB4", "soma"): 120,
        ("RB4", "media"): 120,
        ("contribuintes", "contagem"): 120,
        ("bens_e_direitos_total", "soma"): 120,
        ("dividas_e_onus", "soma"): 120,
        ("lucros_e_dividendos", "soma"): 120,
        ("imposto_devido", "soma"): 120,
    }


# ---------- âncoras de layout ----------


def test_rotulo_de_coluna_trocado_levanta(tmp_path: Path) -> None:
    def trocar(wb: openpyxl.Workbook) -> None:
        _aba(wb, "BRV")["E6"] = "Soma de RB4 do Centil"

    arq = copia_alterada(FIXTURE_BRV, tmp_path / "x.xlsx", trocar)
    with pytest.raises(
        LayoutInesperado, match=r"BRV!E6.*Limite superior de RB4 do Centil.*Soma de RB4 do Centil"
    ):
        rfb_centis_br.ler(arq, {"BRV": "RB4"})


def test_conceito_da_aba_diferente_do_esperado_levanta() -> None:
    with pytest.raises(LayoutInesperado, match=r"BRV!B4"):
        rfb_centis_br.ler(FIXTURE_BRV, {"BRV": "RB3"})


@pytest.mark.parametrize(
    ("celula", "valor"),
    [
        ("B3", "Tabela V - Informações da DIRPF 2026 (Ano-Calendário 2025) agrupadas por Centis"),
        ("AR5", "IR"),
        ("W6", "Outros"),
        ("BH5", "Bens"),
        ("AS7", "[R$ mil]"),
        ("C5", "Declarações"),
    ],
)
def test_ancoras_de_cabecalho(tmp_path: Path, celula: str, valor: str) -> None:
    def trocar(wb: openpyxl.Workbook) -> None:
        _aba(wb, "BRV")[celula] = valor

    arq = copia_alterada(FIXTURE_BRV, tmp_path / "x.xlsx", trocar)
    with pytest.raises(LayoutInesperado, match=f"BRV!{celula}"):
        rfb_centis_br.ler(arq, {"BRV": "RB4"})


def test_abas_diferentes_das_esperadas_levanta() -> None:
    with pytest.raises(LayoutInesperado, match="abas"):
        rfb_centis_br.ler(FIXTURE_BRV)


def test_linha_com_centil_nao_numerico_levanta_em_vez_de_descartar(tmp_path: Path) -> None:
    def trocar(wb: openpyxl.Workbook) -> None:
        _aba(wb, "BRV")["B50"] = "43*"

    arq = copia_alterada(FIXTURE_BRV, tmp_path / "x.xlsx", trocar)
    with pytest.raises(LayoutInesperado, match=r"BRV!B50"):
        rfb_centis_br.ler(arq, {"BRV": "RB4"})


def test_linha_a_mais_levanta(tmp_path: Path) -> None:
    def trocar(wb: openpyxl.Workbook) -> None:
        _aba(wb, "BRV")["B129"] = "Fonte: RFB"

    arq = copia_alterada(FIXTURE_BRV, tmp_path / "x.xlsx", trocar)
    with pytest.raises(LayoutInesperado, match=r"BRV.*120 linhas.*122"):
        rfb_centis_br.ler(arq, {"BRV": "RB4"})


def test_linha_a_menos_levanta(tmp_path: Path) -> None:
    def trocar(wb: openpyxl.Workbook) -> None:
        _aba(wb, "BRV").delete_rows(60)

    arq = copia_alterada(FIXTURE_BRV, tmp_path / "x.xlsx", trocar)
    with pytest.raises(LayoutInesperado, match=r"BRV.*120 linhas.*119"):
        rfb_centis_br.ler(arq, {"BRV": "RB4"})


def test_linhas_vazias_no_fim_sao_ignoradas(tmp_path: Path) -> None:
    def trocar(wb: openpyxl.Workbook) -> None:
        _aba(wb, "BRV")["B140"] = None  # cria a célula vazia: dimensão vai até a linha 140

    arq = copia_alterada(FIXTURE_BRV, tmp_path / "x.xlsx", trocar)
    assert len(rfb_centis_br.ler(arq, {"BRV": "RB4"})) == 960


def test_valor_vazio_em_coluna_lida_levanta(tmp_path: Path) -> None:
    def trocar(wb: openpyxl.Workbook) -> None:
        _aba(wb, "BRV")["H40"] = None

    arq = copia_alterada(FIXTURE_BRV, tmp_path / "x.xlsx", trocar)
    with pytest.raises(LayoutInesperado, match=r"BRV!H40"):
        rfb_centis_br.ler(arq, {"BRV": "RB4"})


# ---------- arquivo real (só roda com CALC_DATA_DIR apontando para um raw/ baixado) ----------


def arquivo_real(nome: str) -> Path | None:
    dados = os.environ.get("CALC_DATA_DIR")
    caminho = Path(dados) / "raw" / nome if dados else None
    return caminho if caminho is not None and caminho.exists() else None


REAL = arquivo_real("rfb_centis_br_ac2024.xlsx")


@pytest.mark.skipif(REAL is None, reason="arquivo real ausente (defina CALC_DATA_DIR e rode calc-data fetch)")
def test_arquivo_real_reproduz_o_pacote() -> None:
    assert REAL is not None
    saida = rfb_centis_br.ler(REAL)
    esperado = linhas_do_pacote(lambda p: p["dataset_id"].isin(rfb_centis_br.DATASETS))
    assert len(saida) == len(esperado) == 10 * 720 + 960
    assert diferencas(saida, esperado) == []
