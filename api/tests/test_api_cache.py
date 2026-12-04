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


# ---------- ETag dos parâmetros validados e normalizados, não da query crua ----------


def _etag(cliente: TestClient, url: str) -> str:
    r = cliente.get(url)
    assert r.status_code == 200, r.text
    return str(r.headers["etag"])


def test_etag_igual_para_parametros_equivalentes(cliente: TestClient) -> None:
    equivalentes = [
        ("/api/v1/distribuicoes/br_irpf?uf=sp", "/api/v1/distribuicoes/br_irpf?uf=SP"),
        ("/api/v1/distribuicoes/br_irpf?pontos=200", "/api/v1/distribuicoes/br_irpf"),
        ("/api/v1/distribuicoes/br_irpf?conceito=RB4", "/api/v1/distribuicoes/br_irpf"),
        ("/api/v1/concentracao/br_irpf?conceito=RB4", "/api/v1/concentracao/br_irpf"),
        ("/api/v1/mapa/br_populacao_pc?metrica=p50", "/api/v1/mapa/br_populacao_pc"),
        ("/api/v1/mapa/br_populacao_pc?metrica=p90.0", "/api/v1/mapa/br_populacao_pc?metrica=p90"),
        ("/api/v1/mapa/br_irpf?conceito=RB4", "/api/v1/mapa/br_irpf"),
        ("/api/v1/mapa/mundo_bem_estar?metrica=media_bin_p50", "/api/v1/mapa/mundo_bem_estar"),
        ("/api/v1/serie/br_populacao_pc?metrica=p50&uf=sp", "/api/v1/serie/br_populacao_pc?uf=SP"),
        ("/api/v1/serie/eua_renda?metrica=p90.00", "/api/v1/serie/eua_renda?metrica=p90"),
    ]
    for a, b in equivalentes:
        ra, rb = cliente.get(a), cliente.get(b)
        assert ra.status_code == rb.status_code == 200, (a, b)
        assert ra.headers["etag"] == rb.headers["etag"], (a, b)
        assert ra.json() == rb.json(), (a, b)  # o mesmo ETag sempre corresponde ao mesmo corpo


def test_etag_ainda_muda_quando_o_resultado_muda(cliente: TestClient) -> None:
    assert _etag(cliente, f"{DIST}?uf=SP") != _etag(cliente, f"{DIST}?uf=RJ")
    assert _etag(cliente, f"{DIST}?conceito=RB1") != _etag(cliente, DIST)
    assert _etag(cliente, "/api/v1/mapa/br_populacao_pc?metrica=p90") != _etag(
        cliente, "/api/v1/mapa/br_populacao_pc"
    )


def test_parametro_de_query_repetido_da_422_no_formato_unico(cliente: TestClient) -> None:
    for url in (
        "/api/v1/distribuicoes/br_irpf?ano=2015&ano=2024",
        "/api/v1/concentracao/br_irpf?conceito=RB1&conceito=RB4",
        "/api/v1/mapa/br_populacao_pc?metrica=p50&metrica=p90",
        "/api/v1/serie/br_populacao_pc?uf=SP&uf=RJ",
    ):
        r = cliente.get(url)
        assert r.status_code == 422, url
        corpo = r.json()
        assert set(corpo) == {"codigo", "mensagem", "detalhe", "camada"}
        assert corpo["codigo"] == "entrada_invalida"
        (erro,) = corpo["detalhe"]["erros"]
        assert erro["mensagem"] == "parâmetro repetido"
        assert erro["campo"].startswith("query.")
        assert "etag" not in r.headers
