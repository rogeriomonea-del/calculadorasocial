"""Tab20 (bens por grupo e tipo) → bens_por_tipo.parquet, contra o bruto."""

from __future__ import annotations

from pathlib import Path

import openpyxl
import pandas as pd
import pytest

from calc_data import registry
from calc_data.erros import LayoutInesperado
from calc_data.paths import raw_dir
from calc_data.sources import rfb_gn_bens_tipo as bt
from calc_data.sources import rfb_grandes_numeros as gn

BRUTO = raw_dir() / gn.ARQUIVO.nome
pytestmark = pytest.mark.skipif(not BRUTO.exists(), reason=f"bruto ausente: {BRUTO}")


@pytest.fixture(scope="module")
def staging(tmp_path_factory: pytest.TempPathFactory) -> Path:
    d = tmp_path_factory.mktemp("benstipo")
    bt.extrair_de(BRUTO, d)
    return d


@pytest.fixture(scope="module")
def tabela(staging: Path) -> pd.DataFrame:
    return pd.read_parquet(staging / f"{bt.TABELA}.parquet")


def test_registry() -> None:
    assert registry.descobrir()["rfb_gn_bens_tipo"] is bt.FONTE


def test_grupos_e_linhas(tabela: pd.DataFrame) -> None:
    assert len(tabela) == 22
    assert tabela.groupby("grupo_codigo").size().to_dict() == {"03": 1, "04": 6, "06": 4, "07": 11}
    assert list(tabela[tabela["grupo_codigo"] == "03"]["tipo_codigo"]) == ["01"]  # só ações


def test_valores_batem_com_a_planilha(tabela: pd.DataFrame) -> None:
    ws = openpyxl.load_workbook(BRUTO, data_only=True)[bt.ABA]
    for _, r in tabela.iterrows():
        linha = int(r["localizacao"].split("!A")[1].split(":")[0])
        assert ws[f"A{linha}"].value == r["grupo"]
        assert ws[f"B{linha}"].value == r["tipo"]
        assert ws[f"C{linha}"].value == r["valor_brasil_brl"]
        assert ws[f"D{linha}"].value == r["valor_exterior_brl"]
    por = tabela.set_index(["grupo_codigo", "tipo_codigo"])
    assert round(por.loc[("04", "01"), "valor_brasil_brl"]) == 502_124_402_977  # poupança
    assert round(por.loc[("04", "02"), "valor_brasil_brl"]) == 1_302_135_203_588
    assert round(por.loc[("06", "01"), "valor_brasil_brl"]) == 252_244_747_470  # conta corrente
    assert round(por.loc[("03", "01"), "valor_brasil_brl"]) == 743_897_151_127  # ações
    assert round(tabela[tabela["grupo_codigo"] == "07"]["valor_brasil_brl"].sum()) == 1_474_649_396_591


def test_rastreabilidade_e_validar(staging: Path, tabela: pd.DataFrame) -> None:
    for c in ("dataset_id", "ano_ref", "fonte", "url", "localizacao"):
        assert tabela[c].notna().all()
    assert bt.validar(staging) == []
    t = tabela.copy()
    t.loc[0, "valor_total_brl"] += 100
    assert "bens_tipo_total" in {f.checagem for f in bt.validar_tabela(t)}
    assert [f.checagem for f in bt.validar(staging / "nada")] == ["tabela_ausente"]


def test_layout_inesperado(tmp_path: Path) -> None:
    wb = openpyxl.load_workbook(BRUTO)
    wb[bt.ABA]["C2"] = "Outro"
    p = tmp_path / "x.xlsx"
    wb.save(p)
    with pytest.raises(LayoutInesperado, match="Outro"):
        bt.tipos(p)
