"""ANBIMA Varejo Out/26 → liquidez_varejo.parquet, contra o bruto."""

from __future__ import annotations

from pathlib import Path

import openpyxl
import pandas as pd
import pytest

from calc_data import registry
from calc_data.erros import LayoutInesperado
from calc_data.fetch import ler_manifest, sha256_arquivo
from calc_data.paths import raw_dir
from calc_data.sources import anbima_varejo as av

BRUTO = raw_dir() / av.ARQUIVO.nome
pytestmark = pytest.mark.skipif(not BRUTO.exists(), reason=f"bruto ausente: {BRUTO}")


@pytest.fixture(scope="module")
def staging(tmp_path_factory: pytest.TempPathFactory) -> Path:
    d = tmp_path_factory.mktemp("varejo")
    av.extrair_de(BRUTO, d)
    return d


@pytest.fixture(scope="module")
def tabela(staging: Path) -> pd.DataFrame:
    return pd.read_parquet(staging / f"{av.TABELA}.parquet")


def test_registry_e_manifest() -> None:
    assert registry.descobrir()["anbima_varejo"] is av.FONTE
    assert ler_manifest(raw_dir())[av.ARQUIVO.nome]["sha256"] == sha256_arquivo(BRUTO)


def test_valores_conferem_com_o_bruto(tabela: pd.DataFrame) -> None:
    wb = openpyxl.load_workbook(BRUTO, data_only=True)
    vol, con = wb[av.ABA_VOL], wb[av.ABA_CONTAS]
    d = tabela[tabela["nivel"] != "metadado"]
    esperado = {
        ("total", "total"): (6_576_414.1434551105e6, 209_196_085),
        ("varejo_tradicional", "total"): (3_024_953.1035821e6, 179_160_019),
        ("varejo_alta_renda", "total"): (3_551_461.0398730114e6, 30_036_066),
        ("total", "cdb_rdb"): (1_354_362.5358981602e6, 86_500_528),
        ("total", "titulos_publicos"): (292_274.14782705996e6, 6_173_032),
        ("total", "poupanca"): (946_526.7992423999e6, 78_715_667),
        ("total", "previdencia"): (1_407_478.3984653202e6, 8_672_708),
    }
    for (seg, prod), (v, c) in esperado.items():
        r = d[(d["segmento"] == seg) & (d["produto"] == prod)].iloc[0]
        assert r["volume_brl"] == pytest.approx(v)
        assert r["contas"] == c
    for _, r in d.iterrows():  # todas as linhas batem com as células citadas
        cv, cc = (x.split("!")[1] for x in r["localizacao"].split("; "))
        assert r["volume_brl"] == pytest.approx(vol[cv].value * 1e6)
        assert r["contas"] == con[cc].value
    assert vol["N5"].value == "Out/26"
    assert set(tabela["mes_ref"]) == {"2026-10"}


def test_contas_nao_sao_cpfs_e_dupla_contagem(tabela: pd.DataFrame) -> None:
    d = tabela[tabela["nivel"] != "metadado"]
    assert not d["contas_sao_cpfs"].any()
    assert d["dupla_contagem"].all()
    assert d["notas"].str.contains("nota 9").all()
    assert d["notas"].str.contains("nota 6").all()


def test_grupos_fecham_com_o_total_e_subitens_nao_entram(tabela: pd.DataFrame) -> None:
    g = tabela[tabela["nivel"] == "grupo_de_produto"]
    total = tabela[(tabela["segmento"] == "total") & (tabela["nivel"] == "segmento")].iloc[0]
    assert abs(g["volume_brl"].sum() - total["volume_brl"]) < 1e6
    assert set(tabela[tabela["nivel"] == "subitem_da_tvm"]["produto"]) == {
        "acoes", "titulos_publicos", "cdb_rdb", "lca", "lci",
    }  # fmt: skip


def test_criterio_de_alta_renda_com_pagina(tabela: pd.DataFrame) -> None:
    m = tabela[tabela["nivel"] == "metadado"].iloc[0]
    assert m["pagina"] == 3
    assert "estabelecidos pelas próprias instituições" in m["trecho"]
    assert pd.isna(m["volume_brl"])


def test_validar(staging: Path, tabela: pd.DataFrame) -> None:
    assert av.validar(staging) == []
    t = tabela.copy()
    t.loc[t["nivel"] != "metadado", "contas_sao_cpfs"] = True
    assert "varejo_marcas_contas" in {f.checagem for f in av.validar_tabela(t)}
    t = tabela.copy()
    t.loc[(t["segmento"] == "varejo_alta_renda") & (t["nivel"] == "segmento"), "volume_brl"] = 1.0
    assert "varejo_segmentos_volume" in {f.checagem for f in av.validar_tabela(t)}


def test_layout_inesperado(tmp_path: Path) -> None:
    wb = openpyxl.load_workbook(BRUTO)
    wb[av.ABA_CONTAS]["C43"] = "outra coisa"
    p = tmp_path / "x.xlsx"
    wb.save(p)
    with pytest.raises(LayoutInesperado, match="C43"):
        av.varejo(p)
