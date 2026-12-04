"""Erros em formato único {codigo, mensagem, detalhe, camada}, sem ecoar valores enviados."""

import asyncio
import json
import logging
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.config import Config
from app.main import create_app
from app.routers import posicao
from app.services.release import Release
from app.validacao import ano_corrente

FORMATO = {"codigo", "mensagem", "detalhe", "camada"}
URL = "/api/v1/posicao"
JSON = {"content-type": "application/json"}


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
    ("campo desconhecido", {"perfil": {"apelido": "Zebedeu Quintanilha"}}, "Zebedeu", "perfil"),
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
        "perfil": "campo desconhecido",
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


# ---------- limites: corpo de até 16 KiB, escolaridade de até 40 caracteres ----------

LIMITE_CORPO = 16 * 1024


def _corpo_com(tamanho: int) -> bytes:
    """JSON válido de exatamente `tamanho` bytes (o preenchimento é espaço depois do objeto)."""
    base = b'{"perfil": {"renda_pessoal_mensal": 1000}}'
    return base + b" " * (tamanho - len(base))


def test_corpo_no_limite_passa(cliente: TestClient) -> None:
    assert cliente.post(URL, content=_corpo_com(LIMITE_CORPO), headers=JSON).status_code == 200


def test_corpo_acima_de_16_kib_da_413_no_formato_unico(release: Release) -> None:
    origem = "https://a.exemplo"
    with TestClient(create_app(release, Config(rate_limit=0, cors_origins=(origem,)))) as c:
        r = c.post(URL, content=_corpo_com(LIMITE_CORPO + 1), headers={**JSON, "Origin": origem})
    erro = _erro(r, 413, "corpo_grande")
    assert erro["detalhe"] is None and erro["camada"] is None
    assert r.headers["access-control-allow-origin"] == origem
    assert len(r.headers["x-request-id"]) == 32
    assert r.headers["cache-control"] == "no-store"


def test_corpo_grande_sem_content_length_tambem_da_413(cliente: TestClient) -> None:
    """Corpo em pedaços (chunked, sem Content-Length): o limite vale para o que é lido."""
    corpo = _corpo_com(LIMITE_CORPO * 4)
    pedacos = (corpo[i : i + 1000] for i in range(0, len(corpo), 1000))
    r = cliente.post(URL, content=pedacos, headers=JSON)
    assert "content-length" not in r.request.headers
    _erro(r, 413, "corpo_grande")


def _status_asgi(app: Any, cabecalhos: list[tuple[bytes, bytes]], pedacos: list[bytes]) -> int:
    """Chama a app ASGI direto, com os cabeçalhos e o corpo em pedaços exatamente como dados."""
    mensagens: list[dict[str, Any]] = [
        {"type": "http.request", "body": p, "more_body": True} for p in pedacos
    ]
    mensagens.append({"type": "http.request", "body": b"", "more_body": False})
    enviadas: list[dict[str, Any]] = []

    async def receber() -> dict[str, Any]:
        return mensagens.pop(0) if mensagens else {"type": "http.disconnect"}

    async def enviar(m: dict[str, Any]) -> None:
        enviadas.append(m)

    scope = {
        "type": "http", "method": "POST", "path": URL, "raw_path": URL.encode(), "query_string": b"",
        "headers": cabecalhos, "http_version": "1.1", "scheme": "http", "server": ("teste", 80),
        "client": ("10.0.0.1", 1), "root_path": "",
    }  # fmt: skip
    asyncio.run(app(scope, receber, enviar))
    status: int = next(m for m in enviadas if m["type"] == "http.response.start")["status"]
    return status


def test_content_length_que_mente_para_menos_nao_engana_o_limite(release: Release) -> None:
    corpo = _corpo_com(LIMITE_CORPO * 2)
    pedacos = [corpo[i : i + 4096] for i in range(0, len(corpo), 4096)]
    app = create_app(release, Config(rate_limit=0))
    mentira = [(b"content-type", b"application/json"), (b"content-length", b"40")]
    assert _status_asgi(app, mentira, pedacos) == 413
    pequeno = _corpo_com(100)
    assert _status_asgi(app, [(b"content-type", b"application/json")], [pequeno[:50], pequeno[50:]]) == 200


def test_escolaridade_tem_no_maximo_40_caracteres(cliente: TestClient) -> None:
    assert cliente.post(URL, json={"perfil": {"escolaridade": "x" * 40}}).status_code == 200
    erro = _erro(cliente.post(URL, json={"perfil": {"escolaridade": "Q" * 41}}), 422, "entrada_invalida")
    assert erro["detalhe"]["erros"] == [
        {"campo": "perfil.escolaridade", "mensagem": "deve ter no máximo 40 caracteres"}
    ]
    assert "QQQ" not in json.dumps(erro)


# ---------- campo desconhecido sem o nome da chave; NaN e Infinity; ano de data_referencia ----------


@pytest.mark.parametrize(
    ("metodo", "url", "corpo", "campo"),
    [
        ("POST", URL, {"perfil": {"xyzSegredoChave": 1, "outraChaveQwerty": 2}}, "perfil"),
        ("POST", URL, {"perfil": {}, "filtros": {"xyzSegredoChave": 1}}, "filtros"),
        ("POST", URL, {"perfil": {}, "xyzSegredoChave": 1}, "corpo"),
        ("GET", "/api/v1/distribuicoes/br_irpf?xyzSegredoChave=1", None, "query"),
    ],
)
def test_campo_desconhecido_nao_repete_o_nome_da_chave(
    cliente: TestClient, metodo: str, url: str, corpo: Any, campo: str
) -> None:
    r = cliente.request(metodo, url, json=corpo)
    erro = _erro(r, 422, "entrada_invalida")
    assert erro["detalhe"]["erros"] == [{"campo": campo, "mensagem": "campo desconhecido"}]
    assert "xyzSegredo" not in r.text and "Qwerty" not in r.text


@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
@pytest.mark.parametrize(
    ("modelo", "campo"),
    [
        ('{"perfil": {"renda_pessoal_mensal": %s}}', "perfil.renda_pessoal_mensal"),
        ('{"perfil": {"bens": %s}}', "perfil.bens"),
        ('{"perfil": {"idade": %s}}', "perfil.idade"),
        ('{"perfil": {}, "filtros": {"ano": %s}}', "filtros.ano"),
        # o validador de número estrito da data roda na lista inteira
        ('{"perfil": {}, "filtros": {"data_referencia": [%s, 1]}}', "filtros.data_referencia"),
    ],
)
def test_nan_e_infinito_sao_numero_nao_finito(
    cliente: TestClient, literal: str, modelo: str, campo: str
) -> None:
    r = cliente.post(URL, content=modelo % literal, headers=JSON)
    erro = _erro(r, 422, "entrada_invalida")
    assert erro["detalhe"]["erros"] == [{"campo": campo, "mensagem": "deve ser um número finito"}]


@pytest.mark.parametrize("rota", [URL, "/api/v1/mapa/br_populacao_pc", "/api/v1/serie/br_populacao_pc"])
def test_ano_de_data_referencia_entre_1980_e_o_ano_corrente(
    cliente: TestClient, release: Release, rota: str
) -> None:
    perfil = {"renda_familiar_mensal": 3000, "pessoas_na_familia": 2}
    corrente = ano_corrente(release)

    def post(data: list[int]) -> Any:
        return cliente.post(rota, json={"perfil": perfil, "filtros": {"data_referencia": data}})

    assert post([1980, 1]).status_code == 200
    assert post([corrente, 1]).status_code == 200
    for data, mensagem in (
        ([1979, 12], "deve ser maior ou igual a 1980"),
        ([corrente + 1, 1], f"deve ser menor ou igual a {corrente}"),
    ):
        erro = _erro(post(data), 422, "entrada_invalida")
        assert erro["detalhe"]["erros"] == [{"campo": "filtros.data_referencia.0", "mensagem": mensagem}]


def test_openapi_publica_os_limites_do_ano_de_data_referencia(release: Release) -> None:
    esquemas = create_app(release).openapi()["components"]["schemas"]
    for nome in ("Filtros", "FiltrosSerie"):
        (data,) = [
            s for s in esquemas[nome]["properties"]["data_referencia"]["anyOf"] if s.get("type") == "array"
        ]
        assert data["prefixItems"][0] == {
            "type": "integer",
            "minimum": 1980,
            "maximum": ano_corrente(release),
        }


def test_openapi_descreve_o_detalhe_do_erro(release: Release) -> None:
    esquemas = create_app(release).openapi()["components"]["schemas"]
    detalhe = esquemas["Erro"]["properties"]["detalhe"]
    assert {"type": "null"} in detalhe["anyOf"]
    (ref,) = [s["$ref"] for s in detalhe["anyOf"] if "$ref" in s]
    lista = esquemas[ref.rsplit("/", 1)[-1]]["properties"]["erros"]
    assert lista["type"] == "array"
    item = esquemas[lista["items"]["$ref"].rsplit("/", 1)[-1]]
    assert set(item["properties"]) == {"campo", "mensagem"} and set(item["required"]) == {"campo", "mensagem"}
