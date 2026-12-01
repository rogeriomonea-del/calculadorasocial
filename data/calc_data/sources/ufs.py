"""Tabela auxiliar `ufs.parquet`: código IBGE (2 dígitos), sigla, nome e região das 27 UFs.

Fonte: API de localidades do IBGE (`/api/v1/localidades/estados`). Os nomes são os que a SIDRA
escreve em `recorte_geo` (ex. "Amapá") e as siglas as que a RFB usa nos centis por UF; o
`validar` confere as duas coisas contra as distribuições em staging.

A API devolve a divisão territorial vigente, sem ano: `ano_ref` é o ano do download
(`baixado_em` do manifest).
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

from calc_data.erros import LayoutInesperado
from calc_data.fetch import ler_manifest
from calc_data.fonte import Arquivo, Falha, Fonte
from calc_data.log import evento
from calc_data.schema import ler_distribuicoes

ID = "ufs"
TABELA = "ufs"
DATASET_ID = "IBGE_LOCALIDADES_UF"
ARQUIVO = Arquivo(
    "ibge_localidades_estados.json",
    "https://servicodados.ibge.gov.br/api/v1/localidades/estados",
    DATASET_ID,
)
N_UFS = 27
CHAVES_ESTADO = frozenset({"id", "sigla", "nome", "regiao"})
CHAVES_REGIAO = frozenset({"id", "sigla", "nome"})
COLUNAS: tuple[str, ...] = (
    "dataset_id",
    "ano_ref",
    "fonte",
    "url",
    "localizacao",
    "codigo",
    "sigla",
    "nome",
    "regiao",
)
DATASET_SIDRA = "IBGE_SIDRA_7438"
DATASET_RFB_UF = "RFB_CENTIS_AC2024_RB4_UF"


def _conferir_estado(i: int, e: Any) -> None:
    if not isinstance(e, dict) or set(e) != CHAVES_ESTADO:
        veio = sorted(e) if isinstance(e, dict) else type(e).__name__
        raise LayoutInesperado(f"estado [{i}]: chaves esperadas {sorted(CHAVES_ESTADO)}, vieram {veio}")
    regiao = e["regiao"]
    if not isinstance(regiao, dict) or set(regiao) != CHAVES_REGIAO:
        veio = sorted(regiao) if isinstance(regiao, dict) else type(regiao).__name__
        raise LayoutInesperado(
            f"estado [{i}]: chaves esperadas em regiao {sorted(CHAVES_REGIAO)}, vieram {veio}"
        )
    if not isinstance(e["id"], int) or not 10 <= e["id"] <= 99:
        raise LayoutInesperado(f"estado [{i}]: id deve ser inteiro de 2 dígitos, veio {e['id']!r}")
    for campo in ("sigla", "nome"):
        if not isinstance(e[campo], str) or not e[campo].strip():
            raise LayoutInesperado(f"estado [{i}]: {campo} deve ser texto não vazio, veio {e[campo]!r}")
    if len(e["sigla"]) != 2:
        raise LayoutInesperado(f"estado [{i}]: sigla deve ter 2 letras, veio {e['sigla']!r}")


def ler_estados(caminho: Path, ano_ref: int) -> pd.DataFrame:
    """Lê o JSON da API de localidades; layout diferente levanta `LayoutInesperado`."""
    dados = json.loads(caminho.read_text(encoding="utf-8"))
    if not isinstance(dados, list):
        raise LayoutInesperado(f"esperada uma lista JSON de estados, veio {type(dados).__name__}")
    if len(dados) != N_UFS:
        raise LayoutInesperado(f"esperadas {N_UFS} UFs na API de localidades, vieram {len(dados)}")
    for i, e in enumerate(dados):
        _conferir_estado(i, e)
    t = pd.DataFrame(
        {
            "dataset_id": DATASET_ID,
            "ano_ref": ano_ref,
            "fonte": DATASET_ID,
            "url": ARQUIVO.url,
            "localizacao": [f"{ARQUIVO.nome}[{i}]" for i in range(len(dados))],
            "codigo": [str(e["id"]) for e in dados],
            "sigla": [e["sigla"] for e in dados],
            "nome": [e["nome"] for e in dados],
            "regiao": [e["regiao"]["nome"] for e in dados],
        },
        columns=list(COLUNAS),
    )
    for c in ("codigo", "sigla", "nome"):
        if t[c].duplicated().any():
            raise LayoutInesperado(f"{c} repetido na API de localidades: {sorted(t[c][t[c].duplicated()])}")
    return t.sort_values("codigo", kind="stable").reset_index(drop=True)


def ano_do_download(raw_dir: Path, nome: str) -> int:
    """Ano de `baixado_em` do arquivo no manifest de raw/."""
    entrada = ler_manifest(raw_dir).get(nome)
    if not entrada or "baixado_em" not in entrada:
        raise LayoutInesperado(f"{nome} sem baixado_em no manifest de {raw_dir}")
    return int(str(entrada["baixado_em"])[:4])


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    t = ler_estados(raw_dir / ARQUIVO.nome, ano_do_download(raw_dir, ARQUIVO.nome))
    staging_dir.mkdir(parents=True, exist_ok=True)
    pq.write_table(pa.Table.from_pandas(t, preserve_index=False), staging_dir / f"{TABELA}.parquet")
    evento("tabela_gravada", fonte=ID, tabela=TABELA, linhas=len(t))
    return [TABELA]


def ler_tabela(diretorio: Path) -> pd.DataFrame | None:
    """`ufs.parquet` de staging ou de um release; None se não existir."""
    caminho = diretorio / f"{TABELA}.parquet"
    return pq.read_table(caminho).to_pandas() if caminho.exists() else None


def _presentes(
    t: pd.DataFrame, coluna: str, dist: pd.DataFrame, dataset: str, checagem: str, campo: str
) -> list[Falha]:
    """Cada valor de `t[coluna]` aparece em `recorte_geo` do `dataset` nas distribuições."""
    recortes = set(dist.loc[dist["dataset_id"] == dataset, "recorte_geo"].dropna())
    if not recortes:
        return [Falha(checagem, dataset, "dataset ausente das distribuições; checagem não pôde rodar")]
    falhas = []
    for valor in t[coluna]:
        if valor not in recortes:
            sobras = sorted(recortes - set(t[coluna]))
            falhas.append(
                Falha(
                    checagem,
                    valor,
                    f"{campo} '{valor}' (ufs) não aparece em {dataset}; recortes sem par lá: {sobras}",
                )
            )
    return falhas


def validar(diretorio: Path) -> list[Falha]:
    t = ler_tabela(diretorio)
    if t is None:
        caminho = diretorio / f"{TABELA}.parquet"
        return [Falha("tabela_ausente", TABELA, f"{caminho} não existe (rode fetch/extract de {ID})")]
    falhas = []
    distintas = t["sigla"].nunique()
    if len(t) != N_UFS or distintas != N_UFS:
        falhas.append(
            Falha("ufs_27", f"{TABELA}.parquet", f"esperadas {N_UFS} UFs distintas, há {distintas}")
        )
    dist = ler_distribuicoes(diretorio)
    falhas += _presentes(t, "nome", dist, DATASET_SIDRA, "ufs_nomes_sidra", "nome")
    falhas += _presentes(t, "sigla", dist, DATASET_RFB_UF, "ufs_siglas_rfb", "sigla")
    return falhas


FONTE = Fonte(id=ID, arquivos=(ARQUIVO,), extrair=extrair, validar=validar)
