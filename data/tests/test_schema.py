from pathlib import Path

import pandas as pd
import pytest

from calc_data.erros import LayoutInesperado
from calc_data.schema import (
    COLUNAS_DISTRIBUICAO,
    gravar_distribuicao,
    ler_csv_distribuicao,
    ler_distribuicoes,
)

from .conftest import linha, tabela


def test_24_colunas_do_pacote() -> None:
    assert len(COLUNAS_DISTRIBUICAO) == 24
    assert COLUNAS_DISTRIBUICAO[0] == "dataset_id"
    assert COLUNAS_DISTRIBUICAO[-1] == "notas"


def test_normalizacao_converte_tipos_e_na() -> None:
    t = tabela(
        linha(valor=".28", percentil_inf="NA", percentil_sup="99.91", notas="NA", ano_ref="2013"),
    )
    assert t["valor"].dtype == "float64"
    assert t["percentil_inf"].dtype == "float64"
    assert t["ano_ref"].dtype == "int64"
    assert t.loc[0, "valor"] == pytest.approx(0.28)
    assert t.loc[0, "percentil_sup"] == 99.91
    assert pd.isna(t.loc[0, "percentil_inf"])
    assert pd.isna(t.loc[0, "notas"])


def test_csv_com_cabecalho_inesperado_levanta(tmp_path: Path) -> None:
    caminho = tmp_path / "x.csv"
    caminho.write_text("dataset_id,valor\nA,1\n", encoding="utf-8")
    with pytest.raises(LayoutInesperado):
        ler_csv_distribuicao(caminho, com_verificacao=False)


def test_csv_le_como_texto(tmp_path: Path) -> None:
    caminho = tmp_path / "x.csv"
    cab = ",".join(COLUNAS_DISTRIBUICAO)
    valores = ",".join(linha(valor=".28")[c] for c in COLUNAS_DISTRIBUICAO)
    caminho.write_text(f"{cab}\n{valores}\n", encoding="utf-8")
    df = ler_csv_distribuicao(caminho, com_verificacao=False)
    assert df.loc[0, "valor"] == ".28"
    assert df.loc[0, "notas"] == "NA"


def test_grava_e_le_staging(tmp_path: Path) -> None:
    t = tabela(linha(valor="1"), linha(percentil_sup="90", valor="2"))
    nome = gravar_distribuicao(t, tmp_path, "teste")
    assert nome == "distribuicoes/teste"
    assert (tmp_path / "distribuicoes" / "teste.parquet").exists()
    lida = ler_distribuicoes(tmp_path)
    assert len(lida) == 2
    assert lida["valor"].dtype == "float64"
    assert lida["ano_ref"].dtype == "int64"


def test_le_release_com_tabela_concatenada(tmp_path: Path) -> None:
    t = tabela(linha())
    gravar_distribuicao(t, tmp_path, "x")
    (tmp_path / "distribuicoes" / "x.parquet").rename(tmp_path / "distribuicoes.parquet")
    assert len(ler_distribuicoes(tmp_path)) == 1


def test_diretorio_sem_distribuicoes_levanta(tmp_path: Path) -> None:
    with pytest.raises(FileNotFoundError):
        ler_distribuicoes(tmp_path)


@pytest.mark.parametrize("ano", ["2024.7", "2024.5", "-0.1"])
def test_ano_ref_nao_inteiro_levanta(ano: str) -> None:
    with pytest.raises(LayoutInesperado, match="ano_ref"):
        tabela(linha(ano_ref=ano))


def test_ano_ref_inteiro_escrito_com_ponto_zero_e_aceito() -> None:
    assert tabela(linha(ano_ref="2024.0"))["ano_ref"].tolist() == [2024]


@pytest.mark.parametrize("coluna", ["valor", "percentil_inf", "percentil_sup"])
@pytest.mark.parametrize("vazio", ["", "  "])
def test_string_vazia_em_coluna_numerica_levanta(coluna: str, vazio: str) -> None:
    with pytest.raises(LayoutInesperado, match=coluna):
        tabela(linha(**{coluna: vazio}))


def test_na_em_coluna_numerica_continua_nulo() -> None:
    t = tabela(linha(valor="NA", percentil_inf="NA"))
    assert pd.isna(t.loc[0, "valor"])
    assert pd.isna(t.loc[0, "percentil_inf"])
