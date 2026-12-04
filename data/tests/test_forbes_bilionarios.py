"""Lista Forbes 2026 → bilionarios.parquet, contra o bruto."""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd
import pytest

from calc_data import registry
from calc_data.erros import LayoutInesperado
from calc_data.fetch import ler_manifest, sha256_arquivo
from calc_data.paths import raw_dir
from calc_data.sources import forbes_bilionarios as fb

BRUTO = raw_dir() / fb.ARQUIVO.nome
pytestmark = pytest.mark.skipif(not BRUTO.exists(), reason=f"bruto ausente: {BRUTO}")


@pytest.fixture(scope="module")
def staging(tmp_path_factory: pytest.TempPathFactory) -> Path:
    d = tmp_path_factory.mktemp("forbes")
    fb.extrair_de(BRUTO, d)
    return d


@pytest.fixture(scope="module")
def tabela(staging: Path) -> pd.DataFrame:
    return pd.read_parquet(staging / f"{fb.TABELA}.parquet")


def test_registry_descobre_a_fonte() -> None:
    assert registry.descobrir()["forbes_bilionarios"] is fb.FONTE


def test_manifest_registra_o_bruto() -> None:
    e = ler_manifest(raw_dir())[fb.ARQUIVO.nome]
    assert e["sha256"] == sha256_arquivo(BRUTO)
    assert e["url"] == fb.URL
    assert e["baixado_em"].startswith("2026-12-03")


def test_totais_conferem_com_a_baixa(tabela: pd.DataFrame) -> None:
    assert len(tabela) == 3428
    assert round(tabela["patrimonio_usd"].sum() / 1e9, 1) == 20050.3
    br = tabela[tabela["pais"] == "Brazil"]
    assert len(br) == 70
    assert round(br["patrimonio_usd"].sum() / 1e9, 1) == 264.8


def test_valores_batem_com_o_bruto_em_usd_nao_milhoes(tabela: pd.DataFrame) -> None:
    lista = json.loads(BRUTO.read_text(encoding="utf-8"))["lista"]
    assert tabela["patrimonio_usd"].tolist() == [p["finalWorth"] * 1_000_000 for p in lista]
    assert tabela["nome"].tolist() == [p["personName"] for p in lista]
    assert tabela["origem_da_fortuna"].tolist() == [p["source"] for p in lista]
    assert tabela.iloc[0]["patrimonio_usd"] > 1e11


def test_rastreabilidade_e_data_de_corte(tabela: pd.DataFrame) -> None:
    for c in ("dataset_id", "ano_ref", "fonte", "url", "localizacao"):
        assert tabela[c].notna().all()
    assert set(tabela["data_corte"]) == {"2026-03-10"}
    assert set(tabela["moeda"]) == {"USD"}
    assert tabela["uri"].is_unique


def test_validar_aceita_o_real(staging: Path) -> None:
    assert fb.validar(staging) == []


def test_validar_aponta_problemas(tabela: pd.DataFrame) -> None:
    t = tabela.copy()
    t.loc[5, "uri"] = t.loc[4, "uri"]
    assert "bilionarios_uri_unica" in {f.checagem for f in fb.validar_tabela(t)}
    t = tabela.iloc[::-1].reset_index(drop=True)
    assert "bilionarios_rank_ordenado" in {f.checagem for f in fb.validar_tabela(t)}
    cortada = tabela.iloc[:-1]
    achadas = {f.checagem for f in fb.validar_tabela(cortada)}
    assert {"bilionarios_total_pessoas", "bilionarios_soma"} <= achadas
    t = tabela.copy()
    t.loc[t["pais"] == "Brazil", "pais"] = "Chile"
    assert "bilionarios_brasil" in {f.checagem for f in fb.validar_tabela(t)}


def test_validar_sem_tabela(tmp_path: Path) -> None:
    assert [f.checagem for f in fb.validar(tmp_path)] == ["tabela_ausente"]


def test_bruto_malformado(tmp_path: Path) -> None:
    p = tmp_path / "x.json"
    p.write_text("[]", encoding="utf-8")
    with pytest.raises(LayoutInesperado):
        fb.ler_bruto(p)
    p.write_text(json.dumps({"origem": "o", "acesso": "a", "lista": [{"uri": "x"}]}), encoding="utf-8")
    with pytest.raises(LayoutInesperado, match="item 0"):
        fb.ler_bruto(p)
