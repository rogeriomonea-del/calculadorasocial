"""Release mínimo em disco (parquet) para testar o carregador sem o release real."""

from pathlib import Path
from typing import Any

import pyarrow as pa
import pyarrow.parquet as pq

_S = pa.string()
_I = pa.int64()
_F = pa.float64()
_B = pa.bool_()

ESQUEMAS: dict[str, dict[str, pa.DataType]] = {
    "distribuicoes": {
        "dataset_id": _S,
        "orgao": _S,
        "url": _S,
        "localizacao": _S,
        "ano_ref": _I,
        "pais": _S,
        "recorte_geo": _S,
        "variavel": _S,
        "estatistica": _S,
        "percentil_sup": _F,
        "faixa_idade": _S,
        "sexo": _S,
        "outro_recorte": _S,
        "valor": _F,
        "moeda": _S,
        "base_preco": _S,
        "periodicidade": _S,
        "notas": _S,
    },
    "mundo_cdf": {
        "ano": _I,
        "percentil": _F,
        "valor": _F,
        "moeda": _S,
        "base_preco": _S,
        "dataset_id": _S,
        "ano_ref": _I,
        "fonte": _S,
        "url": _S,
        "localizacao": _S,
        "projecao": _B,
    },
    "ipca_anual": {"ano": _I, "indice_medio": _F, "completo": _B},
    "ipca_indice": {"ano": _I, "mes": _I, "numero_indice": _F},
    "ppc": {"pais": _S, "ano": _I, "fator_ppc": _F},
    "cambio": {"ano": _I, "brl_por_usd": _F},
    "ufs": {"codigo": _S, "sigla": _S, "nome": _S},
    "pnadc_celulas": {
        "dataset_id": _S,
        "recorte_geo": _S,
        "faixa_idade": _S,
        "sexo": _S,
        "disponivel": _B,
        "motivo": _S,
    },
    "scf_celulas": {
        "dataset_id": _S,
        "faixa_idade": _S,
        "implicate": _I,
        "n_percentis_disponiveis": _I,
        "motivo": _S,
    },
    "benchmarks_irpf": {
        "dataset_id": _S,
        "ano_ref": _I,
        "fonte": _S,
        "url": _S,
        "localizacao": _S,
        "recorte_geo": _S,
        "faixa_idade": _S,
        "sexo": _S,
        "variavel": _S,
        "estatistica": _S,
        "valor": _F,
        "moeda": _S,
        "periodicidade": _S,
        "rotulo": _S,
        "notas": _S,
    },
}


def linha_limiar(**kw: Any) -> dict[str, Any]:
    """Linha de limite_superior do RB4 nacional; kw sobrescreve campos."""
    base: dict[str, Any] = {
        "dataset_id": "RFB_CENTIS_AC2024_RB4",
        "orgao": "Receita Federal",
        "url": "https://rfb.invalido/",
        "localizacao": "BRV!E1",
        "ano_ref": 2024,
        "pais": "BRA",
        "recorte_geo": "Brasil",
        "variavel": "RB4",
        "estatistica": "limite_superior",
        "percentil_sup": 50.0,
        "faixa_idade": "total",
        "sexo": "total",
        "outro_recorte": None,
        "valor": 100.0,
        "moeda": "BRL",
        "base_preco": "corrente_2024",
        "periodicidade": "anual",
        "notas": None,
    }
    base.update(kw)
    return base


def _rb4_basico() -> list[dict[str, Any]]:
    return [
        linha_limiar(percentil_sup=99.0, valor=900.0, outro_recorte="centil_rfb_99", localizacao="BRV!E3"),
        linha_limiar(percentil_sup=50.0, valor=100.0, outro_recorte="centil_rfb_50", localizacao="BRV!E2"),
        linha_limiar(percentil_sup=1.0, valor=0.0, outro_recorte="centil_rfb_1", localizacao="BRV!E1"),
    ]


def escrever(
    raiz: Path,
    distribuicoes: list[dict[str, Any]] | None = None,
    ativo: str | None = "v1",
    **outras: list[dict[str, Any]],
) -> Path:
    """Escreve raiz/v1/*.parquet e raiz/ACTIVE; devolve raiz."""
    pasta = raiz / "v1"
    pasta.mkdir(parents=True)
    tabelas: dict[str, list[dict[str, Any]]] = {
        "distribuicoes": _rb4_basico() if distribuicoes is None else distribuicoes,
        "mundo_cdf": [],
        "ipca_anual": [{"ano": 2024, "indice_medio": 10.0, "completo": True}],
        "ipca_indice": [{"ano": 2024, "mes": 12, "numero_indice": 11.0}],
        "ppc": [],
        "cambio": [],
        "ufs": [{"codigo": "35", "sigla": "SP", "nome": "São Paulo"}],
        "pnadc_celulas": [],
        "scf_celulas": [],
        "benchmarks_irpf": [],
    }
    tabelas.update(outras)
    for nome, linhas in tabelas.items():
        esquema = pa.schema(list(ESQUEMAS[nome].items()))
        pq.write_table(pa.Table.from_pylist(linhas, schema=esquema), pasta / f"{nome}.parquet")
    if ativo is not None:
        (raiz / "ACTIVE").write_text(ativo + "\n", encoding="utf-8")
    return raiz
