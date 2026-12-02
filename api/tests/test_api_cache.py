"""ETag forte, If-None-Match → 304 e Cache-Control: GET públicos cacheáveis, POST e /saude nunca."""

import copy

from fastapi.testclient import TestClient

from app.main import create_app
from app.services.release import Release

DIST = "/api/v1/distribuicoes/br_irpf"
PUBLICO = "public, max-age=3600"


def test_etag_forte_e_estavel_entre_chamadas(cliente: TestClient) -> None:
    a, b = cliente.get(DIST), cliente.get(DIST)
    assert a.status_code == b.status_code == 200
    etag = a.headers["etag"]
    assert etag == b.headers["etag"]
    assert etag.startswith('"') and etag.endswith('"') and not etag.startswith("W/")
    assert a.headers["cache-control"] == PUBLICO


def test_if_none_match_devolve_304_sem_corpo(cliente: TestClient) -> None:
    etag = cliente.get(DIST).headers["etag"]
    for cabecalho in (etag, f'"outro", {etag}', f"W/{etag}", "*"):
        r = cliente.get(DIST, headers={"If-None-Match": cabecalho})
        assert r.status_code == 304, cabecalho
        assert r.content == b""
        assert r.headers["etag"] == etag and r.headers["cache-control"] == PUBLICO
    assert cliente.get(DIST, headers={"If-None-Match": '"outro"'}).status_code == 200


def test_etag_muda_com_os_parametros_e_nao_com_a_ordem(cliente: TestClient) -> None:
    base = cliente.get(DIST).headers["etag"]
    com_pontos = cliente.get(DIST, params={"pontos": 50}).headers["etag"]
    assert com_pontos != base
    ab = cliente.get(f"{DIST}?pontos=50&uf=SP").headers["etag"]
    ba = cliente.get(f"{DIST}?uf=SP&pontos=50").headers["etag"]
    assert ab == ba != com_pontos
    assert cliente.get("/api/v1/distribuicoes/br_populacao_pc").headers["etag"] != base


def test_etag_muda_com_a_versao_do_release(cliente: TestClient, release: Release) -> None:
    outro = copy.copy(release)
    outro.versao = "outra-versao"
    with TestClient(create_app(outro)) as c:
        r = c.get(DIST, headers={"If-None-Match": cliente.get(DIST).headers["etag"]})
    assert r.status_code == 200
    assert r.headers["etag"] != cliente.get(DIST).headers["etag"]


def test_todos_os_get_publicos_sao_cacheaveis(cliente: TestClient) -> None:
    for caminho in (
        "/api/v1/concentracao/br_irpf",
        "/api/v1/metadados/fontes",
        "/api/v1/metadados/release",
        "/api/v1/metadados/camadas",
    ):
        r = cliente.get(caminho)
        assert r.status_code == 200 and r.headers["etag"] and r.headers["cache-control"] == PUBLICO, caminho


def test_erros_nao_levam_etag(cliente: TestClient) -> None:
    for r in (cliente.get("/api/v1/distribuicoes/nao_existe"), cliente.get(DIST, params={"pontos": 1})):
        assert r.status_code in (404, 422)
        assert "etag" not in r.headers
        assert r.headers.get("cache-control") != PUBLICO


def test_saude_e_post_nunca_sao_cacheados(cliente: TestClient) -> None:
    saude = cliente.get("/api/v1/saude")
    assert saude.headers["cache-control"] == "no-store" and "etag" not in saude.headers
    for corpo in ({"perfil": {"renda_pessoal_mensal": 1000}}, {"perfil": {"renda_pessoal_mensal": -1}}):
        r = cliente.post("/api/v1/posicao", json=corpo)
        assert r.headers["cache-control"] == "no-store" and "etag" not in r.headers
