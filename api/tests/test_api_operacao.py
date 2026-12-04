"""Operação: rate limit por IP (janela deslizante), CORS restrito e log de acesso sem query nem corpo."""

import json
import logging
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.config import Config
from app.main import create_app
from app.middleware import JanelaDeslizante
from app.services.release import Release

RELEASE_URL = "/api/v1/metadados/release"
SAUDE = "/api/v1/saude"


class Relogio:
    def __init__(self) -> None:
        self.t = 1000.0

    def __call__(self) -> float:
        return self.t


def _cliente(release: Release, ip: str = "10.0.0.1", **config: Any) -> TestClient:
    return TestClient(create_app(release, Config(**config)), client=(ip, 50000))


# ---------- janela deslizante ----------


def test_janela_deslizante_libera_conforme_os_pedidos_antigos_saem_da_janela() -> None:
    relogio = Relogio()
    janela = JanelaDeslizante(limite=3, janela=60.0, relogio=relogio)
    assert [janela.registrar("a") for _ in range(3)] == [None, None, None]
    espera = janela.registrar("a")
    assert espera == pytest.approx(60.0)
    assert janela.registrar("b") is None  # outra chave tem a própria janela
    relogio.t += 30
    assert janela.registrar("a") == pytest.approx(30.0)  # recusado não ocupa a janela
    relogio.t += 30.001
    assert janela.registrar("a") is None  # os três primeiros saíram
    assert janela.registrar("a") is None
    assert janela.registrar("a") is None
    assert janela.registrar("a") is not None


def test_janela_esquece_chaves_ociosas() -> None:
    relogio = Relogio()
    janela = JanelaDeslizante(limite=2, janela=60.0, relogio=relogio)
    for i in range(100):
        janela.registrar(f"ip{i}")
    relogio.t += 61
    janela.registrar("outro")
    assert janela.chaves() == 1


# ---------- rate limit na API ----------


def test_429_no_formato_unico_com_retry_after(release: Release) -> None:
    with _cliente(release, rate_limit=3) as c:
        assert [c.get(RELEASE_URL).status_code for _ in range(3)] == [200, 200, 200]
        r = c.get(RELEASE_URL)
    assert r.status_code == 429
    assert r.json() == {
        "codigo": "limite_de_requisicoes",
        "mensagem": "muitas requisições; tente de novo em instantes",
        "detalhe": None,
        "camada": None,
    }
    assert 1 <= int(r.headers["retry-after"]) <= 60
    assert r.headers["content-type"] == "application/json"


def test_rate_limit_conta_get_e_post_juntos_e_por_ip(release: Release) -> None:
    app = create_app(release, Config(rate_limit=2))
    with TestClient(app, client=("10.0.0.1", 1)) as a, TestClient(app, client=("10.0.0.2", 1)) as b:
        assert a.get(RELEASE_URL).status_code == 200
        assert a.post("/api/v1/posicao", json={}).status_code == 422
        assert a.get(RELEASE_URL).status_code == 429
        assert b.get(RELEASE_URL).status_code == 200


def test_saude_fica_fora_do_rate_limit(release: Release) -> None:
    with _cliente(release, rate_limit=1) as c:
        assert [c.get(SAUDE).status_code for _ in range(5)] == [200] * 5
        assert c.get(RELEASE_URL).status_code == 200
        assert c.get(RELEASE_URL).status_code == 429


def test_rate_limit_zero_desliga(release: Release) -> None:
    with _cliente(release, rate_limit=0) as c:
        assert {c.get(RELEASE_URL).status_code for _ in range(30)} == {200}


def test_x_forwarded_for_ignorado_sem_trust_proxy(release: Release) -> None:
    with _cliente(release, rate_limit=1) as c:
        assert c.get(RELEASE_URL, headers={"X-Forwarded-For": "1.1.1.1"}).status_code == 200
        assert c.get(RELEASE_URL, headers={"X-Forwarded-For": "2.2.2.2"}).status_code == 429


def test_x_forwarded_for_com_trust_proxy_usa_o_ip_que_o_proxy_viu(release: Release) -> None:
    with _cliente(release, rate_limit=1, trust_proxy=True) as c:
        assert c.get(RELEASE_URL, headers={"X-Forwarded-For": "1.1.1.1"}).status_code == 200
        assert c.get(RELEASE_URL, headers={"X-Forwarded-For": "2.2.2.2"}).status_code == 200
        # o cliente pode forjar a parte esquerda; vale o último salto, o que o proxy acrescentou
        assert c.get(RELEASE_URL, headers={"X-Forwarded-For": "9.9.9.9, 1.1.1.1"}).status_code == 429
        assert c.get(RELEASE_URL).status_code == 200  # sem o cabeçalho, vale o IP da conexão


def test_x_forwarded_for_em_varias_linhas_vale_o_ultimo_salto_da_ultima(release: Release) -> None:
    """O cliente pode mandar a própria linha de X-Forwarded-For; o proxy acrescenta outra (ou junta tudo)."""
    with _cliente(release, rate_limit=1, trust_proxy=True) as c:
        forjado = ("X-Forwarded-For", "1.1.1.1")
        assert c.get(RELEASE_URL, headers=[forjado, ("X-Forwarded-For", "9.9.9.9")]).status_code == 200
        # mesma primeira linha forjada, outro cliente real: não divide a cota com o anterior
        assert c.get(RELEASE_URL, headers=[forjado, ("X-Forwarded-For", "8.8.8.8")]).status_code == 200
        assert c.get(RELEASE_URL, headers=[("X-Forwarded-For", "7.7.7.7, 9.9.9.9")]).status_code == 429
        outro = ("X-Forwarded-For", "6.6.6.6, 8.8.8.8")
        assert c.get(RELEASE_URL, headers=[forjado, outro]).status_code == 429


# ---------- CORS ----------


def test_cors_so_para_as_origens_configuradas(release: Release) -> None:
    with _cliente(release, cors_origins=("https://a.exemplo",)) as c:
        ok = c.get(RELEASE_URL, headers={"Origin": "https://a.exemplo"})
        fora = c.get(RELEASE_URL, headers={"Origin": "https://mal.exemplo"})
        pre = c.options(
            "/api/v1/posicao",
            headers={
                "Origin": "https://a.exemplo",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        )
        pre_fora = c.options(
            "/api/v1/posicao",
            headers={"Origin": "https://mal.exemplo", "Access-Control-Request-Method": "POST"},
        )
    assert ok.headers["access-control-allow-origin"] == "https://a.exemplo"
    assert "etag" in ok.headers["access-control-expose-headers"].lower()
    assert "access-control-allow-origin" not in fora.headers
    assert pre.status_code == 200
    assert pre.headers["access-control-allow-origin"] == "https://a.exemplo"
    assert "POST" in pre.headers["access-control-allow-methods"]
    assert "access-control-allow-credentials" not in pre.headers
    assert pre_fora.status_code == 400
    assert "access-control-allow-origin" not in pre_fora.headers


def test_429_leva_cors_para_o_navegador_ler_o_erro(release: Release) -> None:
    with _cliente(release, rate_limit=1, cors_origins=("https://a.exemplo",)) as c:
        c.get(RELEASE_URL)
        r = c.get(RELEASE_URL, headers={"Origin": "https://a.exemplo"})
    assert r.status_code == 429
    assert r.headers["access-control-allow-origin"] == "https://a.exemplo"
    assert "retry-after" in r.headers["access-control-expose-headers"].lower()


# ---------- log de acesso ----------


def _registros_de_acesso(caplog: pytest.LogCaptureFixture) -> list[dict[str, Any]]:
    return [json.loads(r.getMessage()) for r in caplog.records if r.name == "app.acesso"]


def test_log_de_acesso_uma_linha_json_com_a_rota_modelo(
    release: Release, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.INFO, logger="app.acesso")
    with _cliente(release) as c:
        r = c.get("/api/v1/mapa/br_populacao_pc", params={"metrica": "p90", "ano": 2024})
        inexistente = c.get("/api/v1/nao/existe")
    (registro, registro_404) = _registros_de_acesso(caplog)
    assert set(registro) == {"metodo", "rota", "status", "duracao_ms", "id_requisicao"}
    assert registro["metodo"] == "GET"
    assert registro["rota"] == "/api/v1/mapa/{camada}"
    assert registro["status"] == r.status_code == 200
    assert isinstance(registro["duracao_ms"], float) and registro["duracao_ms"] >= 0
    assert registro["id_requisicao"] == r.headers["x-request-id"]
    assert len(r.headers["x-request-id"]) == 32
    assert registro_404["rota"] is None and registro_404["status"] == inexistente.status_code == 404
    assert registro_404["id_requisicao"] != registro["id_requisicao"]


def test_log_de_acesso_registra_429_e_304(release: Release, caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.INFO, logger="app.acesso")
    with _cliente(release, rate_limit=2) as c:
        etag = c.get(RELEASE_URL).headers["etag"]
        c.get(RELEASE_URL, headers={"If-None-Match": etag})
        c.get(RELEASE_URL)
    assert [r["status"] for r in _registros_de_acesso(caplog)] == [200, 304, 429]


def test_nenhum_log_contem_valores_do_perfil_nem_a_query(
    release: Release, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    perfil = {
        "renda_familiar_mensal": 1234567.89,
        "renda_pessoal_mensal": 7654321.12,
        "pessoas_na_familia": 7,
        "idade": 77,
        "uf": "AP",
        "bens": 98765432.1,
    }
    with _cliente(release) as c:
        assert c.post("/api/v1/posicao", json={"perfil": perfil, "filtros": {}}).status_code == 200
        ruim = {**perfil, "renda_familiar_mensal": -1234567.89}
        assert c.post("/api/v1/posicao", json={"perfil": ruim, "filtros": {}}).status_code == 422
        serie = c.post("/api/v1/serie/br_populacao_pc", json={"perfil": perfil, "filtros": {}})
        assert serie.status_code == 200
        r = c.get("/api/v1/distribuicoes/br_populacao_pc", params={"uf": "AP", "pontos": 137})
        assert r.status_code == 200
    # httpx/httpcore são o lado cliente do TestClient, não o servidor
    servidor = [r for r in caplog.records if not r.name.startswith(("httpx", "httpcore"))]
    texto = "\n".join(f"{r.name} {r.getMessage()} {r.args!r}" for r in servidor)
    assert _registros_de_acesso(caplog), "o log de acesso deveria ter registrado as requisições"
    for marcado in ("1234567", "7654321", "98765432", "pontos", "uf=", "AP", "?"):
        assert marcado not in texto, marcado
