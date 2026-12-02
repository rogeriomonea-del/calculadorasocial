"""GET e POST /api/v1/serie/{camada}: limiar ano a ano (público) e o perfil em cada ano, com a 7526."""

import math
from dataclasses import replace
from functools import cache
from itertools import pairwise
from pathlib import Path
from typing import Any

import pyarrow.parquet as pq
import pytest
from fastapi.testclient import TestClient

from app import validacao
from app.services.release import Release

URL = "/api/v1/serie"
PUBLICO = "public, max-age=3600"
SIDRA = "IBGE_SIDRA_7438"


def _get(cliente: TestClient, camada: str, status: int = 200, **params: Any) -> Any:
    r = cliente.get(f"{URL}/{camada}", params=params)
    assert r.status_code == status, r.text
    if status == 200:
        assert r.headers["etag"].startswith('"') and r.headers["cache-control"] == PUBLICO
    return r.json()


def _post(cliente: TestClient, camada: str, corpo: dict[str, Any], status: int = 200) -> Any:
    r = cliente.post(f"{URL}/{camada}", json=corpo)
    assert r.status_code == status, r.text
    assert r.headers["cache-control"] == "no-store" and "etag" not in r.headers
    return r.json()


def _formato_de_erro(corpo: Any, codigo: str) -> None:
    assert set(corpo) == {"codigo", "mensagem", "detalhe", "camada"}
    assert corpo["codigo"] == codigo


@cache
def _tabela(caminho: Path) -> list[dict[str, Any]]:
    return pq.read_table(caminho).to_pylist()  # type: ignore[no-any-return]


def _limiares(release: Release, dataset_id: str, recorte: str, ano: int) -> list[tuple[float, float]]:
    """Caminho independente do Release: as linhas de limite_superior, sem as linhas-máximo da RFB."""
    return sorted(
        (linha["percentil_sup"], linha["valor"])
        for linha in _tabela(release.pasta / "distribuicoes.parquet")
        if linha["dataset_id"] == dataset_id
        and linha["recorte_geo"] == recorte
        and linha["ano_ref"] == ano
        and linha["estatistica"] == "limite_superior"
        and linha["outro_recorte"] not in ("centil_rfb_100", "centil_rfb_110", "centil_rfb_120")
    )


def _p50_7526(release: Release, recorte: str, ano: int) -> float:
    (valor,) = [
        linha["valor"]
        for linha in _tabela(release.pasta / "sidra_7526.parquet")
        if linha["recorte_geo"] == recorte and linha["ano"] == ano and linha["percentil"] == 50.0
    ]
    return float(valor)


def _log(valor: float, limiares: list[tuple[float, float]]) -> float:
    for (p0, v0), (p1, v1) in pairwise(limiares):
        if v0 < valor < v1:
            return p0 + (p1 - p0) * (math.log(valor) - math.log(v0)) / (math.log(v1) - math.log(v0))
    raise AssertionError("valor fora do intervalo interior")


# --- GET: limiar ano a ano ---------------------------------------------------------------------------


def test_get_br_populacao_pc_p50_nominal_e_a_precos_de_2025(cliente: TestClient, release: Release) -> None:
    corpo = _get(cliente, "br_populacao_pc", uf="ce")
    assert (
        corpo["camada"] == "br_populacao_pc"
        and corpo["metrica"] == "p50"
        and corpo["rotulo_metrica"] == "P50"
    )
    brasil, ceara = corpo["series"]
    assert (brasil["rotulo"], ceara["rotulo"]) == ("Brasil", "Ceará")
    assert brasil["base_preco_real"] == "precos_medios_2025"
    assert [p["ano"] for p in brasil["pontos"]] == list(range(2012, 2026))
    indice_2025 = release.indice_ipca_anual(2025)
    assert indice_2025 is not None
    for serie, recorte in ((brasil, "Brasil"), (ceara, "Ceará")):
        for ponto in serie["pontos"]:
            ano = ponto["ano"]
            nominal = dict(_limiares(release, SIDRA, recorte, ano))[50.0]
            assert ponto["valor"] == nominal and ponto["base_preco"] == f"precos_medios_{ano}"
            assert ponto["valor_real"] == pytest.approx(
                nominal * indice_2025 / release.indice_ipca_anual(ano),
                rel=1e-12,  # type: ignore[operator]
            )
            assert ponto["interpolado"] is False and ponto["projecao"] is False
            assert ponto["fonte"]["dataset_id"] == SIDRA and ponto["fonte"]["ano_ref"] == ano
    assert brasil["pontos"][-1]["valor_real"] == brasil["pontos"][-1]["valor"]


def test_get_bens_deflaciona_pelo_ipca_de_dezembro(cliente: TestClient, release: Release) -> None:
    corpo = _get(cliente, "br_patrimonio_fiscal", metrica="p90")
    (serie,) = corpo["series"]
    assert [p["ano"] for p in serie["pontos"]] == list(range(2006, 2022))
    assert serie["base_preco_real"] == "dezembro_2021"
    dez_2021 = release.indice_ipca_mensal(2021, 12)
    assert dez_2021 is not None
    for ponto in serie["pontos"]:
        nominal = dict(_limiares(release, "RFB_BENS_CENTIS_T3", "Brasil", ponto["ano"]))[90.0]
        assert ponto["valor"] == nominal
        assert ponto["valor_real"] == pytest.approx(
            nominal * dez_2021 / release.indice_ipca_mensal(ponto["ano"], 12),
            rel=1e-12,  # type: ignore[operator]
        )


def test_get_eua_renda_ja_em_dolares_constantes(cliente: TestClient, release: Release) -> None:
    corpo = _get(cliente, "eua_renda", metrica="p95")
    (serie,) = corpo["series"]
    assert [p["ano"] for p in serie["pontos"]] == list(range(1967, 2026))
    assert serie["base_preco_real"] == "constante_2025_C-CPI-U"
    ponto = serie["pontos"][0]
    assert (
        ponto["valor"]
        == ponto["valor_real"]
        == dict(_limiares(release, "CENSUS_P60_289_T6", "Estados Unidos", 1967))[95.0]
    )
    assert any("sem deflação pelo IPCA" in a for a in corpo["avisos"])


def test_get_mundo_interpola_e_marca_projecao(cliente: TestClient, release: Release) -> None:
    corpo = _get(cliente, "mundo_bem_estar")
    (serie,) = corpo["series"]
    pontos = {p["ano"]: p for p in serie["pontos"]}
    assert sorted(pontos) == list(range(1990, 2027))
    assert [a for a, p in pontos.items() if p["projecao"]] == [2019, 2025, 2026]
    # mundo_cdf traz o limiar em p: P50 é publicado; P50,05 fica entre 50,0 e 50,1, em log
    linhas = {
        round(linha["percentil"], 1): linha["valor"]
        for linha in _tabela(release.pasta / "mundo_cdf.parquet")
        if linha["ano"] == 2024
    }
    assert pontos[2024]["valor"] == linhas[50.0]
    assert pontos[2024]["interpolado"] is False and pontos[2024]["valor_real"] == pontos[2024]["valor"]
    assert any("resolução da fonte" in a for a in corpo["avisos"])
    (meio,) = _get(cliente, "mundo_bem_estar", metrica="p50.05")["series"]
    v0, v1 = linhas[50.0], linhas[50.1]
    esperado = math.exp(math.log(v0) + 0.5 * (math.log(v1) - math.log(v0)))
    ponto = next(p for p in meio["pontos"] if p["ano"] == 2024)
    assert ponto["valor"] == pytest.approx(esperado, rel=1e-9) and ponto["interpolado"] is True


@pytest.mark.parametrize(
    ("camada", "metrica", "ultimo"),
    [
        ("br_populacao_pc", "p99.5", "P99"),
        ("eua_renda", "p96", "P95"),
        ("mundo_bem_estar", "p99.95", "P99,9"),
        ("br_patrimonio_fiscal", "p100", "P99,99"),
    ],
)
def test_get_metrica_acima_do_ultimo_percentil_publicado_da_422(
    cliente: TestClient, camada: str, metrica: str, ultimo: str
) -> None:
    corpo = _get(cliente, camada, 422, metrica=metrica)
    _formato_de_erro(corpo, "entrada_incompativel")
    assert corpo["camada"] == camada
    assert corpo["detalhe"]["erros"] == [
        {"campo": "query.metrica", "mensagem": f"acima do último percentil publicado nesta camada ({ultimo})"}
    ]


def test_get_ultimo_percentil_publicado_ainda_responde(cliente: TestClient) -> None:
    (serie,) = _get(cliente, "eua_renda", metrica="p95")["series"]
    assert all(p["valor"] is not None for p in serie["pontos"])


@pytest.mark.parametrize(
    ("camada", "params", "campo"),
    [
        ("eua_renda", {"uf": "SP"}, "query.uf"),
        ("br_populacao_pc", {"uf": "ZZ"}, "query.uf"),
        ("br_populacao_pc", {"metrica": "media"}, "query.metrica"),
        ("br_populacao_pc", {"metrica": "p150"}, "query.metrica"),
        ("br_populacao_pc", {"conceito": "RB4"}, "query"),  # desconhecido em /serie: só o caminho do pai
    ],
)
def test_get_parametros_invalidos_dao_422(
    cliente: TestClient, camada: str, params: dict[str, Any], campo: str
) -> None:
    # válido no schema mas não nesta camada → entrada_incompativel; violação do schema → entrada_invalida
    incompativel = (camada, campo) == ("eua_renda", "query.uf")
    corpo = _get(cliente, camada, 422, **params)
    _formato_de_erro(corpo, "entrada_incompativel" if incompativel else "entrada_invalida")
    assert campo in [e["campo"] for e in corpo["detalhe"]["erros"]]


@pytest.mark.parametrize(
    "camada", ["br_irpf", "br_populacao_pessoal", "br_condicional", "eua_patrimonio", "benchmarks"]
)
def test_camada_sem_serie_da_404_nos_dois_metodos(cliente: TestClient, camada: str) -> None:
    for corpo in (
        _get(cliente, camada, 404),
        _post(cliente, camada, {"perfil": {"renda_pessoal_mensal": 1000}}, 404),
    ):
        _formato_de_erro(corpo, "sem_serie")
        assert corpo["camada"] == camada and "série" in corpo["mensagem"]


# --- POST: o perfil em cada ano ----------------------------------------------------------------------


def test_post_br_populacao_pc_ano_a_ano_bate_com_calculo_independente(
    cliente: TestClient, release: Release
) -> None:
    perfil = {"renda_familiar_mensal": 6000, "pessoas_na_familia": 3, "uf": "CE"}
    corpo = _post(cliente, "br_populacao_pc", {"perfil": perfil})
    assert corpo["camada"] == "br_populacao_pc" and corpo["unidade"].startswith("R$/mês por pessoa")
    pontos = corpo["pontos"]
    assert [p["ano"] for p in pontos] == list(range(2012, 2026))
    _, _, hoje = release.ipca_mais_recente()
    for ponto in pontos:
        ano = ponto["ano"]
        brasil, ceara = ponto["itens"]
        assert (brasil["rotulo"], ceara["rotulo"]) == ("Brasil", "Ceará") and ponto["disponivel"] is True
        usado = 2000 * release.indice_ipca_anual(ano) / hoje  # type: ignore[operator]
        for item, recorte in ((brasil, "Brasil"), (ceara, "Ceará")):
            assert item["ano"] == ano and item["fonte"]["ano_ref"] == ano
            assert item["valor_usado"] == pytest.approx(usado, rel=1e-12)
            esperado = _log(usado, _limiares(release, SIDRA, recorte, ano))
            assert item["resultado"]["percentil"] == pytest.approx(esperado, rel=1e-12)


def _diferencas_7526(release: Release, recorte: str) -> dict[int, float]:
    """P50 da 7438 levado a preços médios de 2025 pelo IPCA, contra a 7526: diferença relativa por ano."""
    alvo = release.indice_ipca_anual(2025)
    assert alvo is not None
    return {
        ano: dict(_limiares(release, SIDRA, recorte, ano))[50.0]
        * alvo
        / release.indice_ipca_anual(ano)  # type: ignore[operator]
        / _p50_7526(release, recorte, ano)
        - 1
        for ano in range(2012, 2026)
    }


def test_post_br_populacao_pc_avisa_divergencia_com_a_7526_so_onde_passa_de_2pct(
    cliente: TestClient, release: Release
) -> None:
    ceara = _diferencas_7526(release, "Ceará")
    acima = sorted(a for a, d in ceara.items() if abs(d) > 0.02)
    ano_max = max(ceara, key=lambda a: abs(ceara[a]))
    assert acima and ano_max == 2012  # nos dados reais o Ceará passa de 2% (4,5% em 2012)
    assert max(abs(d) for d in _diferencas_7526(release, "Brasil").values()) < 0.02

    corpo = _post(
        cliente,
        "br_populacao_pc",
        {"perfil": {"renda_familiar_mensal": 3000, "pessoas_na_familia": 2, "uf": "CE"}},
    )
    (aviso,) = [a for a in corpo["avisos"] if "7526" in a]
    assert aviso.startswith("Ceará:")
    assert ", ".join(map(str, acima)) in aviso
    maxima = f"{abs(ceara[ano_max]) * 100:.1f}".replace(".", ",")
    assert f"{maxima}% em {ano_max}" in aviso

    so_brasil = _post(
        cliente, "br_populacao_pc", {"perfil": {"renda_familiar_mensal": 3000, "pessoas_na_familia": 2}}
    )
    assert not [a for a in so_brasil["avisos"] if "7526" in a]


def test_post_bens_ano_a_ano_em_dezembro(cliente: TestClient, release: Release) -> None:
    corpo = _post(cliente, "br_patrimonio_fiscal", {"perfil": {"bens": 500000}})
    assert [p["ano"] for p in corpo["pontos"]] == list(range(2006, 2022))
    _, _, hoje = release.ipca_mais_recente()
    for ponto in corpo["pontos"]:
        com_bens, todos = ponto["itens"]
        usado = 500000 * release.indice_ipca_mensal(ponto["ano"], 12) / hoje  # type: ignore[operator]
        assert com_bens["valor_usado"] == pytest.approx(usado, rel=1e-12)
        assert com_bens["resultado"]["disponivel"] and todos["resultado"]["disponivel"]
        assert f"dado de {ponto['ano']}, valor fiscal declarado" in ponto["avisos"]


def test_post_eua_renda_em_dolares_constantes(cliente: TestClient) -> None:
    corpo = _post(cliente, "eua_renda", {"perfil": {"renda_familiar_mensal": 20000}})
    pontos = corpo["pontos"]
    assert [p["ano"] for p in pontos] == list(range(1967, 2026))
    usados = {p["itens"][0]["valor_usado"] for p in pontos}
    assert len(usados) == 1  # todos os anos em dólares de 2025: o mesmo valor convertido
    percentis = [p["itens"][0]["resultado"]["percentil"] for p in pontos]
    assert all(p is not None for p in percentis) and percentis[0] != percentis[-1]


def test_post_mundo_ano_a_ano_marca_projecao(cliente: TestClient) -> None:
    corpo = _post(
        cliente, "mundo_bem_estar", {"perfil": {"renda_familiar_mensal": 4000, "pessoas_na_familia": 4}}
    )
    pontos = {p["ano"]: p for p in corpo["pontos"]}
    assert sorted(pontos) == list(range(1990, 2027))
    assert [a for a, p in pontos.items() if p["projecao"]] == [2019, 2025, 2026]
    mundo = pontos[2025]["itens"][0]
    assert mundo["rotulo"] == "mundo" and mundo["ano"] == 2025 and mundo["resultado"]["disponivel"]
    assert any("projeção" in a for a in pontos[2025]["avisos"])
    assert pontos[2025]["itens"][1]["resultado"]["disponivel"] is False  # o PIP do Brasil vai até 2024


def test_post_rejeita_ano_e_entrada_faltando_sem_ecoar_valores(cliente: TestClient) -> None:
    corpo = _post(
        cliente,
        "br_populacao_pc",
        {"perfil": {"renda_familiar_mensal": 76543.21, "pessoas_na_familia": 3}, "filtros": {"ano": 2020}},
        422,
    )
    _formato_de_erro(corpo, "entrada_invalida")
    # filtros.ano é recusado já pelo schema (FiltrosSerie), antes das regras da camada
    assert {e["campo"] for e in corpo["detalhe"]["erros"]} == {"filtros.ano"}
    assert "76543" not in str(corpo)
    corpo = _post(cliente, "br_populacao_pc", {"perfil": {"renda_familiar_mensal": 76543.21}}, 422)
    assert {e["campo"] for e in corpo["detalhe"]["erros"]} == {"perfil.pessoas_na_familia"}
    assert "76543" not in str(corpo)


def test_post_ano_que_falha_vira_ponto_indisponivel_dentro_do_200(
    cliente: TestClient, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    original = next(c for c in validacao.camadas() if c.id == "br_populacao_pc")

    def calcular(perfil: Any, filtros: Any, dados: Any) -> Any:
        if filtros.ano == 2020:
            raise RuntimeError("renda 31415.9 vazou")
        return original.calcular(perfil, filtros, dados)

    monkeypatch.setattr(validacao, "camadas", lambda: (replace(original, calcular=calcular),))
    corpo = {"perfil": {"renda_familiar_mensal": 31415.9, "pessoas_na_familia": 2}}
    pontos = {p["ano"]: p for p in _post(cliente, "br_populacao_pc", corpo)["pontos"]}
    falho = pontos.pop(2020)
    assert falho["disponivel"] is False and falho["motivo"] == "erro interno na camada"
    assert falho["itens"] == [] and falho["projecao"] is False
    assert pontos and all(p["disponivel"] for p in pontos.values())
    assert "31415" not in caplog.text and "RuntimeError" in caplog.text


# ---------- rastreabilidade: as fontes das conversões usadas ----------

IPCA, PTAX, PPC, SIDRA_7526 = "BCB_SGS_433", "BCB_SGS_3694", "WB_WDI_PA_NUS_PRVT_PP", "IBGE_SIDRA_7526"


def _auxiliares(corpo: Any) -> list[str]:
    for fonte in corpo["fontes_auxiliares"]:
        assert set(fonte) == {"dataset_id", "ano_ref", "fonte", "url", "localizacao"}
        assert all(fonte.values()), fonte
    return [f["dataset_id"] for f in corpo["fontes_auxiliares"]]


def test_get_serie_traz_o_ipca_quando_deflaciona(cliente: TestClient, release: Release) -> None:
    corpo = _get(cliente, "br_populacao_pc")
    assert _auxiliares(corpo) == [IPCA]
    (ipca,) = corpo["fontes_auxiliares"]
    urls = {linha["url"] for linha in _tabela(release.pasta / "ipca_indice.parquet")}
    assert urls == {ipca["url"]}
    assert _auxiliares(_get(cliente, "br_patrimonio_fiscal")) == [IPCA]
    for camada in ("eua_renda", "mundo_bem_estar"):  # já publicadas a preços constantes
        assert _auxiliares(_get(cliente, camada)) == [], camada


def test_post_serie_traz_ipca_e_a_7526_so_com_o_aviso(cliente: TestClient) -> None:
    perfil = {"renda_familiar_mensal": 3000, "pessoas_na_familia": 2}
    com_aviso = _post(cliente, "br_populacao_pc", {"perfil": {**perfil, "uf": "CE"}})
    assert any("7526" in a for a in com_aviso["avisos"])
    assert _auxiliares(com_aviso) == [IPCA, SIDRA_7526]
    (sidra,) = [f for f in com_aviso["fontes_auxiliares"] if f["dataset_id"] == SIDRA_7526]
    assert "Ceará" in sidra["localizacao"]
    assert _auxiliares(_post(cliente, "br_populacao_pc", {"perfil": perfil})) == [IPCA]


def test_post_serie_traz_ppc_ou_ptax_conforme_a_conversao(cliente: TestClient) -> None:
    perfil = {"renda_familiar_mensal": 20000, "pessoas_na_familia": 2}
    assert _auxiliares(_post(cliente, "eua_renda", {"perfil": perfil})) == [IPCA, PPC]
    cambio = {"perfil": perfil, "filtros": {"conversao_eua": "cambio"}}
    assert _auxiliares(_post(cliente, "eua_renda", cambio)) == [IPCA, PTAX]
    assert _auxiliares(_post(cliente, "mundo_bem_estar", {"perfil": perfil})) == [IPCA, PPC]
    assert _auxiliares(_post(cliente, "br_patrimonio_fiscal", {"perfil": {"bens": 1000}})) == [IPCA]
