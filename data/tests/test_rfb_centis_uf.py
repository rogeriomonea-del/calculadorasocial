"""Fonte rfb_centis_uf: centis RB4 por UF AC2024 (27 UFs + exterior), âncoras e paridade com o pacote."""

from __future__ import annotations

from pathlib import Path

import openpyxl
import pandas as pd
import pytest

from calc_data import registry
from calc_data.erros import LayoutInesperado
from calc_data.schema import ler_distribuicoes
from calc_data.sources import rfb_centis_uf
from calc_data.sources.rfb_centis_br import NOTA_MAXIMO

from .test_rfb_centis_br import _aba, arquivo_real, copia_alterada, diferencas, linhas_do_pacote

FIXTURE = Path(__file__).parent / "fixtures" / "rfb_centis_uf" / "acv_exv.xlsx"
ABAS_FIXTURE = ("ACV", "EXV")
DATASET = "RFB_CENTIS_AC2024_RB4_UF"
URL_INGEST = (
    "https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/estudos/distribuicao-da-renda/"
    "distribuicao-de-renda-por-centis-estudo-ampliado-2017-a-2023/2024/centis-rb4-ufv-ac2024.xlsx/@@download/file"
)


def _maximo(t: pd.DataFrame) -> pd.Series:
    """Linhas limite_superior dos centis 100, 110 e 120: máximo absoluto do grupo, não corte."""
    centis = {f"centil_rfb_{c}" for c in (100, 110, 120)}
    return (t["estatistica"] == "limite_superior") & t["outro_recorte"].isin(centis)


def com_nota_maximo(esperado: pd.DataFrame, n_linhas: int) -> pd.DataFrame:
    """O pacote com a única diferença aceita: `notas` = NOTA_MAXIMO nas linhas de `_maximo`.

    Confere que o pacote tem essas `n_linhas` linhas sem nota, para que a diferença seja exatamente essa.
    """
    m = _maximo(esperado)
    assert int(m.sum()) == n_linhas
    assert esperado.loc[m, "notas"].isna().all()
    t = esperado.copy()
    t.loc[m, "notas"] = NOTA_MAXIMO
    return t


def test_registry_descobre_a_fonte_e_seu_dataset() -> None:
    fonte = registry.descobrir()["rfb_centis_uf"]
    assert fonte is rfb_centis_uf.FONTE
    assert fonte.datasets == (DATASET,)
    (arq,) = fonte.arquivos
    assert (arq.nome, arq.url, arq.fonte_id) == (
        "rfb_centis_rb4_uf_ac2024.xlsx",
        URL_INGEST,
        "RFB_CENTIS_RB4_UF_AC2024",
    )


def test_abas_esperadas_sao_27_ufs_e_exterior() -> None:
    assert len(rfb_centis_uf.ABAS) == 28
    assert rfb_centis_uf.ABAS[-1] == "EXV"
    assert all(a.endswith("V") and len(a) == 3 for a in rfb_centis_uf.ABAS)


def test_fixture_reproduz_as_linhas_do_pacote() -> None:
    saida = rfb_centis_uf.ler(FIXTURE, ABAS_FIXTURE)
    esperado = linhas_do_pacote(
        lambda p: (p["dataset_id"] == DATASET) & p["localizacao"].str.match(r"^(ACV|EXV)!")
    )
    assert len(saida) == len(esperado) == 2 * 120 * 3
    assert diferencas(saida, com_nota_maximo(esperado, 2 * 3)) == []
    assert set(saida["recorte_geo"]) == {"AC", "Exterior (residentes no exterior)"}


def test_limite_superior_dos_centis_100_110_120_avisa_que_e_maximo() -> None:
    saida = rfb_centis_uf.ler(FIXTURE, ABAS_FIXTURE)
    m = _maximo(saida)
    assert int(m.sum()) == 6
    assert (saida.loc[m, "notas"] == NOTA_MAXIMO).all()
    assert saida.loc[~m, "notas"].isna().all()


def test_extrair_de_grava_distribuicao_da_fonte(tmp_path: Path) -> None:
    assert rfb_centis_uf.extrair_de(FIXTURE, tmp_path, ABAS_FIXTURE) == ["distribuicoes/rfb_centis_uf"]
    t = ler_distribuicoes(tmp_path)
    assert len(t) == 720
    assert set(t["dataset_id"]) == {DATASET}


def test_rotulo_de_coluna_trocado_levanta(tmp_path: Path) -> None:
    def trocar(wb: openpyxl.Workbook) -> None:
        _aba(wb, "EXV")["H6"] = "RB4 Acumulado do Centil"

    arq = copia_alterada(FIXTURE, tmp_path / "x.xlsx", trocar)
    with pytest.raises(LayoutInesperado, match=r"EXV!H6.*Média de RB4 do Centil.*RB4 Acumulado do Centil"):
        rfb_centis_uf.ler(arq, ABAS_FIXTURE)


def test_titulo_de_outra_uf_levanta(tmp_path: Path) -> None:
    def trocar(wb: openpyxl.Workbook) -> None:
        ws = _aba(wb, "ACV")
        ws["B3"] = str(ws["B3"].value).replace("do Acre", "de Alagoas")

    arq = copia_alterada(FIXTURE, tmp_path / "x.xlsx", trocar)
    with pytest.raises(LayoutInesperado, match=r"ACV!B3.*Acre.*Alagoas"):
        rfb_centis_uf.ler(arq, ABAS_FIXTURE)


def test_aba_desconhecida_levanta() -> None:
    with pytest.raises(LayoutInesperado, match="abas"):
        rfb_centis_uf.ler(FIXTURE, ("ACV",))
    with pytest.raises(LayoutInesperado, match="XXV"):
        rfb_centis_uf.ler(FIXTURE, ("ACV", "XXV"))


def test_linha_a_menos_levanta(tmp_path: Path) -> None:
    def trocar(wb: openpyxl.Workbook) -> None:
        _aba(wb, "ACV").delete_rows(127)

    arq = copia_alterada(FIXTURE, tmp_path / "x.xlsx", trocar)
    with pytest.raises(LayoutInesperado, match=r"ACV.*120 linhas.*119"):
        rfb_centis_uf.ler(arq, ABAS_FIXTURE)


def test_linha_com_centil_nao_numerico_levanta(tmp_path: Path) -> None:
    def trocar(wb: openpyxl.Workbook) -> None:
        _aba(wb, "EXV")["B100"] = None

    arq = copia_alterada(FIXTURE, tmp_path / "x.xlsx", trocar)
    with pytest.raises(LayoutInesperado, match=r"EXV!B100"):
        rfb_centis_uf.ler(arq, ABAS_FIXTURE)


REAL = arquivo_real("rfb_centis_rb4_uf_ac2024.xlsx")


@pytest.mark.skipif(REAL is None, reason="arquivo real ausente (defina CALC_DATA_DIR e rode calc-data fetch)")
def test_arquivo_real_reproduz_o_pacote() -> None:
    assert REAL is not None
    saida = rfb_centis_uf.ler(REAL)
    esperado = linhas_do_pacote(lambda p: p["dataset_id"] == DATASET)
    assert len(saida) == len(esperado) == 28 * 120 * 3
    assert diferencas(saida, com_nota_maximo(esperado, 28 * 3)) == []
