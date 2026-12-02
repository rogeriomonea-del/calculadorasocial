"""GET e POST /api/v1/mapa/{camada}: limiar por UF ou país (público) e a posição do perfil em cada UF."""

import json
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
from app.services import mapas
from app.services.release import Release

URL = "/api/v1/mapa"
PUBLICO = "public, max-age=3600"


def _get(cliente: TestClient, camada: str, status: int = 200, **params: Any) -> Any:
    r = cliente.get(f"{URL}/{camada}", params=params)
    assert r.status_code == status, r.text
    if status == 200:
        assert r.headers["etag"].startswith('"') and r.headers["cache-control"] == PUBLICO
    return r.json()


def _post(cliente: TestClient, camada: str, corpo: dict[str, Any], status: int = 200) -> Any:
    r = cliente.post(f"{URL}/{camada}", json=corpo)
    assert r.status_code == status, r.text
    assert r.headers["cache-control"] == "no-store"
    assert "etag" not in r.headers
    return r.json()


def _formato_de_erro(corpo: Any, codigo: str) -> None:
    assert set(corpo) == {"codigo", "mensagem", "detalhe", "camada"}
    assert corpo["codigo"] == codigo


@cache
def _tabela(caminho: Path) -> list[dict[str, Any]]:
    return pq.read_table(caminho).to_pylist()  # type: ignore[no-any-return]


def _limiar_no_parquet(release: Release, dataset_id: str, recorte: str, ano: int, p: float) -> float:
    """Caminho independente do Release: a linha de limite_superior da planilha (sem recorte de idade/sexo)."""
    (valor,) = [
        linha["valor"]
        for linha in _tabela(release.pasta / "distribuicoes.parquet")
        if linha["dataset_id"] == dataset_id
        and linha["recorte_geo"] == recorte
        and linha["ano_ref"] == ano
        and linha["estatistica"] == "limite_superior"
        and linha["percentil_sup"] == p
        and (linha["faixa_idade"] or "total") == "total"
        and (linha["sexo"] or "total") == "total"
    ]
    return float(valor)


def _pais_no_parquet(release: Release, codigo: str, ano: int) -> dict[str, Any]:
    (linha,) = [
        linha
        for linha in _tabela(release.pasta / "mundo_paises.parquet")
        if linha["code"] == codigo and linha["ano"] == ano
    ]
    return linha


# --- GET: dados públicos -----------------------------------------------------------------------------


def test_get_br_populacao_pc_p50_por_uf_no_ano_mais_recente(cliente: TestClient, release: Release) -> None:
    corpo = _get(cliente, "br_populacao_pc")
    assert corpo["camada"] == "br_populacao_pc" and corpo["nivel"] == "uf"
    assert corpo["metrica"] == "p50" and corpo["rotulo_metrica"] == "P50"
    assert corpo["ano"] == 2025
    assert corpo["unidade"] == "R$/mês por pessoa (rendimento domiciliar per capita)"
    assert corpo["moeda"] == "BRL" and corpo["base_preco"] == "precos_medios_2025"
    itens = corpo["itens"]
    assert len(itens) == 27 and [i["codigo"] for i in itens] == sorted(i["codigo"] for i in itens)
    sp = next(i for i in itens if i["sigla"] == "SP")
    assert (sp["codigo"], sp["nome"], sp["disponivel"], sp["motivo"]) == ("35", "São Paulo", True, None)
    assert sp["valor"] == _limiar_no_parquet(release, "IBGE_SIDRA_7438", "São Paulo", 2025, 50.0)
    assert sp["fonte"]["dataset_id"] == "IBGE_SIDRA_7438" and "São Paulo 2025" in sp["fonte"]["localizacao"]
    assert corpo["fonte"]["dataset_id"] == "IBGE_SIDRA_7438" and corpo["fonte"]["ano_ref"] == 2025
    assert all(i["disponivel"] for i in itens)


def test_get_br_populacao_pc_em_outro_ano_e_percentil(cliente: TestClient, release: Release) -> None:
    corpo = _get(cliente, "br_populacao_pc", metrica="p90", ano=2012)
    ba = next(i for i in corpo["itens"] if i["sigla"] == "BA")
    assert corpo["ano"] == 2012 and corpo["base_preco"] == "precos_medios_2012"
    assert ba["valor"] == _limiar_no_parquet(release, "IBGE_SIDRA_7438", "Bahia", 2012, 90.0)


def test_get_br_irpf_rb4_por_uf_aceita_percentis_do_topo(cliente: TestClient, release: Release) -> None:
    for conceito in ({}, {"conceito": "RB4"}):
        corpo = _get(cliente, "br_irpf", metrica="p99.9", **conceito)
        assert corpo["ano"] == 2024 and corpo["rotulo_metrica"] == "P99,9"
        rj = next(i for i in corpo["itens"] if i["sigla"] == "RJ")
        assert rj["valor"] == _limiar_no_parquet(release, "RFB_CENTIS_AC2024_RB4_UF", "RJ", 2024, 99.9)
        assert rj["fonte"]["dataset_id"] == "RFB_CENTIS_AC2024_RB4_UF"


def test_get_br_populacao_pessoal(cliente: TestClient, release: Release) -> None:
    corpo = _get(cliente, "br_populacao_pessoal", metrica="p10")
    am = next(i for i in corpo["itens"] if i["sigla"] == "AM")
    assert corpo["ano"] == 2025
    assert am["valor"] == _limiar_no_parquet(release, "IBGE_PNADC_2025_PESSOAL", "Amazonas", 2025, 10.0)


def test_get_mundo_por_pais_com_codigo_da_malha(cliente: TestClient, release: Release) -> None:
    corpo = _get(cliente, "mundo_bem_estar")
    assert corpo["nivel"] == "pais" and corpo["metrica"] == "media_bin_p50"
    assert corpo["ano"] == 2024  # o observado mais recente: 2025 e 2026 são nowcast
    assert corpo["unidade"] == "US$ PPC 2021/dia por pessoa" and corpo["base_preco"] == "PPP_2021"
    assert "média do bin" in corpo["rotulo_metrica"]
    assert any("média do bin nacional" in a for a in corpo["avisos"])
    itens = {i["codigo"]: i for i in corpo["itens"]}
    assert len(itens) == 218
    linha = _pais_no_parquet(release, "BRA", 2024)
    bra = itens["BRA"]
    assert (bra["nome"], bra["sigla"], bra["valor"]) == ("Brazil", None, linha["media_bin_p50"])
    assert bra["fonte"]["localizacao"] == linha["localizacao"]


def test_get_mundo_media_em_ano_de_projecao_avisa(cliente: TestClient, release: Release) -> None:
    corpo = _get(cliente, "mundo_bem_estar", metrica="media", ano=2025)
    assert corpo["ano"] == 2025
    assert any("projeção" in a for a in corpo["avisos"])
    usa = next(i for i in corpo["itens"] if i["codigo"] == "USA")
    assert usa["valor"] == _pais_no_parquet(release, "USA", 2025)["media"]


@pytest.mark.parametrize(
    ("camada", "params", "campo"),
    [
        ("br_populacao_pc", {"metrica": "p51"}, "query.metrica"),  # a SIDRA publica P5, P10, P20 …
        ("br_populacao_pc", {"metrica": "media"}, "query.metrica"),
        ("br_populacao_pc", {"metrica": "x50"}, "query.metrica"),
        ("mundo_bem_estar", {"metrica": "p50"}, "query.metrica"),
        ("br_irpf", {"conceito": "RTB"}, "query.conceito"),
        ("br_populacao_pc", {"conceito": "RB4"}, "query.conceito"),
        ("br_populacao_pc", {"ano": 2999}, "query.ano"),
        ("br_populacao_pc", {"uf": "SP"}, "query"),  # parâmetro desconhecido: só o caminho do pai
    ],
)
def test_get_parametros_invalidos_dao_422(
    cliente: TestClient, camada: str, params: dict[str, Any], campo: str
) -> None:
    # válido no schema mas não nesta camada → entrada_incompativel; violação do schema → entrada_invalida
    invalido = params.get("metrica") == "x50" or campo in ("query.ano", "query")
    corpo = _get(cliente, camada, 422, **params)
    _formato_de_erro(corpo, "entrada_invalida" if invalido else "entrada_incompativel")
    assert campo in [e["campo"] for e in corpo["detalhe"]["erros"]]


def test_get_ano_sem_dados_da_404(cliente: TestClient) -> None:
    corpo = _get(cliente, "br_populacao_pc", 404, ano=2011)
    _formato_de_erro(corpo, "sem_dados")
    assert corpo["camada"] == "br_populacao_pc"


@pytest.mark.parametrize(
    "camada", ["eua_renda", "eua_patrimonio", "br_condicional", "br_patrimonio_fiscal", "benchmarks"]
)
def test_camada_sem_mapa_da_404_nos_dois_metodos(cliente: TestClient, camada: str) -> None:
    for corpo in (
        _get(cliente, camada, 404),
        _post(cliente, camada, {"perfil": {"renda_familiar_mensal": 1000}}, 404),
    ):
        _formato_de_erro(corpo, "sem_mapa")
        assert corpo["camada"] == camada and "mapa" in corpo["mensagem"]


def test_camada_inexistente_da_404(cliente: TestClient) -> None:
    _formato_de_erro(_get(cliente, "nada", 404), "camada_inexistente")


# --- POST: o perfil em cada UF ou país -------------------------------------------------------------


def _percentil_log(valor: float, limiares: list[tuple[float, float]]) -> float:
    """Interpolação em log entre os limiares vizinhos, refeita aqui (o valor cai entre dois limiares)."""
    for (p0, v0), (p1, v1) in pairwise(limiares):
        if v0 < valor < v1:
            return p0 + (p1 - p0) * (math.log(valor) - math.log(v0)) / (math.log(v1) - math.log(v0))
    raise AssertionError("valor fora do intervalo interior")


def test_post_br_populacao_pc_em_cada_uf_bate_com_calculo_independente(
    cliente: TestClient, release: Release
) -> None:
    corpo = _post(
        cliente, "br_populacao_pc", {"perfil": {"renda_familiar_mensal": 6000, "pessoas_na_familia": 3}}
    )
    assert corpo["camada"] == "br_populacao_pc" and corpo["nivel"] == "uf" and corpo["ano"] == 2025
    itens = corpo["itens"]
    assert len(itens) == 27 and all(i["resultado"]["disponivel"] for i in itens)
    _, _, indice = release.ipca_mais_recente()
    esperado = 2000 * release.indice_ipca_anual(2025) / indice  # type: ignore[operator]
    for sigla, nome in (("PI", "Piauí"), ("DF", "Distrito Federal")):
        item = next(i for i in itens if i["sigla"] == sigla)
        assert item["nome"] == item["rotulo"] == nome
        assert item["valor_usado"] == pytest.approx(esperado, rel=1e-12)
        limiares = [
            (p, _limiar_no_parquet(release, "IBGE_SIDRA_7438", nome, 2025, p))
            for p in (5.0, 10.0, 20.0, 30.0, 40.0, 50.0, 60.0, 70.0, 80.0, 90.0, 95.0, 99.0)
        ]
        assert item["resultado"]["percentil"] == pytest.approx(_percentil_log(esperado, limiares), rel=1e-12)
        assert item["fonte"]["dataset_id"] == "IBGE_SIDRA_7438" and nome in item["fonte"]["localizacao"]


def test_post_mapa_e_o_mesmo_item_uf_do_post_posicao(cliente: TestClient) -> None:
    perfil = {"renda_pessoal_mensal": 4321.5}
    mapa = _post(cliente, "br_irpf", {"perfil": perfil})
    for sigla in ("AC", "SP"):
        r = cliente.post("/api/v1/posicao", json={"perfil": {**perfil, "uf": sigla}})
        camada = next(c for c in r.json()["camadas"] if c["camada"] == "br_irpf")
        uf = camada["resultados"][1]
        item = next(i for i in mapa["itens"] if i["sigla"] == sigla)
        assert {k: item[k] for k in uf} == uf


def test_post_br_irpf_so_no_conceito_rb4(cliente: TestClient) -> None:
    corpo = _post(
        cliente,
        "br_irpf",
        {"perfil": {"renda_pessoal_mensal": 98765.43}, "filtros": {"conceito_ir": "RTB"}},
        422,
    )
    _formato_de_erro(corpo, "entrada_incompativel")
    (erro,) = corpo["detalhe"]["erros"]
    assert erro["campo"] == "filtros.conceito_ir" and "RB4" in erro["mensagem"]
    assert "98765" not in str(corpo)


def test_post_sem_entrada_exigida_da_422_sem_ecoar_valores(cliente: TestClient) -> None:
    corpo = _post(cliente, "br_populacao_pc", {"perfil": {"renda_familiar_mensal": 54321.0}}, 422)
    _formato_de_erro(corpo, "entrada_incompativel")
    assert corpo["detalhe"]["erros"] == [
        {"campo": "perfil.pessoas_na_familia", "mensagem": "obrigatório nesta camada"}
    ]
    assert "54321" not in str(corpo)


def test_post_valida_uf_e_ano_contra_o_release(cliente: TestClient) -> None:
    # a UF inexistente já cai no padrão do schema; o teto do ano depende do release e é checado na rota
    corpo = _post(
        cliente, "br_populacao_pessoal", {"perfil": {"renda_pessoal_mensal": 1000, "uf": "ZZ"}}, 422
    )
    assert {e["campo"] for e in corpo["detalhe"]["erros"]} == {"perfil.uf"}
    corpo = _post(
        cliente,
        "br_populacao_pessoal",
        {"perfil": {"renda_pessoal_mensal": 1000}, "filtros": {"ano": 2999}},
        422,
    )
    assert {e["campo"] for e in corpo["detalhe"]["erros"]} == {"filtros.ano"}


def test_post_mundo_faixa_entre_medias_de_bin_por_pais(cliente: TestClient, release: Release) -> None:
    corpo = _post(
        cliente, "mundo_bem_estar", {"perfil": {"renda_familiar_mensal": 10000, "pessoas_na_familia": 3}}
    )
    assert corpo["nivel"] == "pais" and corpo["ano"] == 2024 and len(corpo["itens"]) == 218
    assert any("faixa" in a for a in corpo["avisos"])
    _, _, indice = release.ipca_mais_recente()
    ppc = release.ppc("BRA", 2021)
    assert ppc is not None
    diario = 10000 / 3 * release.indice_ipca_anual(2021) / indice * 12 / 365 / ppc  # type: ignore[operator]
    for codigo in ("BRA", "IND", "USA"):
        linha = _pais_no_parquet(release, codigo, 2024)
        limites = [(0.0, 0.0)] + [(p, linha[f"media_bin_p{p}"]) for p in (10, 25, 50, 75, 90, 99)]
        piso = max(p for p, v in limites if diario >= v)
        teto = min((p for p, v in limites if diario < v), default=100)
        item = next(i for i in corpo["itens"] if i["codigo"] == codigo)
        assert item["valor_usado"] == pytest.approx(diario, rel=1e-12)
        r = item["resultado"]
        assert r["disponivel"] is True and r["percentil"] is None
        assert r["faixa"] == [piso, teto]
        assert "média" in r["rotulo"]
        assert item["fonte"]["localizacao"] == linha["localizacao"] and item["ano"] == 2024
    india = next(i for i in corpo["itens"] if i["codigo"] == "IND")["resultado"]
    assert india["faixa"] == [99, 100] and india["rotulo"] == "acima da média do bin de P99"


def test_post_mundo_em_ano_de_projecao_avisa(cliente: TestClient) -> None:
    corpo = _post(
        cliente,
        "mundo_bem_estar",
        {"perfil": {"renda_familiar_mensal": 900, "pessoas_na_familia": 4}, "filtros": {"ano": 2026}},
    )
    assert corpo["ano"] == 2026 and any("projeção" in a for a in corpo["avisos"])


def test_post_mundo_sem_ipca_da_data_de_referencia_volta_itens_indisponiveis(cliente: TestClient) -> None:
    corpo = _post(
        cliente,
        "mundo_bem_estar",
        {
            "perfil": {"renda_familiar_mensal": 900, "pessoas_na_familia": 4},
            "filtros": {"data_referencia": [2026, 12]},  # o IPCA do release vai até 10/2026
        },
    )
    assert len(corpo["itens"]) == 218
    for item in corpo["itens"]:
        assert item["valor_usado"] is None and item["conversoes"] == []
        assert item["resultado"]["disponivel"] is False
        assert item["resultado"]["motivo"] == "IPCA de 12/2026 indisponível"


# ---------- isolamento: uma UF ou um país que falha não derruba o mapa ----------


def _falhar_quando(monkeypatch: pytest.MonkeyPatch, camada: str, condicao: Any) -> None:
    """Troca a camada registrada (como a rota a encontra) por uma que levanta quando condicao(...)."""
    original = next(c for c in validacao.camadas() if c.id == camada)

    def calcular(perfil: Any, filtros: Any, dados: Any) -> Any:
        if condicao(perfil, filtros):
            raise RuntimeError("renda 31415.9 vazou")
        return original.calcular(perfil, filtros, dados)

    trocada = replace(original, calcular=calcular)
    monkeypatch.setattr(validacao, "camadas", lambda: (trocada,))


def test_post_uf_que_falha_vira_item_indisponivel_dentro_do_200(
    cliente: TestClient, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    _falhar_quando(monkeypatch, "br_populacao_pc", lambda perfil, _: perfil.uf == "BA")
    corpo = {"perfil": {"renda_familiar_mensal": 31415.9, "pessoas_na_familia": 2}}
    itens = {i["sigla"]: i for i in _post(cliente, "br_populacao_pc", corpo)["itens"]}
    assert len(itens) == 27
    ba = itens.pop("BA")
    assert ba["resultado"]["disponivel"] is False
    assert ba["resultado"]["motivo"] == "erro interno na camada"
    assert ba["nome"] == "Bahia" and ba["valor_usado"] is None and ba["fonte"] is None
    assert all(i["resultado"]["disponivel"] for i in itens.values())
    assert "31415" not in caplog.text and "RuntimeError" in caplog.text


def test_post_pais_que_falha_vira_item_indisponivel_dentro_do_200(
    cliente: TestClient, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    original = mapas._faixa

    def faixa(valor: float, pais: Any) -> Any:
        if pais.codigo == "BRA":
            raise RuntimeError(f"valor {valor} vazou")
        return original(valor, pais)

    monkeypatch.setattr(mapas, "_faixa", faixa)
    corpo = {"perfil": {"renda_familiar_mensal": 27182.8, "pessoas_na_familia": 1}}
    itens = {i["codigo"]: i for i in _post(cliente, "mundo_bem_estar", corpo)["itens"]}
    bra = itens.pop("BRA")
    assert bra["resultado"]["disponivel"] is False
    assert bra["resultado"]["motivo"] == "erro interno na camada"
    assert bra["valor_usado"] is None
    assert all(i["resultado"]["disponivel"] for i in itens.values())
    assert "27182" not in caplog.text and "RuntimeError" in caplog.text


# ---------- geometria: país sem geometria na malha não ganha o código como nome ----------


def _malha(release: Release) -> dict[str, str]:
    feicoes = json.loads((release.pasta / "malhas" / "mundo.geojson").read_text(encoding="utf-8"))["features"]
    return {f["properties"]["ISO_A3"]: f["properties"]["NAME"] for f in feicoes}


def test_get_mundo_marca_tem_geometria_e_nome_nulo_sem_ela(cliente: TestClient, release: Release) -> None:
    malha = _malha(release)
    itens = _get(cliente, "mundo_bem_estar")["itens"]
    sem = [i for i in itens if not i["tem_geometria"]]
    assert sem, "o PIP tem países fora da malha de 110 m"
    for item in itens:
        assert item["tem_geometria"] is (item["codigo"] in malha), item["codigo"]
        assert item["nome"] == malha.get(item["codigo"]), item["codigo"]
    assert all(i["nome"] is None for i in sem)
    for uf in _get(cliente, "br_populacao_pc")["itens"]:
        assert uf["tem_geometria"] is None and uf["nome"]


def test_post_mundo_marca_tem_geometria(cliente: TestClient, release: Release) -> None:
    malha = _malha(release)
    corpo = {"perfil": {"renda_familiar_mensal": 3000, "pessoas_na_familia": 2}}
    for item in _post(cliente, "mundo_bem_estar", corpo)["itens"]:
        assert item["tem_geometria"] is (item["codigo"] in malha)
        assert item["nome"] == malha.get(item["codigo"])
        assert item["rotulo"] == (item["nome"] or item["codigo"])
    corpo_uf = {"perfil": {"renda_familiar_mensal": 3000, "pessoas_na_familia": 2}}
    assert all(i["tem_geometria"] is None for i in _post(cliente, "br_populacao_pc", corpo_uf)["itens"])


def test_post_com_ano_sem_dados_da_404_como_o_get(cliente: TestClient) -> None:
    perfil = {"renda_familiar_mensal": 3000, "pessoas_na_familia": 2}
    for camada in ("br_populacao_pc", "mundo_bem_estar"):
        get = _get(cliente, camada, 404, ano=1985 if camada == "mundo_bem_estar" else 2011)
        _formato_de_erro(get, "sem_dados")
    for camada, ano in (("br_populacao_pc", 2011), ("mundo_bem_estar", 1985)):
        corpo = _post(cliente, camada, {"perfil": perfil, "filtros": {"ano": ano}}, 404)
        _formato_de_erro(corpo, "sem_dados")
        assert corpo["camada"] == camada
    assert _post(cliente, "br_populacao_pc", {"perfil": perfil, "filtros": {"ano": 2015}})["ano"] == 2015
