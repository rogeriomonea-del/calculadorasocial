"""ANBIMA Raio X 8ª edição → raio_x_investidor.parquet; trechos conferidos contra o texto do PDF."""

from __future__ import annotations

import re
import shutil
import subprocess
from pathlib import Path

import pandas as pd
import pytest

from calc_data import registry
from calc_data.paths import raw_dir
from calc_data.sources import anbima_raio_x as rx

BRUTO = raw_dir() / rx.ARQUIVO.nome


@pytest.fixture(scope="module")
def tabela(tmp_path_factory: pytest.TempPathFactory) -> pd.DataFrame:
    d = tmp_path_factory.mktemp("raiox")
    rx.extrair(raw_dir(), d)
    return pd.read_parquet(d / f"{rx.TABELA}.parquet").set_index("indicador")


def test_registry() -> None:
    assert registry.descobrir()["anbima_raio_x"] is rx.FONTE


def test_numeros_chave(tabela: pd.DataFrame) -> None:
    assert tabela.loc["investe_pct", "valor"] == 37
    assert tabela.loc["investe_pessoas", "valor"] == 59_000_000
    assert tabela.loc["investe_pessoas", "aproximado"]
    assert tabela.loc["so_poupanca_pct", "valor"] == 20
    assert set(tabela["ano_ref"]) == {2024}
    assert tabela["pagina"].notna().all()
    assert tabela["trecho"].str.len().min() > 20
    assert "sem_nenhum_investimento" not in tabela.index  # a edição não publica esse número único


def test_validar(tabela: pd.DataFrame, tmp_path: Path) -> None:
    t = tabela.reset_index()
    assert rx.validar_tabela(t) == []
    t.loc[t["indicador"] == "investe_pct", "valor"] = 80.0
    assert "raio_x_coerencia" in {f.checagem for f in rx.validar_tabela(t)}
    assert [f.checagem for f in rx.validar(tmp_path)] == ["tabela_ausente"]


@pytest.mark.skipif(
    shutil.which("pdftotext") is None or not BRUTO.exists(), reason="pdftotext ou PDF ausente"
)
def test_trechos_estao_na_pagina_indicada(tabela: pd.DataFrame) -> None:
    for ind, r in tabela.iterrows():
        texto = subprocess.run(
            ["pdftotext", "-f", str(r["pagina"]), "-l", str(r["pagina"]), str(BRUTO), "-"],
            capture_output=True, text=True, check=True,
        ).stdout  # fmt: skip
        norm = re.sub(r"\s+", " ", texto.replace("-\n", ""))
        assert r["trecho"] in norm, f"{ind}: trecho não encontrado na p. {r['pagina']}"
