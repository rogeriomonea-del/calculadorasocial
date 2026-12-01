import dataclasses
import json
import shutil
from functools import cache
from pathlib import Path

import pandas as pd
import pytest

from calc_data import registry
from calc_data.erros import LayoutInesperado
from calc_data.paths import raiz_repositorio
from calc_data.schema import COLUNAS_DISTRIBUICAO, ler_distribuicoes
from calc_data.sources import base_pacote, sidra_7438

FIXTURES = Path(__file__).parent / "fixtures"
CHAVE = [
    "dataset_id",
    "pais",
    "recorte_geo",
    "ano_ref",
    "variavel",
    "estatistica",
    "faixa_idade",
    "sexo",
    "outro_recorte",
    "percentil_inf",
    "percentil_sup",
]
# Recorte da fixture: Brasil e São Paulo, 2024 e 2025.
LAYOUT_FIXTURE = dataclasses.replace(sidra_7438.LAYOUT, n_recortes=2, anos=(2024, 2025))


@cache
def pacote() -> pd.DataFrame:
    """distribuicoes.csv da raiz como base_pacote o carrega (Census já sem as 20 linhas antigas)."""
    raiz = raiz_repositorio()
    return base_pacote.carregar(raiz / base_pacote.CSV_PRINCIPAL, raiz / base_pacote.CSV_PDF)


def comparar_com_pacote(saida: pd.DataFrame, dataset_id: str, recorte: list[str]) -> None:
    """Mesmas chaves, valores numericamente iguais e textos iguais aos do pacote.

    `recorte` são as colunas que delimitam o pedaço do pacote coberto pela fixture.
    """
    esperado = pacote()
    esperado = esperado[esperado["dataset_id"] == dataset_id]
    cobertos = set(map(tuple, saida[recorte].drop_duplicates().itertuples(index=False)))
    esperado = esperado[[tuple(r) in cobertos for r in esperado[recorte].itertuples(index=False)]]
    assert len(esperado) > 0

    def ordenar(t: pd.DataFrame) -> pd.DataFrame:
        return t.loc[:, list(COLUNAS_DISTRIBUICAO)].sort_values(CHAVE).reset_index(drop=True)

    pd.testing.assert_frame_equal(ordenar(saida), ordenar(esperado), check_exact=True, check_dtype=False)


def _raw(tmp_path: Path, fixture: Path, nome: str) -> Path:
    raw = tmp_path / "raw"
    raw.mkdir(exist_ok=True)
    shutil.copyfile(fixture, raw / nome)
    return raw


def _extrair(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> pd.DataFrame:
    monkeypatch.setattr(sidra_7438, "LAYOUT", LAYOUT_FIXTURE)
    raw = _raw(tmp_path, FIXTURES / "sidra_7438" / "sidra7438.json", sidra_7438.ARQUIVO.nome)
    staging = tmp_path / "staging"
    assert sidra_7438.extrair(raw, staging) == ["distribuicoes/sidra_7438"]
    return ler_distribuicoes(staging)


def test_fonte_registrada_com_dataset() -> None:
    f = registry.descobrir()["sidra_7438"]
    assert f.datasets == ("IBGE_SIDRA_7438",)
    assert [a.url for a in f.arquivos] == [
        "https://apisidra.ibge.gov.br/values/t/7438/n1/all/n3/all/v/10769/p/all/c1019/all"
    ]
    assert [a.fonte_id for a in f.arquivos] == ["IBGE_SIDRA_7438"]


def test_layout_de_producao() -> None:
    assert sidra_7438.LAYOUT.variavel == "10769"
    assert sidra_7438.LAYOUT.n_recortes == 28
    assert sidra_7438.LAYOUT.anos == tuple(range(2012, 2026))
    assert tuple(f"P{p}" for p in (5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 99)) == sidra_7438.CLASSES


def test_extrai_o_mesmo_que_o_pacote(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    saida = _extrair(tmp_path, monkeypatch)
    assert len(saida) == 4 * 12  # 4 pares recorte x ano, 12 percentis; linhas Total ("...") fora
    assert set(saida["verificacao"]) == {sidra_7438.VERIFICACAO}
    comparar_com_pacote(saida, "IBGE_SIDRA_7438", ["recorte_geo", "ano_ref"])


def _fixture_alterada(tmp_path: Path, alterar: object) -> Path:
    dados = json.loads((FIXTURES / "sidra_7438" / "sidra7438.json").read_text(encoding="utf-8"))
    dados = alterar(dados)  # type: ignore[operator]
    caminho = tmp_path / "alterada.json"
    caminho.write_text(json.dumps(dados, ensure_ascii=False), encoding="utf-8")
    return caminho


def test_sem_categoria_p50_levanta_layout(tmp_path: Path) -> None:
    caminho = _fixture_alterada(tmp_path, lambda d: [d[0], *[r for r in d[1:] if r["D4N"] != "P50"]])
    with pytest.raises(LayoutInesperado, match="P50"):
        sidra_7438.ler_sidra(caminho, LAYOUT_FIXTURE)


def test_cabecalho_diferente_levanta_layout(tmp_path: Path) -> None:
    def trocar(d: list[dict[str, str]]) -> list[dict[str, str]]:
        d[0]["D4N"] = "Classes de rendimento"
        return d

    with pytest.raises(LayoutInesperado, match="cabeçalho"):
        sidra_7438.ler_sidra(_fixture_alterada(tmp_path, trocar), LAYOUT_FIXTURE)


def test_variavel_diferente_levanta_layout(tmp_path: Path) -> None:
    def trocar(d: list[dict[str, str]]) -> list[dict[str, str]]:
        d[1]["D2C"] = "10838"
        return d

    with pytest.raises(LayoutInesperado, match="10769"):
        sidra_7438.ler_sidra(_fixture_alterada(tmp_path, trocar), LAYOUT_FIXTURE)


def test_layout_de_producao_exige_28_recortes() -> None:
    with pytest.raises(LayoutInesperado, match="28"):
        sidra_7438.ler_sidra(FIXTURES / "sidra_7438" / "sidra7438.json", sidra_7438.LAYOUT)


def test_anos_diferentes_levantam_layout() -> None:
    layout = dataclasses.replace(LAYOUT_FIXTURE, anos=(2023, 2024, 2025))
    with pytest.raises(LayoutInesperado, match="2023"):
        sidra_7438.ler_sidra(FIXTURES / "sidra_7438" / "sidra7438.json", layout)


def test_linha_faltando_levanta_layout(tmp_path: Path) -> None:
    caminho = _fixture_alterada(tmp_path, lambda d: d[:-1])
    with pytest.raises(LayoutInesperado, match="linhas"):
        sidra_7438.ler_sidra(caminho, LAYOUT_FIXTURE)


def test_percentil_sem_valor_e_registrado(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def apagar(d: list[dict[str, str]]) -> list[dict[str, str]]:
        for r in d[1:]:
            if (r["D1N"], r["D3N"], r["D4N"]) == ("Brasil", "2024", "P99"):
                r["V"] = "X"
        return d

    caminho = _fixture_alterada(tmp_path, apagar)
    monkeypatch.setattr(sidra_7438, "LAYOUT", LAYOUT_FIXTURE)
    raw = _raw(tmp_path, caminho, sidra_7438.ARQUIVO.nome)
    sidra_7438.extrair(raw, tmp_path / "staging")
    saida = ler_distribuicoes(tmp_path / "staging")
    assert len(saida) == 4 * 12 - 1
    assert "Brasil 2024 P99" in capsys.readouterr().err
