"""Fixtures compartilhadas: linhas sintéticas mínimas da tabela de distribuições."""

from __future__ import annotations

from typing import Any

import pandas as pd

from calc_data.schema import COLUNAS_STAGING, normalizar_distribuicao

BASE: dict[str, str] = {
    "dataset_id": "DS_TESTE",
    "nivel_fonte": "1",
    "orgao": "Orgao de Teste",
    "documento": "Documento de teste",
    "url": "https://exemplo.invalid/arquivo.xlsx",
    "localizacao": "A!B1",
    "ano_ref": "2024",
    "pais": "BRA",
    "recorte_geo": "Brasil",
    "unidade_analise": "pessoa",
    "populacao_coberta": "Populacao de teste",
    "variavel_ordenacao": "renda",
    "variavel": "renda",
    "estatistica": "limite_superior",
    "percentil_inf": "0",
    "percentil_sup": "50",
    "faixa_idade": "total",
    "sexo": "total",
    "outro_recorte": "NA",
    "valor": "100",
    "moeda": "BRL",
    "base_preco": "corrente_2024",
    "periodicidade": "anual",
    "notas": "NA",
    "verificacao": "verificado: teste",
}


def linha(**campos: Any) -> dict[str, str]:
    """Uma linha com valores padrão válidos; `campos` sobrescreve (valores viram texto)."""
    r = dict(BASE)
    r.update({k: str(v) for k, v in campos.items()})
    return r


def tabela(*linhas: dict[str, str]) -> pd.DataFrame:
    """Tabela normalizada (tipos de staging) a partir de linhas em texto, como no CSV."""
    df = pd.DataFrame(list(linhas), columns=list(COLUNAS_STAGING), dtype=object)
    return normalizar_distribuicao(df)
