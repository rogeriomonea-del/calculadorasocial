"""Contrato de uma fonte: cada módulo de `calc_data/sources/` expõe `FONTE: Fonte`."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Arquivo:
    nome: str  # nome em data/raw/, ex. "rfb_centis_br_ac2024.xlsx"
    url: str
    fonte_id: str  # id em fontes.csv, ex. "RFB_CENTIS_BR_AC2024"
    grande: bool = False  # True = baixar em streaming para disco


@dataclass(frozen=True)
class Falha:
    checagem: str  # ex. "limiares_nao_decrescentes"
    chave: str  # série ou tabela afetada
    detalhe: str


@dataclass(frozen=True)
class Fonte:
    id: str  # = nome do módulo
    arquivos: tuple[Arquivo, ...]
    extrair: Callable[[Path, Path], list[str]]  # (raw_dir, staging_dir) -> nomes das tabelas gravadas
    validar: Callable[[Path], list[Falha]] | None = None  # (dir com as tabelas) -> falhas da fonte
    datasets: tuple[str, ...] = ()  # dataset_ids de distribuicoes que a fonte produz
