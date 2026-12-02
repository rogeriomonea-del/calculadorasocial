"""Erros em formato único {codigo, mensagem, detalhe, camada}, sem ecoar valores enviados."""

import json
import logging
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.config import Config
from app.main import create_app
from app.routers import posicao
from app.services.release import Release

FORMATO = {"codigo", "mensagem", "detalhe", "camada"}
URL = "/api/v1/posicao"


def _erro(r: Any, status: int, codigo: str) -> dict[str, Any]:
    assert r.status_code == status, r.text
    corpo: dict[str, Any] = r.json()
    assert set(corpo) == FORMATO
    assert corpo["codigo"] == codigo
    assert isinstance(corpo["mensagem"], str) and corpo["mensagem"]
    return corpo


# cada caso leva um valor marcador que não pode aparecer no corpo do erro
CASOS_422 = [
    (
        "renda negativa",
        {"perfil": {"renda_pessoal_mensal": -98765.4321}},
        "-98765.4321",
        "perfil.renda_pessoal_mensal",
    ),
    (
        "renda acima do limite",
        {"perfil": {"renda_familiar_mensal": 3.14159e11}},
        "314159",
        "perfil.renda_familiar_mensal",
    ),
    ("pessoas demais", {"perfil": {"pessoas_na_familia": 31}}, "31", "perfil.pessoas_na_familia"),
    ("UF inexistente", {"perfil": {"uf": "QX"}}, "QX", "perfil.uf"),
    ("campo desconhecido", {"perfil": {"apelido": "Zebedeu Quintanilha"}}, "Zebedeu", "perfil.apelido"),
    ("sexo inválido", {"perfil": {"sexo": "Xyzzyplugh"}}, "Xyzzyplugh", "perfil.sexo"),
    ("tipo errado", {"perfil": {"idade": "Qwertyuiop"}}, "Qwertyuiop", "perfil.idade"),
]


@pytest.mark.parametrize(("_nome", "corpo", "marcador", "campo"), CASOS_422, ids=[c[0] for c in CASOS_422])
def test_422_no_formato_unico_sem_ecoar_o_valor(
    cliente: TestClient, _nome: str, corpo: dict[str, Any], marcador: str, campo: str
) -> None:
    r = cliente.post(URL, json=corpo)
    erro = _erro(r, 422, "entrada_invalida")
    assert marcador not in r.text
    assert [e["campo"] for e in erro["detalhe"]["erros"]] == [campo]
    assert all(set(e) == {"campo", "mensagem"} for e in erro["detalhe"]["erros"])
    assert erro["camada"] is None


def test_mensagens_em_portugues(cliente: TestClient) -> None:
    r = cliente.post(URL, json={"perfil": {"renda_pessoal_mensal": -1, "uf": 7, "apelido": 1}})
    mensagens = {e["campo"]: e["mensagem"] for e in r.json()["detalhe"]["erros"]}
    assert mensagens == {
        "perfil.renda_pessoal_mensal": "deve ser maior ou igual a 0",
        "perfil.uf": "deve ser um texto",
        "perfil.apelido": "campo desconhecido",
    }


def test_json_malformado(cliente: TestClient) -> None:
    texto = '{"perfil": {"renda_pessoal_mensal": 27182.818,'
    r = cliente.post(URL, content=texto, headers={"content-type": "application/json"})
    erro = _erro(r, 422, "entrada_invalida")
    assert "27182" not in r.text
    assert erro["detalhe"]["erros"][0]["mensagem"] == "JSON malformado"


def test_404_no_formato_unico(cliente: TestClient) -> None:
    erro = _erro(cliente.get("/api/v1/nao-existe"), 404, "nao_encontrado")
    assert erro["detalhe"] is None


def test_405_no_formato_unico(cliente: TestClient) -> None:
    _erro(cliente.get(URL), 405, "metodo_nao_permitido")


def test_500_generico_nunca_inclui_a_mensagem_da_excecao(
    cliente: TestClient, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    def explode(*_: object) -> Any:
        raise RuntimeError("renda 55555.5 do usuário vazou")

    monkeypatch.setattr(posicao, "calcular_todas", explode)
    r = cliente.post(URL, json={"perfil": {"renda_pessoal_mensal": 55555.5}})
    erro = _erro(r, 500, "erro_interno")
    assert "55555" not in r.text and "vazou" not in r.text
    assert erro["detalhe"] is None
    assert "55555" not in caplog.text and "RuntimeError" in caplog.text


def test_erro_de_validacao_nao_vai_para_o_log(cliente: TestClient, caplog: pytest.LogCaptureFixture) -> None:
    cliente.post(URL, json={"perfil": {"renda_pessoal_mensal": -424242.0}})
    assert "424242" not in caplog.text


def test_openapi_descreve_o_erro_e_os_resultados(cliente: TestClient) -> None:
    esquema = cliente.get("/openapi.json").json()
    componentes = esquema["components"]["schemas"]
    for nome in ("Resultado", "Fonte", "ItemResultado", "ResultadoCamada", "Erro", "Perfil", "Filtros"):
        assert componentes[nome]["properties"], nome
    respostas = esquema["paths"][URL]["post"]["responses"]
    assert json.dumps(respostas["422"]).count("#/components/schemas/Erro") == 1
    assert "HTTPValidationError" not in componentes


def test_500_sai_da_app_com_cors_e_id_sem_relancar_nem_logar_o_valor(
    release: Release, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    """A exceção é contida dentro do log e do CORS: nada escapa da app (o servidor não loga o traceback)."""
    caplog.set_level(logging.DEBUG)

    def explode(*_: object) -> Any:
        raise RuntimeError("renda 55555.5 vazou")

    monkeypatch.setattr(posicao, "calcular_todas", explode)
    origem = "https://a.exemplo"
    app = create_app(release, Config(rate_limit=0, cors_origins=(origem,)))
    with TestClient(app, raise_server_exceptions=True) as c:
        r = c.post(URL, json={"perfil": {"renda_pessoal_mensal": 55555.5}}, headers={"Origin": origem})
    erro = _erro(r, 500, "erro_interno")
    assert erro["detalhe"] is None and erro["camada"] is None
    assert "55555" not in r.text and "vazou" not in r.text
    assert r.headers["access-control-allow-origin"] == origem
    assert len(r.headers["x-request-id"]) == 32
    assert r.headers["cache-control"] == "no-store"
    textos = [
        f"{x.name} {x.getMessage()} {x.args!r} {x.exc_text or ''} {x.exc_info!r}" for x in caplog.records
    ]
    assert all("55555.5" not in t for t in textos)
    (registro,) = [x for x in caplog.records if x.name == "app.api"]
    assert registro.getMessage() == "erro interno em POST /api/v1/posicao: RuntimeError"
    assert registro.exc_info is None
