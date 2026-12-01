from pathlib import Path

import pytest

from calc_data import paths


def test_raiz_do_repositorio_contem_os_csvs() -> None:
    assert (paths.raiz_repositorio() / "distribuicoes.csv").exists()


def test_raiz_de_dados_padrao_e_data(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("CALC_DATA_DIR", raising=False)
    assert paths.raiz_dados() == paths.raiz_repositorio() / "data"


def test_raiz_de_dados_por_env(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setenv("CALC_DATA_DIR", str(tmp_path))
    assert paths.staging_dir() == tmp_path / "staging"
    assert paths.raw_dir() == tmp_path / "raw"
