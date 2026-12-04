"""Fonte rfb_bens: bens e direitos por centis de BENS 2006-2021 (Tabela III), âncoras e paridade."""

from __future__ import annotations

import re
from pathlib import Path

import openpyxl
import pytest

from calc_data import registry
from calc_data.erros import LayoutInesperado
from calc_data.schema import ler_distribuicoes
from calc_data.sources import rfb_bens

from .test_rfb_centis_br import _aba, arquivo_real, copia_alterada, diferencas, linhas_do_pacote

FIXTURE = Path(__file__).parent / "fixtures" / "rfb_bens" / "br7.xlsx"
DATASET = "RFB_BENS_CENTIS_T3"
URL_INGEST = (
    "https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/estudos/distribuicao-da-renda/"
    "distribuicao-dos-bens-e-direitos-por-centis-de-2006-a-2021/distribuicao-de-bens-e-direitos-3.xlsx/@@download/file"
)
LINHAS_POR_ABA = 1 + 120 * 5  # centil 0 só tem contagem


def test_registry_descobre_a_fonte_e_seu_dataset() -> None:
    fonte = registry.descobrir()["rfb_bens"]
    assert fonte is rfb_bens.FONTE
    assert fonte.datasets == (DATASET,)
    (arq,) = fonte.arquivos
    assert (arq.nome, arq.url, arq.fonte_id) == ("rfb_bens_t3.xlsx", URL_INGEST, "RFB_BENS_T3")


def test_abas_esperadas_sao_16_anos() -> None:
    assert tuple(f"BR{n}" for n in range(7, 23)) == rfb_bens.ABAS


def test_fixture_br7_reproduz_as_linhas_de_2006_do_pacote() -> None:
    saida = rfb_bens.ler(FIXTURE, ("BR7",))
    esperado = linhas_do_pacote(lambda p: (p["dataset_id"] == DATASET) & (p["ano_ref"] == 2006))
    assert len(saida) == len(esperado) == LINHAS_POR_ABA
    assert diferencas(saida, esperado) == []
    zero = saida[saida["outro_recorte"] == "centil_0_bens_zerados"]
    assert list(zero["estatistica"]) == ["contagem"]


def test_extrair_de_grava_distribuicao_da_fonte(tmp_path: Path) -> None:
    assert rfb_bens.extrair_de(FIXTURE, tmp_path, ("BR7",)) == ["distribuicoes/rfb_bens"]
    t = ler_distribuicoes(tmp_path)
    assert len(t) == LINHAS_POR_ABA
    assert set(t["ano_ref"]) == {2006}


def test_divida_vazia_vira_zero_como_no_pacote_mas_com_nota(tmp_path: Path) -> None:
    def trocar(wb: openpyxl.Workbook) -> None:
        _aba(wb, "BR7")["Z50"] = None

    arq = copia_alterada(FIXTURE, tmp_path / "x.xlsx", trocar)
    saida = rfb_bens.ler(arq, ("BR7",))
    z50 = saida[saida["localizacao"] == "BR7!Z50"]
    assert list(z50["valor"]) == [0.0]
    assert "celula vazia" in str(z50["notas"].iloc[0])
    outras = saida[(saida["variavel"] == "dividas_e_onus") & (saida["localizacao"] != "BR7!Z50")]
    assert not outras["notas"].str.contains("celula vazia").any()


@pytest.mark.parametrize(
    ("celula", "valor", "esperado"),
    [
        ("G6", "Bens e Direitos Acumulados do Centil", "Soma de Bens e Direitos do Centil"),
        ("G7", "[R$]", "[R$ milhões]"),
        ("Z7", "[R$ mil]", "[R$ milhões]"),
        ("Z5", "Imposto Devido", "Dívidas e Ônus"),
        ("E5", "Centil", "Quantidade de Contribu intes"),
        ("F6", "Média de Bens e Direitos do Centil", "Limite superior de Bens e Direitos do Centil"),
        ("B4", "Classificada pela Renda Tributável Bruta", "Classificada pela soma de Bens e Direitos"),
    ],
)
def test_rotulo_trocado_levanta(tmp_path: Path, celula: str, valor: str, esperado: str) -> None:
    def trocar(wb: openpyxl.Workbook) -> None:
        _aba(wb, "BR7")[celula] = valor

    arq = copia_alterada(FIXTURE, tmp_path / "x.xlsx", trocar)
    with pytest.raises(LayoutInesperado, match=rf"BR7!{celula}.*{re.escape(esperado)}"):
        rfb_bens.ler(arq, ("BR7",))


def test_ano_do_titulo_diferente_da_aba_levanta(tmp_path: Path) -> None:
    def trocar(wb: openpyxl.Workbook) -> None:
        ws = _aba(wb, "BR7")
        ws["B3"] = str(ws["B3"].value).replace(
            "DIRPF 2007 (Ano-Calendário 2006)", "DIRPF 2008 (Ano-Calendário 2007)"
        )

    arq = copia_alterada(FIXTURE, tmp_path / "x.xlsx", trocar)
    with pytest.raises(LayoutInesperado, match=r"BR7!B3.*2007"):
        rfb_bens.ler(arq, ("BR7",))


def test_titulo_sem_ano_calendario_levanta(tmp_path: Path) -> None:
    def trocar(wb: openpyxl.Workbook) -> None:
        _aba(wb, "BR7")["B3"] = "Tabela III - Informações da DIRPF 2007 agrupadas por Centis"

    arq = copia_alterada(FIXTURE, tmp_path / "x.xlsx", trocar)
    with pytest.raises(LayoutInesperado, match=r"BR7!B3"):
        rfb_bens.ler(arq, ("BR7",))


@pytest.mark.parametrize(
    ("celula", "valor"),
    [
        ("C112", None),
        ("B112", 104),
        ("D125", "7"),
        ("B30", "x"),
        ("E60", None),
        ("G70", "-"),
        ("Z80", "n.d."),
    ],
)
def test_celula_de_dado_inesperada_levanta_em_vez_de_descartar(
    tmp_path: Path, celula: str, valor: object
) -> None:
    def trocar(wb: openpyxl.Workbook) -> None:
        _aba(wb, "BR7")[celula] = valor

    arq = copia_alterada(FIXTURE, tmp_path / "x.xlsx", trocar)
    with pytest.raises(LayoutInesperado, match=rf"BR7!.{{1}}{celula[1:]}"):
        rfb_bens.ler(arq, ("BR7",))


def test_linha_a_menos_levanta(tmp_path: Path) -> None:
    def trocar(wb: openpyxl.Workbook) -> None:
        _aba(wb, "BR7").delete_rows(20)

    arq = copia_alterada(FIXTURE, tmp_path / "x.xlsx", trocar)
    with pytest.raises(LayoutInesperado, match=r"BR7.*121 linhas.*120"):
        rfb_bens.ler(arq, ("BR7",))


def test_abas_diferentes_das_esperadas_levanta() -> None:
    with pytest.raises(LayoutInesperado, match="abas"):
        rfb_bens.ler(FIXTURE)


REAL = arquivo_real("rfb_bens_t3.xlsx")


@pytest.mark.skipif(REAL is None, reason="arquivo real ausente (defina CALC_DATA_DIR e rode calc-data fetch)")
def test_arquivo_real_reproduz_o_pacote() -> None:
    assert REAL is not None
    saida = rfb_bens.ler(REAL)
    esperado = linhas_do_pacote(lambda p: p["dataset_id"] == DATASET)
    assert len(saida) == len(esperado) == 16 * LINHAS_POR_ABA
    assert diferencas(saida, esperado) == []
    assert sorted(set(saida["ano_ref"])) == list(range(2006, 2022))
