"""Financeiros por centil de renda RB4 (aba BRV) → financeiros_centil.parquet, contra o bruto."""

from __future__ import annotations

from pathlib import Path

import openpyxl
import pandas as pd
import pytest

from calc_data import registry
from calc_data.erros import LayoutInesperado
from calc_data.fetch import ler_manifest, sha256_arquivo
from calc_data.paths import raw_dir
from calc_data.sources import rfb_centis_br as cb
from calc_data.sources import rfb_financeiros_centil as rf

BRUTO = raw_dir() / cb.ARQUIVO.nome
pytestmark = pytest.mark.skipif(not BRUTO.exists(), reason=f"bruto ausente: {BRUTO}")


@pytest.fixture(scope="module")
def staging(tmp_path_factory: pytest.TempPathFactory) -> Path:
    d = tmp_path_factory.mktemp("fincentil")
    rf.extrair_de(BRUTO, d)
    return d


@pytest.fixture(scope="module")
def tabela(staging: Path) -> pd.DataFrame:
    return pd.read_parquet(staging / f"{rf.TABELA}.parquet")


def test_registry_e_manifest() -> None:
    assert registry.descobrir()["rfb_financeiros_centil"] is rf.FONTE
    assert ler_manifest(raw_dir())[cb.ARQUIVO.nome]["sha256"] == sha256_arquivo(BRUTO)


def test_120_linhas_e_totais_dos_100_centis(tabela: pd.DataFrame) -> None:
    assert len(tabela) == 120
    puros = tabela[tabela["soma_nos_100_centis"]]
    assert list(puros["codigo_centil"]) == list(range(1, 101))
    assert puros["n_contribuintes"].sum() == 41_676_499  # total da aba, igual à Tab11 Brasil
    assert round(puros["financeiros_total_brl"].sum() / 1e12, 2) == 10.37
    assert round(puros["financeiros_brasil_brl"].sum() / 1e12, 3) == 9.286
    assert round(puros["bens_direitos_total_brl"].sum() / 1e12, 3) == 19.424


def test_regra_de_nao_somar_as_subdivisoes(tabela: pd.DataFrame) -> None:
    todas = tabela["n_contribuintes"].sum()
    assert todas == 42_134_939 != 41_676_499  # somar as 120 linhas duplica o topo
    sub = tabela[~tabela["soma_nos_100_centis"]]
    assert set(sub["nivel"]) == {rf.NIVEL_DECIMO, rf.NIVEL_CENTESIMO}
    assert sub["codigo_centil"].min() == 101
    c100 = tabela[tabela["codigo_centil"] == 100].iloc[0]
    d = tabela[tabela["nivel"] == rf.NIVEL_DECIMO]
    assert d["financeiros_total_brl"].sum() == pytest.approx(c100["financeiros_total_brl"], abs=10)
    assert d["n_contribuintes"].sum() == c100["n_contribuintes"]


def test_valores_batem_com_as_celulas(tabela: pd.DataFrame) -> None:
    ws = openpyxl.load_workbook(BRUTO, data_only=True)[rf.ABA]
    assert ws["AV6"].value == "Financeiros"
    assert ws["BA6"].value == "Financeiros - Brasil"
    assert ws["BF6"].value == "Financeiros - Exterior"
    for codigo, linha in ((1, 8), (50, 57), (90, 97), (100, 107), (110, 117), (120, 127)):
        r = tabela[tabela["codigo_centil"] == codigo].iloc[0]
        assert ws[f"B{linha}"].value == codigo
        assert r["n_contribuintes"] == ws[f"C{linha}"].value
        assert r["limite_sup_rb4_brl"] == ws[f"E{linha}"].value
        assert r["financeiros_total_brl"] == ws[f"AV{linha}"].value
        assert r["financeiros_brasil_brl"] == ws[f"BA{linha}"].value
        assert r["financeiros_exterior_brl"] == ws[f"BF{linha}"].value
        assert r["bens_direitos_total_brl"] == ws[f"AS{linha}"].value
        assert r["media_financeiros_por_contribuinte_brl"] == pytest.approx(
            ws[f"AV{linha}"].value / ws[f"C{linha}"].value
        )


def test_medias_chave(tabela: pd.DataFrame) -> None:
    m = tabela.set_index("codigo_centil")["media_financeiros_por_contribuinte_brl"]
    assert [round(m[c]) for c in (50, 90, 100, 110, 120)] == [
        114_025,
        311_329,
        11_991_030,
        72_338_886,
        349_084_200,
    ]


def test_rastreabilidade_e_rotulos(tabela: pd.DataFrame) -> None:
    for c in ("dataset_id", "ano_ref", "fonte", "url", "localizacao"):
        assert tabela[c].notna().all()
    assert "'Bens e Direitos' / 'Financeiros'" in tabela.iloc[0]["rotulos_das_colunas"]
    assert "não é definido" in tabela.iloc[0]["notas"]


def test_validar(staging: Path, tabela: pd.DataFrame) -> None:
    assert rf.validar(staging) == []
    t = tabela.copy()
    t["soma_nos_100_centis"] = True  # somando as 120 linhas
    assert "financeiros_total_contribuintes" in {f.checagem for f in rf.validar_tabela(t)}
    t = tabela.copy()
    t.loc[t["codigo_centil"] == 105, "financeiros_total_brl"] += 1e9
    assert "financeiros_subdivisao" in {f.checagem for f in rf.validar_tabela(t)}
    t = tabela.copy()
    t.loc[t["codigo_centil"] == 3, "financeiros_exterior_brl"] += 1e6
    assert "financeiros_brasil_mais_exterior" in {f.checagem for f in rf.validar_tabela(t)}
    assert [f.checagem for f in rf.validar(staging / "nada")] == ["tabela_ausente"]


def test_layout_inesperado(tmp_path: Path) -> None:
    wb = openpyxl.load_workbook(BRUTO)
    wb[rf.ABA]["AV6"] = "Outra coisa"
    p = tmp_path / "x.xlsx"
    wb.save(p)
    with pytest.raises(LayoutInesperado, match="AV6"):
        rf.centis(p)
