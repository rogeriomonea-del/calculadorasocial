"""Fonte `conversoes`: IPCA (SGS 433), câmbio PTAX (SGS 3694, conferido com SGS 1) e PPC (WDI).

Fixtures em `fixtures/conversoes/` são recortes dos arquivos reais baixados em 2026-12-01:
- `sgs433_1980_2025.json`: SGS 433 de 01/1980 a 12/2025 (os meses de 2026 cortados);
- `sgs3694.json` e `sgs1_2025.json`: como baixados;
- `wb_pa_nus_prvt_pp.json`: 6 das 132 linhas; o `total` do cabeçalho foi ajustado para 6.
"""

from __future__ import annotations

import csv
import json
import shutil
from pathlib import Path
from typing import Any

import pandas as pd
import pyarrow.parquet as pq
import pytest

from calc_data import registry
from calc_data.build import auxiliares_rastreaveis
from calc_data.erros import LayoutInesperado
from calc_data.paths import raiz_repositorio
from calc_data.sources import conversoes

FIXTURES = Path(__file__).parent / "fixtures" / "conversoes"
TAXAS_PACOTE = {
    2017: 2.95,
    2018: 3.75,
    2019: 4.31,
    2020: 4.52,
    2021: 10.06,
    2022: 5.78,
    2023: 4.62,
    2024: 4.83,
    2025: 4.26,
}
TABELAS = ("ipca_indice", "ipca_anual", "cambio", "ppc")


def _json(nome: str) -> Any:
    return json.loads((FIXTURES / nome).read_text(encoding="utf-8"))


def _raw(tmp_path: Path, **substituir: Any) -> Path:
    """raw/ com as fixtures sob os nomes dos `Arquivo`s; `substituir[chave]` troca o conteúdo JSON."""
    raw = tmp_path / "raw"
    raw.mkdir()
    origem = {
        conversoes.ARQ_IPCA: "sgs433_1980_2025.json",
        conversoes.ARQ_CAMBIO: "sgs3694.json",
        conversoes.ARQ_DOLAR_DIARIO: "sgs1_2025.json",
        conversoes.ARQ_PPC: "wb_pa_nus_prvt_pp.json",
    }
    chaves = {
        "ipca": conversoes.ARQ_IPCA,
        "cambio": conversoes.ARQ_CAMBIO,
        "dolar": conversoes.ARQ_DOLAR_DIARIO,
        "ppc": conversoes.ARQ_PPC,
    }
    for arq, fixture in origem.items():
        shutil.copy(FIXTURES / fixture, raw / arq.nome)
    for chave, conteudo in substituir.items():
        (raw / chaves[chave].nome).write_text(json.dumps(conteudo), encoding="utf-8")
    return raw


def _extrair(tmp_path: Path, **substituir: Any) -> Path:
    staging = tmp_path / "staging"
    nomes = conversoes.extrair(_raw(tmp_path, **substituir), staging)
    assert sorted(nomes) == sorted(TABELAS)
    return staging


def _ler(staging: Path, nome: str) -> pd.DataFrame:
    return pq.read_table(staging / f"{nome}.parquet").to_pandas()


@pytest.fixture(scope="module")
def staging(tmp_path_factory: pytest.TempPathFactory) -> Path:
    return _extrair(tmp_path_factory.mktemp("conv"))


# --- registro -------------------------------------------------------------------------------


def test_registry_descobre_conversoes() -> None:
    fonte = registry.descobrir()["conversoes"]
    assert fonte is conversoes.FONTE
    assert fonte.datasets == ()
    assert {a.url for a in fonte.arquivos} == {
        "https://api.bcb.gov.br/dados/serie/bcdata.sgs.433/dados?formato=json",
        "https://api.bcb.gov.br/dados/serie/bcdata.sgs.3694/dados?formato=json",
        "https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados?formato=json"
        "&dataInicial=01/01/2025&dataFinal=31/12/2025",
        "https://api.worldbank.org/v2/country/BRA;USA/indicator/PA.NUS.PRVT.PP?format=json&per_page=500",
    }


# --- IPCA -----------------------------------------------------------------------------------


def test_aceitacao_variacao_dez_dez_reproduz_as_9_taxas_do_pacote(staging: Path) -> None:
    anual = _ler(staging, "ipca_anual").set_index("ano")
    obtidas = {a: round(float(anual.loc[a, "variacao_dez_dez_pct"]), 2) for a in TAXAS_PACOTE}
    assert obtidas == TAXAS_PACOTE


def test_as_9_taxas_da_tarefa_sao_as_do_pacote() -> None:
    with (raiz_repositorio() / "distribuicoes.csv").open(encoding="utf-8") as f:
        linhas = [r for r in csv.DictReader(f) if r["dataset_id"] == "BCB_SGS_433_IPCA"]
    assert {int(r["ano_ref"]): float(r["valor"]) for r in linhas} == TAXAS_PACOTE


def test_indice_encadeado_base_dez_1993(staging: Path) -> None:
    t = _ler(staging, "ipca_indice")
    assert len(t) == 46 * 12
    assert (t.iloc[0]["ano"], t.iloc[0]["mes"]) == (1980, 1)
    base = t[(t["ano"] == 1993) & (t["mes"] == 12)]
    assert base["numero_indice"].tolist() == [100.0]
    assert (t["base_indice"] == "dez/1993=100").all()
    # cada mês é o anterior vezes (1 + variação/100)
    razao = t["numero_indice"] / t["numero_indice"].shift(1)
    esperado = 1 + t["variacao_pct"] / 100
    assert ((razao - esperado).abs().iloc[1:] < 1e-12).all()
    assert t.loc[t["ano"] == 2025, "variacao_pct"].tolist()[0] == 0.16


def test_ipca_anual_indice_medio_e_ano_completo(staging: Path) -> None:
    indice = _ler(staging, "ipca_indice")
    anual = _ler(staging, "ipca_anual").set_index("ano")
    media_2025 = indice.loc[indice["ano"] == 2025, "numero_indice"].mean()
    assert anual.loc[2025, "indice_medio"] == pytest.approx(media_2025, rel=1e-15)
    assert bool(anual.loc[2025, "completo"]) and anual.loc[2025, "meses"] == 12
    assert pd.isna(anual.loc[1980, "variacao_dez_dez_pct"])  # não há dez/1979
    assert list(anual.index) == list(range(1980, 2026))


def test_ano_incompleto_marcado_com_numero_de_meses(tmp_path: Path) -> None:
    serie = _json("sgs433_1980_2025.json")[:-3]  # até 09/2025
    staging = _extrair(tmp_path, ipca=serie)
    anual = _ler(staging, "ipca_anual").set_index("ano")
    indice = _ler(staging, "ipca_indice")
    assert not bool(anual.loc[2025, "completo"])
    assert anual.loc[2025, "meses"] == 9
    assert pd.isna(anual.loc[2025, "variacao_dez_dez_pct"])
    assert pd.isna(anual.loc[2025, "indice_medio"])  # média de 9 meses não é média anual
    assert anual.loc[2024, "indice_medio"] == pytest.approx(
        indice.loc[indice["ano"] == 2024, "numero_indice"].mean(), rel=1e-15
    )
    assert bool(anual.loc[2024, "completo"])
    assert conversoes.validar(staging) == []


@pytest.mark.parametrize(
    ("mexer", "trecho"),
    [
        (lambda s: s[:100] + s[101:], "lacuna"),
        (lambda s: s[1:], "01/1980"),
        (
            lambda s: [{"data": r["data"], "val": r["valor"]} if i == 5 else r for i, r in enumerate(s)],
            "valor",
        ),
        (lambda s: [{**r, "data": "15/03/1980"} if i == 2 else r for i, r in enumerate(s)], "dd/mm/aaaa"),
        (lambda s: [{**r, "valor": ""} if i == 7 else r for i, r in enumerate(s)], "valor"),
        (lambda s: {"erro": "serie indisponivel"}, "lista"),
        (lambda s: [], "lista"),
    ],
)
def test_sgs_433_layout_inesperado(tmp_path: Path, mexer: Any, trecho: str) -> None:
    serie = mexer(_json("sgs433_1980_2025.json"))
    with pytest.raises(LayoutInesperado, match=trecho):
        conversoes.extrair(_raw(tmp_path, ipca=serie), tmp_path / "staging")


# --- câmbio ---------------------------------------------------------------------------------


def test_cambio_ptax_media_anual(staging: Path) -> None:
    t = _ler(staging, "cambio").set_index("ano")
    assert t.loc[2024, "brl_por_usd"] == 5.3920
    assert t.loc[2025, "brl_por_usd"] == 5.5855
    assert t.index.min() == 1943 and t.index.max() == 2025
    assert (t["nome_serie"] == conversoes.NOME_SGS_3694).all()


def test_cambio_2025_conferido_com_media_diaria_sgs1(staging: Path) -> None:
    t = _ler(staging, "cambio").set_index("ano")
    assert t.loc[2025, "dias_sgs1"] == 252
    assert round(float(t.loc[2025, "media_diaria_sgs1"]), 4) == 5.5855
    assert t["media_diaria_sgs1"].drop(index=2025).isna().all()


def test_cambio_lacuna_de_ano_e_layout_inesperado(tmp_path: Path) -> None:
    serie = _json("sgs3694.json")
    serie = serie[:10] + serie[11:]
    with pytest.raises(LayoutInesperado, match="lacuna"):
        conversoes.extrair(_raw(tmp_path, cambio=serie), tmp_path / "staging")


def test_sgs1_fora_de_2025_e_layout_inesperado(tmp_path: Path) -> None:
    serie = _json("sgs1_2025.json")
    serie[3] = {**serie[3], "data": "05/01/2024"}
    with pytest.raises(LayoutInesperado, match="2025"):
        conversoes.extrair(_raw(tmp_path, dolar=serie), tmp_path / "staging")


# --- PPC ------------------------------------------------------------------------------------


def test_ppc_bra_usa_todos_os_anos_do_arquivo(staging: Path) -> None:
    t = _ler(staging, "ppc").set_index(["pais", "ano"])
    assert len(t) == 6
    assert t.loc[("BRA", 2021), "fator_ppc"] == pytest.approx(2.44986, abs=5e-6)
    assert t.loc[("BRA", 2025), "fator_ppc"] == pytest.approx(2.58149, abs=5e-6)
    assert t.loc[("USA", 2021), "fator_ppc"] == 1.0
    assert t.loc[("USA", 2025), "fator_ppc"] == 1.0
    assert pd.isna(t.loc[("BRA", 1993), "fator_ppc"])  # nulo na fonte: mantido, não descartado
    assert (t["lastupdated"] == "2026-11-11").all()


@pytest.mark.parametrize(
    ("mexer", "trecho"),
    [
        (lambda d: [d[0], [{**r, "indicator": {"id": "PA.NUS.PPP", "value": "x"}} for r in d[1]]], "PA.NUS"),
        (lambda d: [{**d[0], "total": 7}, d[1]], "total"),
        (lambda d: [{**d[0], "pages": 2}, d[1]], "pages"),
        (lambda d: [d[0], [{**r, "countryiso3code": "ARG"} for r in d[1]]], "BRA"),
        (lambda d: [{"message": [{"id": "120", "value": "Invalid value"}]}], "lista"),
    ],
)
def test_ppc_layout_inesperado(tmp_path: Path, mexer: Any, trecho: str) -> None:
    dados = mexer(_json("wb_pa_nus_prvt_pp.json"))
    with pytest.raises(LayoutInesperado, match=trecho):
        conversoes.extrair(_raw(tmp_path, ppc=dados), tmp_path / "staging")


# --- rastreabilidade e validar --------------------------------------------------------------


def test_tabelas_auxiliares_rastreaveis(staging: Path) -> None:
    assert auxiliares_rastreaveis(staging) == []
    for nome in TABELAS:
        t = _ler(staging, nome)
        cols = ["dataset_id", "ano_ref", "fonte", "url", "localizacao"]
        assert t[cols].notna().all().all(), nome
        assert t["url"].str.startswith("https://").all(), nome


def test_validar_aceita_extracao_real(staging: Path) -> None:
    assert conversoes.validar(staging) == []


def test_validar_aponta_tabela_ausente(tmp_path: Path) -> None:
    staging = _extrair(tmp_path)
    (staging / "cambio.parquet").unlink()
    assert [(f.checagem, f.chave) for f in conversoes.validar(staging)] == [("tabela_ausente", "cambio")]


def _regravar(staging: Path, nome: str, df: pd.DataFrame) -> None:
    df.to_parquet(staging / f"{nome}.parquet", index=False)


@pytest.mark.parametrize(
    ("nome", "mexer", "checagem"),
    [
        ("ipca_indice", lambda t: t.drop(index=200), "ipca_indice_sem_lacuna"),
        (
            "ipca_indice",
            lambda t: t.assign(numero_indice=t["numero_indice"].where(t.index != 3, 0.0)),
            "ipca_indice_positivo",
        ),
        ("ppc", lambda t: t[~((t["pais"] == "BRA") & (t["ano"] == 2021))], "ppc_bra_2021"),
        ("ppc", lambda t: t.assign(fator_ppc=t["fator_ppc"].where(t["ano"] != 2021)), "ppc_bra_2021"),
        ("cambio", lambda t: t[t["ano"] != 2023], "cambio_2021_2025"),
        ("cambio", lambda t: t.assign(media_diaria_sgs1=t["media_diaria_sgs1"] + 0.001), "cambio_sgs1"),
        ("cambio", lambda t: t.assign(media_diaria_sgs1=float("nan")), "cambio_sgs1"),
        (
            "ipca_anual",
            lambda t: t.assign(completo=t["completo"].where(t["ano"] != 2025, False)),
            "ipca_anual_incompleto",
        ),
        (
            "ipca_anual",
            lambda t: t.assign(indice_medio=t["indice_medio"].where(t["ano"] != 2024)),
            "ipca_anual_incompleto",
        ),
    ],
)
def test_validar_aponta_falhas(tmp_path: Path, nome: str, mexer: Any, checagem: str) -> None:
    staging = _extrair(tmp_path)
    _regravar(staging, nome, mexer(_ler(staging, nome)))
    assert [f.checagem for f in conversoes.validar(staging)] == [checagem]
