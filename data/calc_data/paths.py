"""Caminhos: raiz do repositório e raiz de dados (env CALC_DATA_DIR, padrão = data/)."""

from __future__ import annotations

import os
from pathlib import Path


def raiz_repositorio() -> Path:
    return Path(__file__).resolve().parents[2]


def raiz_dados() -> Path:
    env = os.environ.get("CALC_DATA_DIR")
    return Path(env) if env else raiz_repositorio() / "data"


def raw_dir() -> Path:
    return raiz_dados() / "raw"


def staging_dir() -> Path:
    return raiz_dados() / "staging"


def release_dir() -> Path:
    return raiz_dados() / "release"
