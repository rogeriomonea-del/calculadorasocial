"""ANBIMA Private Out/26 → liquidez_private.parquet, contra o bruto."""

from __future__ import annotations

from pathlib import Path

import openpyxl
import pandas as pd
import pytest

from calc_data import registry
from calc_data.erros import LayoutInesperado
from calc_data.fetch import ler_manifest, sha256_arquivo
from calc_data.paths import raw_dir
from calc_data.sources import anbima_private as ap

BRUTO = raw_dir() / ap.ARQUIVO.nome
pytestmark = pytest.mark.skipif(not BRUTO.exists(), reason=f"bruto ausente: {BRUTO}")


@pytest.fixture(scope="module")
def staging(tmp_path_factory: pytest.TempPathFactory) -> Path:
    d = tmp_path_factory.mktemp("private")
    ap.extrair_de(BRUTO, d)
    return d


@pytest.fixture(scope="module")
def tabela(staging: Path) -> pd.DataFrame:
    return pd.read_parquet(staging / f"{ap.TABELA}.parquet").set_index("indicador")


def test_registry_e_manifest() -> None:
    assert registry.descobrir()["anbima_private"] is ap.FONTE
    m = ler_manifest(raw_dir())
    assert m[ap.ARQUIVO.nome]["sha256"] == sha256_arquivo(BRUTO)
    assert m[ap.ARQ_MANUAL.nome]["url"] == ap.ARQ_MANUAL.url


def test_valores_conferem_com_o_bruto(tabela: pd.DataFrame) -> None:
    wb = openpyxl.load_workbook(BRUTO, data_only=True)
    assert tabela.loc["cpfs_distintos", "valor"] == wb[ap.ABA_CONTAS]["D86"].value == 212_368
    assert tabela.loc["contas_total", "valor"] == wb[ap.ABA_CONTAS]["D8"].value == 867_314
    assert tabela.loc["volume_total", "valor"] == pytest.approx(wb[ap.ABA_VOL]["D8"].value * 1e6)
    assert round(tabela.loc["volume_total", "valor"] / 1e9) == 2850  # R$ 2,85 tri
    assert wb[ap.ABA_VOL]["N5"].value == "Out/26"
    assert set(tabela["mes_ref"]) == {"2026-10"}


def test_cpfs_marcados_e_definicao_com_pagina(tabela: pd.DataFrame) -> None:
    assert tabela["conta_e_cpf"].to_dict() == {
        "volume_total": False,
        "contas_total": False,
        "cpfs_distintos": True,
        "definicao_do_segmento": False,
    }
    d = tabela.loc["definicao_do_segmento"]
    assert d["pagina"] == 3
    assert "no mínimo 5 milhões de reais, individual ou coletivamente" in d["trecho"]
    assert pd.isna(d["valor"])


def test_rastreabilidade(staging: Path) -> None:
    t = pd.read_parquet(staging / f"{ap.TABELA}.parquet")
    for c in ("dataset_id", "ano_ref", "fonte", "url", "localizacao"):
        assert t[c].notna().all()


def test_validar(staging: Path, tabela: pd.DataFrame) -> None:
    assert ap.validar(staging) == []
    t = tabela.reset_index()
    t.loc[t["indicador"] == "cpfs_distintos", "valor"] = 1.0
    assert "private_cpfs" in {f.checagem for f in ap.validar_tabela(t)}
    assert [f.checagem for f in ap.validar(staging / "nada")] == ["tabela_ausente"]


def test_layout_inesperado(tmp_path: Path) -> None:
    wb = openpyxl.load_workbook(BRUTO)
    wb[ap.ABA_CONTAS]["N5"] = "Nov/26"
    p = tmp_path / "x.xlsx"
    wb.save(p)
    with pytest.raises(LayoutInesperado, match="N5"):
        ap.private(p)
