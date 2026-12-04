import csv
from pathlib import Path

import pandas as pd
import pytest

from calc_data import registry, validate
from calc_data.erros import LayoutInesperado
from calc_data.fonte import Fonte
from calc_data.paths import raiz_repositorio
from calc_data.schema import COLUNAS_DISTRIBUICAO, COLUNAS_STAGING, ler_distribuicoes
from calc_data.sources import base_pacote

from .conftest import linha, tabela


def _csv(caminho: Path, linhas: list[dict[str, str]], *, com_verificacao: bool) -> Path:
    colunas = list(COLUNAS_STAGING if com_verificacao else COLUNAS_DISTRIBUICAO)
    with caminho.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=colunas, extrasaction="ignore")
        w.writeheader()
        w.writerows(linhas)
    return caminho


def _census(rotulo: str, ano: int, pct: int, valor: int) -> dict[str, str]:
    return linha(
        dataset_id="CENSUS_P60_289_T6",
        pais="USA",
        recorte_geo="Estados Unidos",
        ano_ref=str(ano),
        variavel="household_money_income",
        percentil_sup=str(pct),
        valor=str(valor),
        moeda="USD",
        base_preco="constante_2025_C-CPI-U",
        outro_recorte="NA" if rotulo == str(ano) else "serie_com_nota_quebra",
        localizacao=f"table6!B1 (linha '{rotulo}')",
    )


def test_registry_descobre_base_pacote() -> None:
    fontes = registry.descobrir()
    assert fontes["base_pacote"] is base_pacote.FONTE
    assert base_pacote.FONTE.arquivos == ()


def test_extrai_todas_as_linhas_do_principal_e_so_verificadas_do_pdf(tmp_path: Path) -> None:
    principal = _csv(
        tmp_path / "p.csv",
        [linha(percentil_sup="50"), linha(percentil_sup="90", valor=".28")],
        com_verificacao=False,
    )
    verificacoes = [
        "verificado: Tabela A.2",
        "Verificado via BCB",
        "VERIFICADO",
        "nao verificado nesta sessao",
        "parcial: verificado em parte",
        "substituido: ver CENSUS",
        " verificado com espaco antes",
    ]
    pdf = _csv(
        tmp_path / "pdf.csv",
        [linha(dataset_id=f"PDF_{i}", verificacao=v) for i, v in enumerate(verificacoes)],
        com_verificacao=True,
    )
    staging = tmp_path / "staging"
    assert base_pacote.extrair_de(principal, pdf, staging) == ["distribuicoes/base_pacote"]
    assert (staging / "distribuicoes" / "base_pacote.parquet").exists()

    t = ler_distribuicoes(staging)
    assert list(t.columns) == list(COLUNAS_STAGING)
    assert sorted(t["dataset_id"]) == ["DS_TESTE", "DS_TESTE", "PDF_0", "PDF_1", "PDF_2"]
    do_principal = t[t["dataset_id"] == "DS_TESTE"]
    assert set(do_principal["verificacao"]) == {"verificado: ingerido da fonte primaria (ingest.py)"}
    assert do_principal["valor"].tolist() == [100.0, 0.28]
    assert t["valor"].dtype == "float64"
    assert t["ano_ref"].dtype == "int64"


def test_census_mantem_metodologia_nova_e_anota_a_antiga() -> None:
    t = tabela(
        _census("2014", 2014, 50, 70000),
        _census("2013 4", 2013, 50, 71670),
        _census("2013 4", 2013, 90, 207900),
        _census("2013 5", 2013, 50, 69470),
        _census("2013 5", 2013, 90, 200600),
        _census("2017 3", 2017, 50, 78600),
        _census("2017", 2017, 50, 78900),
    )
    r = base_pacote.resolver_quebras_census(t)
    rotulos = sorted(r["localizacao"].str.extract(r"linha '([^']*)'", expand=False))
    assert rotulos == ["2013 4", "2013 4", "2014", "2017 3"]
    p50_2013 = r[(r["ano_ref"] == 2013) & (r["percentil_sup"] == 50)].iloc[0]
    assert p50_2013["valor"] == 71670
    assert "69470" in p50_2013["notas"]
    assert "2013 5" in p50_2013["notas"]
    p90_2013 = r[(r["ano_ref"] == 2013) & (r["percentil_sup"] == 90)].iloc[0]
    assert "200600" in p90_2013["notas"]
    p50_2017 = r[r["ano_ref"] == 2017].iloc[0]
    assert p50_2017["valor"] == 78600
    assert "78900" in p50_2017["notas"]
    assert pd.isna(r[r["ano_ref"] == 2014].iloc[0]["notas"])
    assert validate.chave_unica(r) == []
    assert validate.limiares_nao_decrescentes(r) == []


def test_census_com_rotulos_inesperados_levanta() -> None:
    t = tabela(_census("2013 5", 2013, 50, 69470), _census("2013 6", 2013, 50, 1))
    with pytest.raises(LayoutInesperado, match="2013"):
        base_pacote.resolver_quebras_census(t)


def test_census_com_percentis_diferentes_entre_versoes_levanta() -> None:
    t = tabela(_census("2017 3", 2017, 50, 78600), _census("2017", 2017, 90, 230200))
    with pytest.raises(LayoutInesperado, match="2017"):
        base_pacote.resolver_quebras_census(t)


def test_csvs_reais_da_raiz_passam_no_validate(tmp_path: Path) -> None:
    raiz = raiz_repositorio()
    base_pacote.extrair_de(raiz / "distribuicoes.csv", raiz / "distribuicoes_extraidas_pdf.csv", tmp_path)
    t = ler_distribuicoes(tmp_path)
    assert len(t) == 43289
    assert validate.validar_tabela(t) == []
    census = t[t["dataset_id"] == "CENSUS_P60_289_T6"]
    for ano, rotulo in ((2013, "2013 4"), (2017, "2017 3")):
        do_ano = census[census["ano_ref"] == ano]
        assert len(do_ano) == 10
        assert do_ano["localizacao"].str.contains(f"linha '{rotulo}'").all()


def test_extrair_exclui_datasets_declarados_por_outras_fontes(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    raiz = tmp_path / "repo"
    raiz.mkdir()
    _csv(
        raiz / "distribuicoes.csv",
        [linha(dataset_id="DS_A"), linha(dataset_id="DS_B"), linha(dataset_id="DS_C")],
        com_verificacao=False,
    )
    _csv(raiz / "distribuicoes_extraidas_pdf.csv", [linha(dataset_id="PDF_D")], com_verificacao=True)
    monkeypatch.setattr(base_pacote, "raiz_repositorio", lambda: raiz)
    fontes = {
        "base_pacote": base_pacote.FONTE,
        "real_b": Fonte(id="real_b", arquivos=(), extrair=lambda r, s: [], datasets=("DS_B",)),
        "real_cd": Fonte(id="real_cd", arquivos=(), extrair=lambda r, s: [], datasets=("DS_C", "PDF_D")),
    }
    monkeypatch.setattr(registry, "descobrir", lambda: fontes)
    staging = tmp_path / "staging"
    assert base_pacote.extrair(tmp_path / "raw", staging) == ["distribuicoes/base_pacote"]
    assert sorted(ler_distribuicoes(staging)["dataset_id"]) == ["DS_A"]


def test_extrair_sem_outras_fontes_mantem_tudo(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    raiz = tmp_path / "repo"
    raiz.mkdir()
    _csv(raiz / "distribuicoes.csv", [linha(dataset_id="DS_A")], com_verificacao=False)
    _csv(raiz / "distribuicoes_extraidas_pdf.csv", [linha(dataset_id="PDF_D")], com_verificacao=True)
    monkeypatch.setattr(base_pacote, "raiz_repositorio", lambda: raiz)
    monkeypatch.setattr(registry, "descobrir", lambda: {"base_pacote": base_pacote.FONTE})
    base_pacote.extrair(tmp_path / "raw", tmp_path / "staging")
    assert sorted(ler_distribuicoes(tmp_path / "staging")["dataset_id"]) == ["DS_A", "PDF_D"]
