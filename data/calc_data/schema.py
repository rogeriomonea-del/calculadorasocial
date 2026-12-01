"""Schema da tabela de distribuições e leitura/escrita de staging."""

from __future__ import annotations

from pathlib import Path

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

from calc_data.erros import LayoutInesperado

COLUNAS_DISTRIBUICAO: tuple[str, ...] = (
    "dataset_id",
    "nivel_fonte",
    "orgao",
    "documento",
    "url",
    "localizacao",
    "ano_ref",
    "pais",
    "recorte_geo",
    "unidade_analise",
    "populacao_coberta",
    "variavel_ordenacao",
    "variavel",
    "estatistica",
    "percentil_inf",
    "percentil_sup",
    "faixa_idade",
    "sexo",
    "outro_recorte",
    "valor",
    "moeda",
    "base_preco",
    "periodicidade",
    "notas",
)
COLUNA_VERIFICACAO = "verificacao"
COLUNAS_STAGING: tuple[str, ...] = (*COLUNAS_DISTRIBUICAO, COLUNA_VERIFICACAO)
COLUNAS_FLOAT: tuple[str, ...] = ("valor", "percentil_inf", "percentil_sup")
COLUNAS_INT: tuple[str, ...] = ("ano_ref",)
MARCA_NULO = "NA"

SCHEMA_DISTRIBUICAO = pa.schema(
    [
        pa.field(
            c,
            pa.float64() if c in COLUNAS_FLOAT else pa.int64() if c in COLUNAS_INT else pa.string(),
            nullable=c not in COLUNAS_INT,
        )
        for c in COLUNAS_STAGING
    ]
)


def ler_csv_distribuicao(caminho: Path, *, com_verificacao: bool) -> pd.DataFrame:
    """Lê um CSV no formato do pacote, tudo como texto; valida o cabeçalho antes."""
    esperado = list(COLUNAS_STAGING if com_verificacao else COLUNAS_DISTRIBUICAO)
    cabecalho = list(pd.read_csv(caminho, nrows=0).columns)
    if cabecalho != esperado:
        raise LayoutInesperado(f"{caminho}: cabeçalho {cabecalho} difere do esperado {esperado}")
    return pd.read_csv(caminho, dtype=str, keep_default_na=False)


def normalizar_distribuicao(df: pd.DataFrame) -> pd.DataFrame:
    """Converte uma tabela em texto (como no CSV) para os tipos de staging; "NA" vira nulo.

    Nas colunas numéricas, só "NA" (ou nulo) é nulo: string vazia levanta `LayoutInesperado`,
    assim como `ano_ref` nulo ou não inteiro.
    """
    faltando = [c for c in COLUNAS_STAGING if c not in df.columns]
    if faltando:
        raise LayoutInesperado(f"colunas ausentes na tabela de distribuições: {faltando}")
    out = df.loc[:, list(COLUNAS_STAGING)].copy()
    for c in COLUNAS_STAGING:
        texto = out[c].astype(object)
        vazios = texto.map(lambda v: isinstance(v, str) and v.strip() == "")
        if c in COLUNAS_FLOAT or c in COLUNAS_INT:
            if vazios.any():
                raise LayoutInesperado(
                    f"coluna {c} tem {int(vazios.sum())} string(s) vazia(s); use '{MARCA_NULO}' para nulo"
                )
            nulos = texto.isna() | (texto == MARCA_NULO)
        else:
            nulos = texto.isna() | (texto == MARCA_NULO) | vazios
        if c in COLUNAS_FLOAT:
            out[c] = pd.to_numeric(texto.where(~nulos, None), errors="raise").astype("float64")
        elif c in COLUNAS_INT:
            if nulos.any():
                raise LayoutInesperado(f"coluna {c} tem {int(nulos.sum())} valores nulos")
            numeros = pd.to_numeric(texto, errors="raise")
            fracionarios = texto[numeros % 1 != 0]
            if len(fracionarios):
                raise LayoutInesperado(
                    f"coluna {c} tem {len(fracionarios)} valor(es) não inteiro(s): "
                    f"{sorted(set(map(str, fracionarios)))[:3]}"
                )
            out[c] = numeros.astype("int64")
        else:
            out[c] = texto.where(~nulos, None).astype(object)
    return out.reset_index(drop=True)


def gravar_distribuicao(df: pd.DataFrame, staging_dir: Path, nome: str) -> str:
    """Grava `distribuicoes/<nome>.parquet` em staging e devolve o nome da tabela."""
    destino = staging_dir / "distribuicoes" / f"{nome}.parquet"
    destino.parent.mkdir(parents=True, exist_ok=True)
    tab = pa.Table.from_pandas(
        df.loc[:, list(COLUNAS_STAGING)], schema=SCHEMA_DISTRIBUICAO, preserve_index=False
    )
    pq.write_table(tab, destino)
    return f"distribuicoes/{nome}"


def ler_distribuicoes(diretorio: Path) -> pd.DataFrame:
    """Lê `distribuicoes.parquet` (release) ou concatena `distribuicoes/*.parquet` (staging)."""
    unica = diretorio / "distribuicoes.parquet"
    partes = [unica] if unica.exists() else sorted((diretorio / "distribuicoes").glob("*.parquet"))
    if not partes:
        raise FileNotFoundError(f"nenhuma tabela de distribuições em {diretorio}")
    tabelas: list[pd.DataFrame] = [pq.read_table(p, schema=SCHEMA_DISTRIBUICAO).to_pandas() for p in partes]
    return pd.concat(tabelas, ignore_index=True)
