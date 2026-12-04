"""Fonte `mundo_1000bin`: CDF global e limiares nacionais a partir do 1000-bin do PIP.

A distribuição sintética (3 países x 2 anos x 1000 bins) é gerada aqui, em `tmp_path`; os únicos
arquivos reais commitados são o cabeçalho do CSV (3 linhas) e a resposta do pip-grp WLD.
"""

from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import pyarrow.parquet as pq
import pytest

from calc_data import registry
from calc_data.erros import LayoutInesperado
from calc_data.sources import mundo_1000bin as m

FIXTURES = Path(__file__).parent / "fixtures" / "mundo_1000bin"

# (code, region_name, region_code, escala do welf, pop em milhões por ano)
PAISES: tuple[tuple[str, str, str, float, dict[int, float]], ...] = (
    ("BRA", "Latin America & Caribbean", "LCN", 0.034, {1990: 150.0, 2024: 212.0}),
    ("USA", "North America", "NAC", 0.144, {1990: 250.0, 2024: 340.0}),
    ("AFG", "Middle East, North Africa, Afghanistan & Pakistan", "MEA", 0.007, {1990: 4900.0, 2024: 7548.0}),
)
ANOS = (1990, 2024)


def _welf(escala: float, ano: int, q: int) -> float:
    return escala * (1 + (ano - 1990) / 34) * q


def _linhas_sinteticas() -> list[list[Any]]:
    linhas: list[list[Any]] = []
    for ano in ANOS:
        for code, reg_nome, reg, escala, pops in PAISES:
            for q in range(1, 1001):
                linhas.append(
                    [ano, code, reg_nome, reg, q, _welf(escala, ano, q), pops[ano] / 1000, m.VINTAGE]
                )
    return linhas


def _gravar_csv(caminho: Path, linhas: list[list[Any]], cabecalho: list[str] | None = None) -> Path:
    with caminho.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\r\n")
        w.writerow(cabecalho or list(m.CABECALHO))
        w.writerows(linhas)
    return caminho


def _gravar_json(caminho: Path, tipos: dict[int, str], pops: dict[int, float]) -> Path:
    dados = [
        {
            "region_code": "WLD",
            "reporting_year": ano,
            "reporting_pop": round(pops[ano] * 1e6),
            "estimate_type": tipo,
        }
        for ano, tipo in tipos.items()
    ]
    caminho.write_text(json.dumps(dados), encoding="utf-8")
    return caminho


def _pop_mundial(ano: int) -> float:
    return sum(p[4][ano] for p in PAISES)


@pytest.fixture
def entradas(tmp_path: Path) -> tuple[Path, Path]:
    csv_ = _gravar_csv(tmp_path / "bins.csv", _linhas_sinteticas())
    json_ = _gravar_json(
        tmp_path / "wld.json", {1990: "actual", 2024: "nowcast"}, {a: _pop_mundial(a) for a in ANOS}
    )
    return csv_, json_


@pytest.fixture
def staging(tmp_path: Path, entradas: tuple[Path, Path]) -> Path:
    destino = tmp_path / "staging"
    assert m.extrair_de(*entradas, destino) == ["mundo_cdf", "mundo_paises"]
    return destino


def _ler(staging: Path, nome: str) -> pd.DataFrame:
    return pq.read_table(staging / f"{nome}.parquet").to_pandas()


def _limiar_bruto(welf: np.ndarray, pop: np.ndarray, p: float) -> float:
    """Implementação de referência: menor welf com população acumulada >= p% (tolerância relativa)."""
    ordem = np.argsort(welf, kind="stable")
    acum = np.cumsum(pop[ordem])
    alvo = p / 100 * acum[-1] * (1 - m.TOLERANCIA_REL)
    return float(welf[ordem][np.searchsorted(acum, alvo, side="left")])


# --- registro ---


def test_fonte_registrada_com_csv_grande_e_json_do_pip() -> None:
    fonte = registry.descobrir()[m.ID]
    assert fonte is m.FONTE
    assert [(a.nome, a.grande) for a in fonte.arquivos] == [(m.NOME_CSV, True), (m.NOME_JSON, False)]
    assert m.VINTAGE in fonte.arquivos[1].url
    assert fonte.datasets == ()


# --- âncoras de layout ---


def test_cabecalho_real_passa() -> None:
    m.checar_cabecalho(FIXTURES / "cabecalho_real.csv")


def test_cabecalho_diferente_levanta(tmp_path: Path) -> None:
    trocado = ["year", "code", "region_name", "region_code", "quantile", "welfare", "pop", "pipvintage"]
    caminho = _gravar_csv(tmp_path / "x.csv", [], cabecalho=trocado)
    with pytest.raises(LayoutInesperado, match=r"esperado.*welf.*veio.*welfare"):
        m.checar_cabecalho(caminho)


def test_pais_ano_sem_1000_quantis_levanta_listando(tmp_path: Path, entradas: tuple[Path, Path]) -> None:
    linhas = [r for r in _linhas_sinteticas() if not (r[1] == "AFG" and r[0] == 2024 and r[4] == 7)]
    caminho = _gravar_csv(tmp_path / "falta.csv", linhas)
    with pytest.raises(LayoutInesperado, match=r"AFG 2024: 999 quantis") as exc:
        m.extrair_de(caminho, entradas[1], tmp_path / "st")
    assert "BRA" not in str(exc.value)


def test_quantil_duplicado_levanta(tmp_path: Path, entradas: tuple[Path, Path]) -> None:
    linhas = _linhas_sinteticas()
    linhas[5] = [*linhas[5][:4], 4, *linhas[5][5:]]  # BRA 1990: quantil 4 duas vezes, sem o 6
    caminho = _gravar_csv(tmp_path / "dup.csv", linhas)
    with pytest.raises(LayoutInesperado, match=r"BRA 1990"):
        m.extrair_de(caminho, entradas[1], tmp_path / "st")


@pytest.mark.parametrize(
    ("coluna", "valor", "padrao"),
    [(5, -0.01, r"welf"), (6, 0.0, r"pop"), (7, "20260324_2021_01_02_PROD", r"pipvintage")],
)
def test_valor_fora_da_ancora_levanta(
    tmp_path: Path, entradas: tuple[Path, Path], coluna: int, valor: Any, padrao: str
) -> None:
    linhas = _linhas_sinteticas()
    linhas[1500][coluna] = valor
    caminho = _gravar_csv(tmp_path / "ruim.csv", linhas)
    with pytest.raises(LayoutInesperado, match=padrao):
        m.extrair_de(caminho, entradas[1], tmp_path / "st")


def test_json_sem_ano_do_csv_levanta(tmp_path: Path, entradas: tuple[Path, Path]) -> None:
    json_ = _gravar_json(tmp_path / "w.json", {1990: "actual"}, {1990: _pop_mundial(1990)})
    with pytest.raises(LayoutInesperado, match=r"2024"):
        m.extrair_de(entradas[0], json_, tmp_path / "st")


def test_json_tipo_desconhecido_levanta(tmp_path: Path, entradas: tuple[Path, Path]) -> None:
    json_ = _gravar_json(
        tmp_path / "w.json", {1990: "actual", 2024: "palpite"}, {a: _pop_mundial(a) for a in ANOS}
    )
    with pytest.raises(LayoutInesperado, match=r"palpite"):
        m.extrair_de(entradas[0], json_, tmp_path / "st")


def test_pop_do_csv_diferente_da_do_pip_levanta(tmp_path: Path, entradas: tuple[Path, Path]) -> None:
    """Confere a unidade: pop do CSV em milhões = reporting_pop do PIP / 1e6."""
    pops = {a: _pop_mundial(a) for a in ANOS}
    pops[2024] *= 1000
    json_ = _gravar_json(tmp_path / "w.json", {1990: "actual", 2024: "actual"}, pops)
    with pytest.raises(LayoutInesperado, match=r"2024.*8100"):
        m.extrair_de(entradas[0], json_, tmp_path / "st")


def test_json_real_marca_2019_e_nowcasts() -> None:
    tipos = m.ler_tipos_estimativa(FIXTURES / "pip_grp_wld.json")
    assert {a for a, (t, _) in tipos.items() if t != "actual" and a >= 1990} == {2019, 2025, 2026}
    assert tipos[2025][0] == "nowcast"
    assert tipos[2019][0] == "projection"
    assert tipos[2024][1] == 8141808945


# --- mundo_cdf ---


def test_cdf_global_bate_com_referencia(staging: Path) -> None:
    cdf = _ler(staging, "mundo_cdf")
    assert len(cdf) == 999 * len(ANOS)
    for ano in ANOS:
        welf = np.array([_welf(p[3], ano, q) for p in PAISES for q in range(1, 1001)])
        pop = np.array([p[4][ano] / 1000 for p in PAISES for _ in range(1000)])
        doano = cdf[cdf["ano"] == ano].sort_values("percentil")
        assert np.allclose(doano["percentil"], np.arange(1, 1000) / 10)
        esperado = [_limiar_bruto(welf, pop, p) for p in doano["percentil"]]
        assert doano["valor"].tolist() == esperado
        assert doano["pop_total"].iloc[0] == pytest.approx(_pop_mundial(ano))
        assert set(doano["n_paises"]) == {3}


def test_cdf_marca_projecao_pelo_pip(staging: Path) -> None:
    cdf = _ler(staging, "mundo_cdf")
    por_ano = cdf.groupby("ano")[["projecao", "tipo_estimativa"]].first()
    assert por_ano.loc[1990].tolist() == [False, "actual"]
    assert por_ano.loc[2024].tolist() == [True, "nowcast"]


@pytest.mark.parametrize("nome", ["mundo_cdf", "mundo_paises"])
def test_tabelas_tem_rastreabilidade(staging: Path, nome: str) -> None:
    t = _ler(staging, nome)
    for c in ("dataset_id", "ano_ref", "fonte", "url", "localizacao"):
        assert t[c].notna().all(), c
    assert set(t["dataset_id"]) == {m.DATASET_ID}
    assert set(t["fonte"]) == {m.FONTE_ID}
    assert set(t["url"]) == {m.URL_CSV}
    assert (t["ano_ref"] == t["ano"]).all()


@pytest.mark.parametrize("nome", ["mundo_cdf", "mundo_paises"])
def test_tabelas_declaram_moeda_base_e_unidades(staging: Path, nome: str) -> None:
    t = _ler(staging, nome)
    assert set(t["moeda"]) == {"USD_PPP2021"}
    assert set(t["base_preco"]) == {"PPP_2021"}
    assert set(t["unidade"]) == {"por_pessoa_por_dia"}
    assert set(t["unidade_pop"]) == {"milhoes"}


def test_cdf_valor_e_o_limiar_em_p(staging: Path) -> None:
    """O valor em p é o limiar: ao menos p% da população tem welf <= valor; menos de p%, welf < valor."""
    cdf = _ler(staging, "mundo_cdf")
    for ano in ANOS:
        welf = np.array([_welf(p[3], ano, q) for p in PAISES for q in range(1, 1001)])
        pop = np.array([p[4][ano] / 1000 for p in PAISES for _ in range(1000)])
        for _, r in cdf[cdf["ano"] == ano].iterrows():
            ate = pop[welf <= r["valor"]].sum() / pop.sum() * 100
            abaixo = pop[welf < r["valor"]].sum() / pop.sum() * 100
            assert abaixo < r["percentil"] <= ate * (1 + m.TOLERANCIA_REL), (ano, r["percentil"])


def test_cdf_declara_limite_superior_e_a_resolucao(staging: Path) -> None:
    cdf = _ler(staging, "mundo_cdf")
    assert set(cdf["estatistica"]) == {"limite_superior"}
    (resolucao,) = set(cdf["resolucao"])
    assert "0,1 ponto percentual" in resolucao and "média de um bin nacional de 0,1%" in resolucao


def test_paises_nomeia_as_colunas_como_media_do_bin(staging: Path) -> None:
    colunas = set(_ler(staging, "mundo_paises").columns)
    assert {f"media_bin_p{p}" for p in m.PERCENTIS_NACIONAIS} <= colunas
    assert not {f"p{p}" for p in m.PERCENTIS_NACIONAIS} & colunas


# --- mundo_paises ---


def test_paises_limiares_nacionais_caem_no_bin_exato(staging: Path) -> None:
    """Com 1000 bins de mesma população, p10 = welf do bin 100, p50 do 500, p99 do 990."""
    paises = _ler(staging, "mundo_paises").set_index(["code", "ano"])
    assert len(paises) == len(PAISES) * len(ANOS)
    for code, _, reg, escala, pops in PAISES:
        for ano in ANOS:
            r = paises.loc[(code, ano)]
            assert r["region_code"] == reg
            assert r["pop"] == pytest.approx(pops[ano])
            for p in m.PERCENTIS_NACIONAIS:
                assert r[f"media_bin_p{p}"] == _welf(escala, ano, p * 10), (code, ano, p)
            assert r["media"] == pytest.approx(_welf(escala, ano, 1) * 500.5)


# --- validar ---


def test_validar_aceita_saida_boa(staging: Path) -> None:
    assert m.validar(staging) == []


def test_validar_tabela_ausente(tmp_path: Path) -> None:
    assert {f.checagem for f in m.validar(tmp_path)} == {"mundo_tabela_ausente"}


def _regravar(staging: Path, nome: str, t: pd.DataFrame) -> None:
    import pyarrow as pa

    pq.write_table(pa.Table.from_pandas(t, preserve_index=False), staging / f"{nome}.parquet")


def test_validar_cdf_decrescente(staging: Path) -> None:
    cdf = _ler(staging, "mundo_cdf")
    i = cdf.index[(cdf["ano"] == 2024) & np.isclose(cdf["percentil"], 50)][0]
    cdf.loc[i, "valor"] = 0.0
    _regravar(staging, "mundo_cdf", cdf)
    falhas = m.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("mundo_cdf_nao_decrescente", "2024")]


def test_validar_pop_mundial_implausivel_e_nao_crescente(staging: Path) -> None:
    cdf = _ler(staging, "mundo_cdf")
    cdf.loc[cdf["ano"] == 2024, "pop_total"] = 5000.0
    _regravar(staging, "mundo_cdf", cdf)
    falhas = {(f.checagem, f.chave) for f in m.validar(staging)}
    assert falhas == {("mundo_pop_plausivel", "2024"), ("mundo_pop_crescente", "2024")}


@pytest.mark.parametrize(
    ("nome", "coluna"),
    [
        ("mundo_cdf", "moeda"),
        ("mundo_cdf", "base_preco"),
        ("mundo_cdf", "unidade"),
        ("mundo_cdf", "unidade_pop"),
        ("mundo_cdf", "estatistica"),
        ("mundo_cdf", "resolucao"),
        ("mundo_paises", "moeda"),
        ("mundo_paises", "unidade_pop"),
        ("mundo_paises", "media_bin_p50"),
    ],
)
def test_validar_exige_colunas_de_unidade(staging: Path, nome: str, coluna: str) -> None:
    _regravar(staging, nome, _ler(staging, nome).drop(columns=[coluna]))
    falhas = m.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("mundo_colunas", f"{nome}.{coluna}")]


def test_validar_recusa_valor_de_unidade_trocado(staging: Path) -> None:
    cdf = _ler(staging, "mundo_cdf")
    cdf["estatistica"] = "media_do_bin"
    _regravar(staging, "mundo_cdf", cdf)
    falhas = m.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("mundo_colunas", "mundo_cdf.estatistica")]


def test_validar_brasil_ausente_em_um_ano(staging: Path) -> None:
    paises = _ler(staging, "mundo_paises")
    _regravar(staging, "mundo_paises", paises[~((paises["code"] == "BRA") & (paises["ano"] == 1990))])
    falhas = m.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("mundo_paises_presentes", "BRA 1990")]
