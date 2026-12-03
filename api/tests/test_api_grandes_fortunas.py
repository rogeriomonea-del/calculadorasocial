"""GET /grandes-fortunas e POST /grandes-fortunas/comparacao: cada número existe no parquet da lista."""

import json
import logging
from typing import Any

import pyarrow.parquet as pq
import pytest
from fastapi.testclient import TestClient

from app.config import Config
from app.main import create_app
from app.services.release import Release

URL = "/api/v1/grandes-fortunas"
POST = f"{URL}/comparacao"
CODIGOS = [
    "patrimonio_vs_menor_brasil",
    "patrimonio_vs_maior_brasil",
    "patrimonio_vs_maior_mundo",
    "anos_de_renda_para_1bi",
    "anos_de_renda_para_maior_brasil",
    "distancia_para_o_corte",
]
REFERENCIA = {"renda_pessoal_mensal": 6000, "bens": 800000, "dividas": 100000}


def _lista(release: Release) -> list[dict[str, Any]]:
    linhas = pq.read_table(release.pasta / "bilionarios.parquet").to_pylist()
    return sorted(linhas, key=lambda r: r["rank"])


def _taxa(release: Release) -> float:
    taxa = release.cambio_anual(2025)  # 2026 não existe na série: o ano mais próximo
    assert taxa is not None
    return taxa


def _itens(cliente: TestClient, perfil: dict[str, Any]) -> tuple[dict[str, Any], dict[str, dict[str, Any]]]:
    r = cliente.post(POST, json={"perfil": perfil})
    assert r.status_code == 200, r.text
    corpo = r.json()
    assert [i["codigo"] for i in corpo["itens"]] == CODIGOS
    return corpo, {i["codigo"]: i for i in corpo["itens"]}


@pytest.fixture(scope="module")
def corpo(cliente: TestClient) -> Any:
    r = cliente.get(URL)
    assert r.status_code == 200, r.text
    return r.json()


def test_get_campos_e_contagens_contra_o_parquet(corpo: Any, release: Release) -> None:
    lista = _lista(release)
    br = [r for r in lista if r["pais"] == "Brazil"]
    assert set(corpo) == {"mundo", "brasil", "data_corte", "fonte", "avisos"}
    assert set(corpo["mundo"]) == {"total_pessoas", "patrimonio_total_usd", "corte_minimo_usd", "top"}
    assert set(corpo["brasil"]) == {"total_pessoas", "patrimonio_total_usd", "top", "menor_usd"}
    assert corpo["mundo"]["total_pessoas"] == len(lista) == 3428
    assert corpo["brasil"]["total_pessoas"] == len(br) == 70
    assert corpo["mundo"]["patrimonio_total_usd"] == pytest.approx(sum(r["patrimonio_usd"] for r in lista))
    assert corpo["brasil"]["patrimonio_total_usd"] == pytest.approx(sum(r["patrimonio_usd"] for r in br))
    assert corpo["mundo"]["corte_minimo_usd"] == min(r["patrimonio_usd"] for r in lista)
    assert corpo["brasil"]["menor_usd"] == min(r["patrimonio_usd"] for r in br)
    assert len(corpo["mundo"]["top"]) == 10
    assert len(corpo["brasil"]["top"]) == 70
    for chave, esperado in (("mundo", lista[:10]), ("brasil", br)):
        for p, r in zip(corpo[chave]["top"], esperado, strict=True):
            assert set(p) == {"rank", "nome", "patrimonio_usd", "origem_da_fortuna", "pais"}
            assert (p["rank"], p["nome"], p["patrimonio_usd"], p["pais"]) == (
                r["rank"],
                r["nome"],
                r["patrimonio_usd"],
                r["pais"],
            )
    tops = [p["patrimonio_usd"] for p in corpo["mundo"]["top"]]
    assert tops == sorted(tops, reverse=True)


def test_get_rastreabilidade_e_avisos(corpo: Any, release: Release) -> None:
    primeira = _lista(release)[0]
    assert corpo["data_corte"] == primeira["data_corte"] == "2026-03-10"
    assert corpo["fonte"] == {
        "id": primeira["dataset_id"],
        "titulo": "Forbes, World's Billionaires 2026 (lista anual de bilionários)",
        "url": primeira["url"],
        "ano": 2026,
        "acesso": "2026-12-03",
    }
    texto = " ".join(corpo["avisos"])
    assert "ESTIMATIVA" in texto and "acima de US$ 1 bilhão" in texto and "nacionalidade" in texto


def test_get_cache_etag(cliente: TestClient) -> None:
    r = cliente.get(URL)
    assert "ETag" in r.headers and "public" in r.headers["Cache-Control"]
    assert cliente.get(URL, headers={"If-None-Match": r.headers["ETag"]}).status_code == 304


def test_post_perfil_de_referencia(cliente: TestClient, release: Release) -> None:
    lista = _lista(release)
    br = [r for r in lista if r["pais"] == "Brazil"]
    taxa = _taxa(release)
    liquido_usd = (800000 - 100000) / taxa
    corpo, it = _itens(cliente, REFERENCIA)
    assert corpo["conversao"]["taxa"] == taxa
    assert corpo["conversao"]["data"].startswith("2025")
    assert "SGS 3694" in corpo["conversao"]["fonte"]
    assert corpo["data_corte"] == "2026-03-10"
    assert any("estimado" in a for a in corpo["avisos"])
    ultimo = min(br, key=lambda r: r["patrimonio_usd"])
    esperado = {
        "patrimonio_vs_menor_brasil": ultimo["patrimonio_usd"] / liquido_usd,
        "patrimonio_vs_maior_brasil": br[0]["patrimonio_usd"] / liquido_usd,
        "patrimonio_vs_maior_mundo": lista[0]["patrimonio_usd"] / liquido_usd,
        "anos_de_renda_para_1bi": 1e9 * taxa / (6000 * 12),
        "anos_de_renda_para_maior_brasil": br[0]["patrimonio_usd"] * taxa / (6000 * 12),
    }
    for codigo, valor in esperado.items():
        assert it[codigo]["disponivel"] is True
        assert it[codigo]["valor"] == pytest.approx(valor), codigo
        assert it[codigo]["motivo"] is None
        assert it[codigo]["explicacao"] and it[codigo]["referencia"]
        assert any("estimado" in a for a in it[codigo]["avisos"])
    assert it["patrimonio_vs_maior_mundo"]["unidade"] == "vezes"
    assert it["anos_de_renda_para_1bi"]["unidade"] == "anos"
    assert it["patrimonio_vs_maior_mundo"]["referencia"]["nome"] == lista[0]["nome"]
    assert it["patrimonio_vs_maior_brasil"]["referencia"]["nome"] == br[0]["nome"]
    assert it["patrimonio_vs_menor_brasil"]["referencia"]["patrimonio_usd"] == ultimo["patrimonio_usd"]
    assert "Elon Musk" in it["patrimonio_vs_maior_mundo"]["explicacao"]
    assert "R$ 700.000" in it["patrimonio_vs_maior_mundo"]["explicacao"]
    corte = min(r["patrimonio_usd"] for r in lista)
    d = it["distancia_para_o_corte"]
    assert d["unidade"] == "R$"
    assert d["valor"] == pytest.approx(corte * taxa - 700000)
    assert d["complemento"]["valor"] == pytest.approx(corte / liquido_usd)
    assert d["referencia"]["patrimonio_usd"] == corte


def test_post_renda_alta(cliente: TestClient, release: Release) -> None:
    taxa = _taxa(release)
    lista = _lista(release)
    _, it = _itens(cliente, {"renda_pessoal_mensal": 300000, "bens": 80000000})
    assert it["patrimonio_vs_maior_mundo"]["valor"] == pytest.approx(
        lista[0]["patrimonio_usd"] / (80e6 / taxa)
    )
    assert it["anos_de_renda_para_1bi"]["valor"] == pytest.approx(1e9 * taxa / 3_600_000)
    assert it["distancia_para_o_corte"]["valor"] == pytest.approx(1e9 * taxa - 80e6)


def test_post_acima_do_corte_nao_posiciona(cliente: TestClient) -> None:
    _, it = _itens(cliente, {"bens": 80_000_000_000})
    d = it["distancia_para_o_corte"]
    assert d["valor"] == 0
    assert d["complemento"]["valor"] < 1
    maior = it["patrimonio_vs_menor_brasil"]
    assert maior["valor"] < 1 and "maior" in maior["explicacao"]
    assert "percentil" not in json.dumps(it)


def test_post_perfil_vazio_tudo_indisponivel_com_motivo(cliente: TestClient) -> None:
    corpo, it = _itens(cliente, {})
    for codigo in CODIGOS:
        i = it[codigo]
        assert i["disponivel"] is False and i["motivo"]
        assert i["valor"] is None and i["explicacao"] is None and i["referencia"] is None
    assert "bens" in it["patrimonio_vs_maior_mundo"]["motivo"]
    assert "renda_pessoal_mensal" in it["anos_de_renda_para_1bi"]["motivo"]
    assert corpo["conversao"] is not None


def test_post_dados_parciais(cliente: TestClient) -> None:
    _, so_renda = _itens(cliente, {"renda_pessoal_mensal": 5000})
    assert so_renda["anos_de_renda_para_1bi"]["disponivel"] is True
    assert so_renda["patrimonio_vs_maior_mundo"]["disponivel"] is False
    _, so_bens = _itens(cliente, {"bens": 100000})
    assert so_bens["patrimonio_vs_maior_mundo"]["disponivel"] is True
    assert so_bens["anos_de_renda_para_1bi"]["disponivel"] is False
    _, negativo = _itens(cliente, {"bens": 100000, "dividas": 150000, "renda_pessoal_mensal": 0})
    assert negativo["patrimonio_vs_maior_mundo"]["disponivel"] is False
    assert "não é positivo" in negativo["distancia_para_o_corte"]["motivo"]
    assert negativo["anos_de_renda_para_1bi"]["disponivel"] is False


def test_post_sem_cache_e_corpo_invalido(cliente: TestClient) -> None:
    r = cliente.post(POST, json={"perfil": REFERENCIA})
    assert r.headers["Cache-Control"] == "no-store" and "ETag" not in r.headers
    assert cliente.post(POST, json={"perfil": {"bens": -1}}).status_code == 422
    assert cliente.post(POST, json={"perfil": {}, "extra": 1}).status_code == 422


def test_log_nao_contem_valores_do_perfil(release: Release, caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.DEBUG)
    perfil = {"renda_pessoal_mensal": 7654321.12, "bens": 98765432.1, "dividas": 1357913.5}
    with TestClient(create_app(release, Config(rate_limit=0))) as c:
        assert c.post(POST, json={"perfil": perfil}).status_code == 200
        assert c.post(POST, json={"perfil": {**perfil, "bens": -98765432.1}}).status_code == 422
    servidor = [r for r in caplog.records if not r.name.startswith(("httpx", "httpcore"))]
    texto = "\n".join(f"{r.name} {r.getMessage()} {r.args!r}" for r in servidor)
    assert any(r.name == "app.acesso" for r in caplog.records)
    for marcado in ("7654321", "98765432", "1357913", "?"):
        assert marcado not in texto, marcado
