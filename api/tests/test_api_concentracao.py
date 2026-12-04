"""GET /api/v1/concentracao/{camada}: Lorenz, participações e Gini a partir das somas por faixa da RFB."""

from itertools import pairwise
from typing import Any

import pyarrow.parquet as pq
import pytest
from fastapi.testclient import TestClient

from app.services.release import Release

URL = "/api/v1/concentracao"


def _ok(cliente: TestClient, caminho: str, **params: Any) -> Any:
    r = cliente.get(f"{URL}/{caminho}", params=params)
    assert r.status_code == 200, r.text
    return r.json()


def _erro(cliente: TestClient, caminho: str, status: int, codigo: str, **params: Any) -> Any:
    r = cliente.get(f"{URL}/{caminho}", params=params)
    assert r.status_code == status, r.text
    corpo = r.json()
    assert set(corpo) == {"codigo", "mensagem", "detalhe", "camada"}
    assert corpo["codigo"] == codigo
    return corpo


def _participacoes_do_parquet(release: Release) -> tuple[float, float, float]:
    """Caminho independente: as linhas da planilha, com o agregado centil_rfb_100 como o 1% do topo."""
    linhas = pq.read_table(release.pasta / "distribuicoes.parquet").to_pylist()
    soma = {
        linha["outro_recorte"]: linha["valor"]
        for linha in linhas
        if linha["dataset_id"] == "RFB_CENTIS_AC2024_RB4"
        and linha["ano_ref"] == 2024
        and linha["recorte_geo"] == "Brasil"
        and linha["estatistica"] == "soma"
        and linha["variavel"] == "RB4"
    }
    centil = [soma[f"centil_rfb_{i}"] for i in range(1, 100)]
    topo = soma["centil_rfb_100"]
    total = sum(centil) + topo
    return 100 * topo / total, 100 * (sum(centil[90:]) + topo) / total, 100 * sum(centil[:50]) / total


def test_participacoes_da_rb4_2024_batem_com_a_planilha(cliente: TestClient, release: Release) -> None:
    corpo = _ok(cliente, "br_irpf", ano=2024, conceito="RB4")
    top_1, top_10, metade = _participacoes_do_parquet(release)
    p = corpo["participacoes"]
    assert p["top_1"] == pytest.approx(top_1, rel=1e-9)
    assert p["top_10"] == pytest.approx(top_10, rel=1e-9)
    assert p["metade_inferior"] == pytest.approx(metade, rel=1e-9)
    assert 20 < p["top_1"] < 30 and 45 < p["top_10"] < 60  # ordem de grandeza conhecida da RB4 2024
    assert corpo["disponivel"] is True and corpo["motivo"] is None
    assert corpo["ano"] == 2024 and corpo["camada"] == "br_irpf"
    assert corpo["fonte"]["dataset_id"] == "RFB_CENTIS_AC2024_RB4"
    assert corpo["fonte"]["localizacao"].startswith("somas BRV!F")
    assert corpo["universo"] == "entre declarantes de IRPF no Brasil (ano-calendário 2024)"


@pytest.mark.parametrize(
    ("camada", "params"),
    [("br_irpf", {}), ("br_irpf", {"conceito": "RTB"}), ("br_patrimonio_fiscal", {"ano": 2006})],
)
def test_lorenz_de_0_a_100_monotonica_e_convexa(cliente: TestClient, camada: str, params: Any) -> None:
    corpo = _ok(cliente, camada, **params)
    pontos = [(p["pop_acum"], p["renda_acum"]) for p in corpo["lorenz"]]
    assert pontos[0] == (0.0, 0.0) and pontos[-1] == (100.0, 100.0)
    assert len(pontos) == 119  # a origem e as 118 faixas
    inclinacoes = []
    for (x0, y0), (x1, y1) in pairwise(pontos):
        assert x1 > x0 and y1 >= y0
        inclinacoes.append((y1 - y0) / (x1 - x0))
    for a, b in pairwise(inclinacoes):
        assert b >= a * (1 - 1e-9)  # convexa: a renda média por faixa não diminui
    assert all(y <= x + 1e-9 for x, y in pontos)  # abaixo da diagonal
    assert 0.4 < corpo["gini_aproximado"] < 0.95


def test_gini_pela_regra_do_trapezio(cliente: TestClient) -> None:
    corpo = _ok(cliente, "br_irpf")
    xs = [p["pop_acum"] / 100 for p in corpo["lorenz"]]
    ys = [p["renda_acum"] / 100 for p in corpo["lorenz"]]
    area = sum((x1 - x0) * (y0 + y1) / 2 for x0, x1, y0, y1 in zip(xs, xs[1:], ys, ys[1:], strict=False))
    assert corpo["gini_aproximado"] == pytest.approx(1 - 2 * area, rel=1e-9)


def test_bens_declara_o_universo_de_quem_tem_bens(cliente: TestClient) -> None:
    corpo = _ok(cliente, "br_patrimonio_fiscal")
    assert corpo["ano"] == 2021  # mais recente
    assert "declarantes de IRPF com bens > 0" in corpo["universo"]
    assert corpo["fonte"]["dataset_id"] == "RFB_BENS_CENTIS_T3"
    assert _ok(cliente, "br_patrimonio_fiscal", ano=2010)["ano"] == 2010


@pytest.mark.parametrize("camada", ["br_populacao_pc", "eua_renda", "mundo_bem_estar", "benchmarks"])
def test_camada_sem_somas_publicadas_volta_indisponivel_com_motivo(cliente: TestClient, camada: str) -> None:
    corpo = _ok(cliente, camada)
    assert corpo["camada"] == camada
    assert corpo["disponivel"] is False and corpo["motivo"]
    assert corpo["lorenz"] == [] and corpo["participacoes"] is None and corpo["gini_aproximado"] is None
    assert corpo["fonte"] is None


def test_camada_inexistente_404(cliente: TestClient) -> None:
    corpo = _erro(cliente, "nao_existe", 404, "camada_inexistente")
    assert corpo["camada"] == "nao_existe"


def test_combinacao_sem_dados_404(cliente: TestClient) -> None:
    corpo = _erro(cliente, "br_irpf", 404, "sem_dados", ano=2019)
    assert corpo["camada"] == "br_irpf"
    _erro(cliente, "br_patrimonio_fiscal", 404, "sem_dados", ano=2024)


@pytest.mark.parametrize(
    ("caminho", "params", "campo"),
    [
        ("br_patrimonio_fiscal", {"conceito": "RB4"}, "query.conceito"),  # não se aplica
        ("br_irpf", {"conceito": "RB11"}, "query.conceito"),
        ("br_irpf", {"ano": 1959}, "query.ano"),
        ("br_irpf", {"ano": 2999}, "query.ano"),
        ("br_irpf", {"cor": "azul"}, "query"),  # desconhecido: só o caminho do pai
    ],
)
def test_parametro_invalido_422(cliente: TestClient, caminho: str, params: Any, campo: str) -> None:
    # válido no schema mas não nesta camada → entrada_incompativel; violação do schema → entrada_invalida
    codigo = "entrada_incompativel" if caminho == "br_patrimonio_fiscal" else "entrada_invalida"
    corpo = _erro(cliente, caminho, 422, codigo, **params)
    assert [e["campo"] for e in corpo["detalhe"]["erros"]] == [campo]


def test_moeda_base_e_unidades_separadas(cliente: TestClient, release: Release) -> None:
    somas = [
        linha
        for linha in pq.read_table(release.pasta / "distribuicoes.parquet").to_pylist()
        if linha["dataset_id"] == "RFB_CENTIS_AC2024_RB4" and linha["estatistica"] == "soma"
    ]
    corpo = _ok(cliente, "br_irpf")
    assert corpo["moeda"] == somas[0]["moeda"] == "BRL"
    assert corpo["base_preco"] == somas[0]["base_preco"]
    rb4 = release.somas("RFB_CENTIS_AC2024_RB4")
    assert rb4 is not None and corpo["unidade_valores"] == rb4.unidade
    assert corpo["unidade_participacoes"] == "%"
    assert "unidade" not in corpo
    bens = _ok(cliente, "br_patrimonio_fiscal")
    assert bens["moeda"] == "BRL" and bens["base_preco"] and bens["unidade_participacoes"] == "%"
    vazio = _ok(cliente, "eua_renda")
    assert (vazio["moeda"], vazio["base_preco"], vazio["unidade_valores"]) == (None, None, None)
    assert vazio["unidade_participacoes"] == "%"
