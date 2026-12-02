"""O schema publicado descreve exatamente o que a API aceita (achados do teste de contrato).

Cada caso aqui foi um pedido que o schemathesis gerou e a API tratou diferente do OpenAPI.
"""

from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.schemas.comum import UFS
from app.services.release import Release
from app.validacao import ano_corrente

POSICAO = "/api/v1/posicao"
PERFIL: dict[str, Any] = {"renda_familiar_mensal": 10000, "pessoas_na_familia": 3, "uf": "SP", "idade": 35}


def _campos_422(r: Any) -> list[str]:
    assert r.status_code == 422, r.text
    return [e["campo"] for e in r.json()["detalhe"]["erros"]]


@pytest.mark.parametrize(
    ("campo", "valor"),
    [
        ("dividas", False),
        ("bens", True),
        ("idade", True),
        ("pessoas_na_familia", "3"),
        ("renda_familiar_mensal", "10000"),
    ],
)
def test_numero_so_aceita_numero_json(cliente: TestClient, campo: str, valor: Any) -> None:
    r = cliente.post(POSICAO, json={"perfil": {**PERFIL, campo: valor}})
    assert _campos_422(r) == [f"perfil.{campo}"]


def test_filtros_numericos_tambem_estritos(cliente: TestClient) -> None:
    assert _campos_422(cliente.post(POSICAO, json={"perfil": PERFIL, "filtros": {"ano": "2024"}})) == [
        "filtros.ano"
    ]
    assert cliente.post(
        POSICAO, json={"perfil": PERFIL, "filtros": {"data_referencia": [2026, 10]}}
    ).is_success


def test_uf_existente_em_qualquer_caixa_e_mais_nada(cliente: TestClient) -> None:
    for uf in ("SP", "sp", "Sp"):
        assert cliente.post(POSICAO, json={"perfil": {**PERFIL, "uf": uf}}).status_code == 200, uf
    for uf in (" SP", "SP ", "XX", "S", ""):
        assert _campos_422(cliente.post(POSICAO, json={"perfil": {**PERFIL, "uf": uf}})) == ["perfil.uf"], uf
    assert cliente.get("/api/v1/distribuicoes/br_populacao_pc", params={"uf": "rj"}).status_code == 200
    assert cliente.get("/api/v1/distribuicoes/br_populacao_pc", params={"uf": " RJ"}).status_code == 422


def test_lista_de_ufs_do_schema_e_a_do_release(release: Release) -> None:
    assert sorted(UFS) == sorted(sigla for _, sigla, _ in release.ufs())


def test_schema_declara_o_padrao_da_uf_e_o_mes_de_1_a_12(release: Release) -> None:
    esquemas = create_app(release).openapi()["components"]["schemas"]
    (uf,) = [s for s in esquemas["Perfil"]["properties"]["uf"]["anyOf"] if s.get("type") == "string"]
    assert uf["pattern"].startswith("^(") and "[Ss][Pp]" in uf["pattern"]
    (data,) = [
        s for s in esquemas["Filtros"]["properties"]["data_referencia"]["anyOf"] if s.get("type") == "array"
    ]
    assert data["prefixItems"][1] == {"type": "integer", "minimum": 1, "maximum": 12}


def test_mes_fora_de_1_a_12_rejeitado(cliente: TestClient) -> None:
    for mes in (0, 13):
        r = cliente.post(POSICAO, json={"perfil": PERFIL, "filtros": {"data_referencia": [2026, mes]}})
        assert _campos_422(r) == ["filtros.data_referencia.1"]


def test_teto_do_ano_no_schema_e_o_ano_corrente_do_release(release: Release) -> None:
    limite = ano_corrente(release)
    doc = create_app(release).openapi()
    filtros_ano = doc["components"]["schemas"]["Filtros"]["properties"]["ano"]["anyOf"]
    (ano,) = [s for s in filtros_ano if s.get("type") == "integer"]
    assert ano.get("maximum") == limite
    params_ano = [
        (rota, p["schema"])
        for rota, ops in doc["paths"].items()
        for op in ops.values()
        for p in op.get("parameters", [])
        if p["name"] == "ano"
    ]
    assert params_ano
    for rota, esquema in params_ano:
        (inteiro,) = [s for s in esquema["anyOf"] if s.get("type") == "integer"]
        assert inteiro["maximum"] == limite, rota


def test_serie_post_declara_que_filtros_ano_nao_se_aplica(cliente: TestClient, release: Release) -> None:
    esquemas = create_app(release).openapi()["components"]["schemas"]
    assert esquemas["FiltrosSerie"]["properties"]["ano"]["type"] == "null"
    r = cliente.post("/api/v1/serie/br_populacao_pc", json={"perfil": PERFIL, "filtros": {"ano": 2020}})
    assert r.status_code == 422
    assert r.json()["detalhe"]["erros"] == [
        {"campo": "filtros.ano", "mensagem": "não se aplica: a série percorre todos os anos"}
    ]


def test_405_lista_todos_os_metodos_da_rota(cliente: TestClient) -> None:
    for rota in ("/api/v1/mapa/br_irpf", "/api/v1/serie/qualquer"):
        r = cliente.request("OPTIONS", rota)
        assert r.status_code == 405
        assert r.headers["allow"] == "GET, POST"
        assert r.json()["codigo"] == "metodo_nao_permitido"
    r = cliente.put(POSICAO)
    assert r.status_code == 405 and r.headers["allow"] == "POST"


def test_corpo_ilegivel_e_422_no_formato_unico(cliente: TestClient) -> None:
    r = cliente.post(POSICAO, content=b"\x00" * 9, headers={"Content-Type": "application/json"})
    assert r.status_code == 422
    assert r.json()["detalhe"]["erros"] == [{"campo": "corpo", "mensagem": "JSON malformado"}]


def test_inteiro_com_ponto_zero_e_inteiro_como_no_json_schema(cliente: TestClient) -> None:
    perfil = {**PERFIL, "idade": 35.0, "pessoas_na_familia": 3.0}
    assert cliente.post(POSICAO, json={"perfil": perfil, "filtros": {"ano": 2024.0}}).status_code == 200
    assert _campos_422(cliente.post(POSICAO, json={"perfil": {**PERFIL, "idade": 35.5}})) == ["perfil.idade"]


def test_limites_publicados_como_minimum_maximum_do_json_schema(release: Release) -> None:
    texto = str(create_app(release).openapi())
    assert "'ge':" not in texto and "'le':" not in texto
    perfil = create_app(release).openapi()["components"]["schemas"]["Perfil"]["properties"]
    assert {"type": "integer", "minimum": 0, "maximum": 120} in perfil["idade"]["anyOf"]


# ---------- regras que dependem da camada: o OpenAPI não as exprime, o código de erro as distingue ----------


@pytest.mark.parametrize(
    ("metodo", "rota", "corpo", "campos"),
    [
        (
            "GET",
            "/api/v1/distribuicoes/br_condicional",
            None,
            {"query.sexo", "query.faixa_etaria", "query.uf"},
        ),
        ("GET", "/api/v1/concentracao/benchmarks?conceito=RB1", None, {"query.conceito"}),
        ("GET", "/api/v1/mapa/br_irpf?conceito=RB1", None, {"query.conceito"}),
        ("GET", "/api/v1/mapa/mundo_bem_estar?metrica=p50", None, {"query.metrica"}),
        ("GET", "/api/v1/serie/br_patrimonio_fiscal?uf=SP", None, {"query.uf"}),
        ("POST", "/api/v1/mapa/br_populacao_pessoal", {"perfil": {}}, {"perfil.renda_pessoal_mensal"}),
        ("POST", "/api/v1/serie/br_patrimonio_fiscal", {"perfil": {}}, {"perfil.bens"}),
    ],
)
def test_combinacao_valida_no_schema_mas_nao_na_camada_e_entrada_incompativel(
    cliente: TestClient, metodo: str, rota: str, corpo: Any, campos: set[str]
) -> None:
    r = cliente.request(metodo, rota, json=corpo)
    assert r.status_code == 422, r.text
    erro = r.json()
    assert erro["codigo"] == "entrada_incompativel"
    assert erro["camada"] == rota.split("/")[4].split("?")[0]
    assert {e["campo"] for e in erro["detalhe"]["erros"]} >= campos


def test_violacao_do_schema_prevalece_sobre_a_incompatibilidade(cliente: TestClient) -> None:
    r = cliente.get("/api/v1/distribuicoes/br_condicional", params={"ano": 2999})
    assert r.json()["codigo"] == "entrada_invalida"
    assert "query.ano" in {e["campo"] for e in r.json()["detalhe"]["erros"]}


@pytest.mark.parametrize("metrica", ["0", "p", "p101", "p100.5", "P50", "p50.123"])
def test_formato_da_metrica_esta_no_schema(cliente: TestClient, metrica: str) -> None:
    for rota in ("/api/v1/serie/br_populacao_pc", "/api/v1/mapa/br_populacao_pc"):
        r = cliente.get(rota, params={"metrica": metrica})
        assert r.json()["codigo"] == "entrada_invalida", (rota, metrica)
    for rota in ("/api/v1/serie/br_populacao_pc", "/api/v1/mapa/br_populacao_pc"):
        assert cliente.get(rota, params={"metrica": "p090"}).status_code == 200, rota
    doc = cliente.get("/openapi.json").json()
    for rota in ("/api/v1/serie/{camada}", "/api/v1/mapa/{camada}"):
        (metrica,) = [p for p in doc["paths"][rota]["get"]["parameters"] if p["name"] == "metrica"]
        assert any("pattern" in s for s in metrica["schema"]["anyOf"]), rota
