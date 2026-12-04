"""POST /api/v1/posicao: todas as camadas, sempre; falha de uma camada não derruba as outras."""

import dataclasses
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.engine import registro
from app.engine.registro import calcular_todas
from app.engine.tipos import Filtros, Perfil
from app.schemas.posicao import RespostaPosicao
from app.services.release import Release

URL = "/api/v1/posicao"
PERFIL: dict[str, Any] = {
    "renda_familiar_mensal": 10000,
    "renda_pessoal_mensal": 6000,
    "pessoas_na_familia": 3,
    "idade": 35,
    "sexo": "masculino",
    "uf": "SP",
    "bens": 800000,
    "dividas": 100000,
}
FILTROS: dict[str, Any] = {"data_referencia": [2026, 10]}
CAMADAS = [c.id for c in registro.camadas()]


def _posicao(cliente: TestClient, perfil: dict[str, Any], filtros: dict[str, Any] | None = None) -> Any:
    r = cliente.post(URL, json={"perfil": perfil, "filtros": filtros or {}})
    assert r.status_code == 200, r.text
    return r.json()


def test_perfil_completo_devolve_as_camadas_com_fonte_em_todo_item_disponivel(cliente: TestClient) -> None:
    corpo = _posicao(cliente, PERFIL, FILTROS)
    assert len(CAMADAS) == 9
    assert [c["camada"] for c in corpo["camadas"]] == CAMADAS
    itens = [i for c in corpo["camadas"] for i in c["resultados"] if i["resultado"]["disponivel"]]
    assert len(itens) >= 9
    for item in itens:
        assert set(item["fonte"]) == {"dataset_id", "ano_ref", "fonte", "url", "localizacao"}
        assert all(item["fonte"].values())


def test_post_nao_e_cacheavel(cliente: TestClient) -> None:
    r = cliente.post(URL, json={"perfil": PERFIL})
    assert r.headers["cache-control"] == "no-store"


def test_numeros_batem_com_calcular_todas(cliente: TestClient, release: Release) -> None:
    corpo = _posicao(cliente, PERFIL, FILTROS)
    direto = calcular_todas(Perfil(**PERFIL), Filtros(data_referencia=(2026, 10)), release)
    esperado = RespostaPosicao.do_motor(release.versao, direto).model_dump(mode="json")
    assert corpo == esperado
    br_pc = next(c for c in direto if c.camada == "br_populacao_pc")
    obtido = next(c for c in corpo["camadas"] if c["camada"] == "br_populacao_pc")
    assert obtido["resultados"][0]["resultado"]["percentil"] == br_pc.resultados[0].resultado.percentil
    assert obtido["resultados"][0]["valor_usado"] == br_pc.resultados[0].valor_usado


def test_perfil_vazio_devolve_todas_as_camadas_indisponiveis_com_motivo(cliente: TestClient) -> None:
    corpo = _posicao(cliente, {})
    assert [c["camada"] for c in corpo["camadas"]] == CAMADAS
    for c in corpo["camadas"]:
        assert c["disponivel"] is False
        assert c["motivo"].startswith("preencha ")
    assert corpo["release"]


def test_uf_em_minusculas_e_normalizada(cliente: TestClient) -> None:
    # sem espaços: o padrão da UF no schema não os aceita (ver test_api_esquema.py)
    assert _posicao(cliente, {**PERFIL, "uf": "sp"}, FILTROS) == _posicao(cliente, PERFIL, FILTROS)


def test_camada_que_levanta_excecao_fica_indisponivel_e_as_outras_intactas(
    cliente: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    antes = _posicao(cliente, PERFIL, FILTROS)

    def explode(*_: object) -> Any:
        raise RuntimeError("falha com 10000 dentro")

    original = registro._REGISTRO["eua_renda"]
    monkeypatch.setitem(registro._REGISTRO, "eua_renda", dataclasses.replace(original, calcular=explode))
    depois = _posicao(cliente, PERFIL, FILTROS)

    for a, d in zip(antes["camadas"], depois["camadas"], strict=True):
        if d["camada"] == "eua_renda":
            assert d["disponivel"] is False and d["motivo"] == "erro interno na camada"
            assert d["resultados"] == []
        else:
            assert d == a


@pytest.mark.parametrize(
    ("filtros", "campo"),
    [
        ({"ano": 1959}, "filtros.ano"),
        ({"ano": 2999}, "filtros.ano"),
        ({"conceito_ir": "RB11"}, "filtros.conceito_ir"),
        ({"recorte": {"sexo": "ambos"}}, "filtros.recorte.sexo"),
        ({"recorte": {"faixa_etaria": "35 a 44"}}, "filtros.recorte.faixa_etaria"),
    ],
)
def test_filtros_fora_do_dominio(cliente: TestClient, filtros: dict[str, Any], campo: str) -> None:
    r = cliente.post(URL, json={"perfil": PERFIL, "filtros": filtros})
    assert r.status_code == 422
    assert [e["campo"] for e in r.json()["detalhe"]["erros"]] == [campo]


def _item(resposta: Any, camada: str, n: int) -> Any:
    return next(c for c in resposta["camadas"] if c["camada"] == camada)["resultados"][n]


def test_recorte_ambos_os_sexos_e_faixa_direta(cliente: TestClient) -> None:
    filtros = FILTROS | {"recorte": {"sexo": "total", "faixa_etaria": "45-54"}}
    r = _posicao(cliente, PERFIL, filtros)
    rdpc = _item(r, "br_condicional", 0)
    assert rdpc["rotulo"] == "renda domiciliar per capita — 45-54 anos, ambos os sexos, São Paulo"
    assert rdpc["resultado"]["disponivel"]
    # a faixa 45-54 também existe no SCF: a posição do patrimônio sai nela, e não na da idade (35)
    assert _item(r, "eua_patrimonio", 1)["rotulo"] == "famílias com chefe de 45-54 anos"


def test_recorte_sem_idade_nem_sexo_no_perfil(cliente: TestClient) -> None:
    perfil = {k: v for k, v in PERFIL.items() if k not in ("idade", "sexo")}
    r = _posicao(cliente, perfil, FILTROS | {"recorte": {"sexo": "total", "faixa_etaria": "35-44"}})
    cond = next(c for c in r["camadas"] if c["camada"] == "br_condicional")
    assert cond["disponivel"]
