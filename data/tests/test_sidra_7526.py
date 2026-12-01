import dataclasses
import json
import shutil
from pathlib import Path

import pandas as pd
import pytest

from calc_data import registry
from calc_data.build import auxiliares_rastreaveis
from calc_data.erros import LayoutInesperado
from calc_data.sources import sidra_7438, sidra_7526

FIXTURES = Path(__file__).parent / "fixtures"
FIXTURE = FIXTURES / "sidra_7526" / "sidra7526.json"
# Recorte da fixture: Brasil e São Paulo, 2024 e 2025 (o mesmo da fixture da 7438).
LAYOUT_FIXTURE = dataclasses.replace(sidra_7526.LAYOUT, n_recortes=2, anos=(2024, 2025))
LAYOUT_FIXTURE_7438 = dataclasses.replace(sidra_7438.LAYOUT, n_recortes=2, anos=(2024, 2025))
COLUNAS = [
    "dataset_id",
    "ano_ref",
    "fonte",
    "url",
    "localizacao",
    "recorte_geo",
    "ano",
    "percentil",
    "valor",
    "moeda",
    "base_preco",
]


@pytest.fixture
def staging(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """staging com a tabela auxiliar sidra_7526 e a distribuição da 7438, das fixtures."""
    monkeypatch.setattr(sidra_7526, "LAYOUT", LAYOUT_FIXTURE)
    monkeypatch.setattr(sidra_7438, "LAYOUT", LAYOUT_FIXTURE_7438)
    raw = tmp_path / "raw"
    raw.mkdir()
    shutil.copyfile(FIXTURE, raw / sidra_7526.ARQUIVO.nome)
    shutil.copyfile(FIXTURES / "sidra_7438" / "sidra7438.json", raw / sidra_7438.ARQUIVO.nome)
    destino = tmp_path / "staging"
    assert sidra_7526.extrair(raw, destino) == ["sidra_7526"]
    sidra_7438.extrair(raw, destino)
    return destino


def _aux(staging: Path) -> pd.DataFrame:
    return pd.read_parquet(staging / "sidra_7526.parquet")


def test_fonte_registrada_sem_datasets() -> None:
    f = registry.descobrir()["sidra_7526"]
    assert f.datasets == ()
    assert f.validar is not None
    assert [(a.url, a.fonte_id) for a in f.arquivos] == [
        (
            "https://apisidra.ibge.gov.br/values/t/7526/n1/all/n3/all/v/10838/p/all/c1019/all",
            "IBGE_SIDRA_7526",
        )
    ]
    assert sidra_7526.LAYOUT.variavel == "10838"
    assert sidra_7526.LAYOUT.n_recortes == 28
    assert sidra_7526.LAYOUT.anos == tuple(range(2012, 2026))


def test_tabela_auxiliar(staging: Path) -> None:
    t = _aux(staging)
    assert list(t.columns) == COLUNAS
    assert auxiliares_rastreaveis(staging) == []
    assert len(t) == 4 * 12
    assert set(t["dataset_id"]) == {"IBGE_SIDRA_7526"}
    assert set(t["fonte"]) == {"IBGE_SIDRA_7526"}  # id em fontes.csv
    assert set(t["moeda"]) == {"BRL"}
    assert set(t["base_preco"]) == {"precos_medios_2025"}
    assert (t["ano_ref"] == t["ano"]).all()
    bruto = json.loads(FIXTURE.read_text(encoding="utf-8"))
    esperado = next(r for r in bruto[1:] if (r["D1N"], r["D3N"], r["D4N"]) == ("Brasil", "2024", "P50"))
    linha = t[(t["recorte_geo"] == "Brasil") & (t["ano"] == 2024) & (t["percentil"] == 50)]
    assert linha["valor"].tolist() == [float(esperado["V"])]
    assert linha["localizacao"].tolist() == ["t7526 v10838 c1019=P50 Brasil 2024"]


def test_variavel_da_7438_levanta_layout() -> None:
    with pytest.raises(LayoutInesperado, match="10838"):
        sidra_7526.ler_sidra(FIXTURES / "sidra_7438" / "sidra7438.json", LAYOUT_FIXTURE)


def test_validar_2025_igual_a_7438(staging: Path) -> None:
    assert sidra_7526.validar(staging) == []


def test_validar_aponta_valor_diferente(staging: Path) -> None:
    t = _aux(staging)
    alvo = (t["recorte_geo"] == "São Paulo") & (t["ano"] == 2025) & (t["percentil"] == 90)
    original = float(t.loc[alvo, "valor"].iloc[0])
    t.loc[alvo, "valor"] = original + 1
    t.to_parquet(staging / "sidra_7526.parquet", index=False)
    falhas = sidra_7526.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("sidra_7526_igual_7438", "São Paulo P90 2025")]
    assert str(int(original + 1)) in falhas[0].detalhe
    assert str(int(original)) in falhas[0].detalhe


def test_validar_aponta_chave_ausente(staging: Path) -> None:
    t = _aux(staging)
    t = t[~((t["recorte_geo"] == "Brasil") & (t["ano"] == 2025) & (t["percentil"] == 5))]
    t.to_parquet(staging / "sidra_7526.parquet", index=False)
    falhas = sidra_7526.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("sidra_7526_igual_7438", "Brasil P5 2025")]
    assert "ausente" in falhas[0].detalhe


def test_base_preco_ancorada_no_maior_periodo() -> None:
    bruto = json.loads(FIXTURE.read_text(encoding="utf-8"))
    so_2024 = [r for r in bruto[1:] if r["D3N"] == "2024"]
    with pytest.raises(LayoutInesperado, match="2025"):
        sidra_7526.tabela_auxiliar(so_2024)


def test_validar_sem_a_tabela_auxiliar_falha(staging: Path) -> None:
    (staging / "sidra_7526.parquet").unlink()
    falhas = sidra_7526.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("tabela_ausente", "sidra_7526")]


def test_validar_sem_a_7438_falha(staging: Path) -> None:
    (staging / "distribuicoes" / "sidra_7438.parquet").unlink()
    falhas = sidra_7526.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("tabela_ausente", "IBGE_SIDRA_7438")]
