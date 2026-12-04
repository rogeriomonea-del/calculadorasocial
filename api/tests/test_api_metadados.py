"""/saude e /metadados/*."""

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.engine import registro
from app.main import create_app
from app.services.release import Release


def test_saude_ok(cliente: TestClient, release: Release) -> None:
    r = cliente.get("/api/v1/saude")
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["status"] == "ok"
    assert corpo["release"] == release.versao
    assert corpo["camadas"] == [c.id for c in registro.camadas()]
    assert corpo["carregado_em"]


def test_saude_503_quando_o_release_nao_carrega(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("CALC_RELEASE_DIR", str(tmp_path / "nada"))
    with TestClient(create_app()) as c:
        for r in (c.get("/api/v1/saude"), c.post("/api/v1/posicao", json={"perfil": {}})):
            assert r.status_code == 503
            assert r.json() == {
                "codigo": "release_indisponivel",
                "mensagem": "os dados ainda não estão disponíveis; tente de novo mais tarde",
                "detalhe": None,
                "camada": None,
            }
            assert "nada" not in r.text  # o caminho do disco não vaza


def test_fontes(cliente: TestClient) -> None:
    fontes = {f["dataset_id"]: f for f in cliente.get("/api/v1/metadados/fontes").json()}
    sidra = fontes["IBGE_SIDRA_7438"]
    assert sidra["anos"] == list(range(2012, 2026))
    assert sidra["unidade"] == "R$/mês por pessoa (rendimento domiciliar per capita)"
    (doc,) = sidra["documentos"]
    assert set(doc) == {"orgao", "documento", "url", "baixado_em", "sha256"}
    assert doc["orgao"] == "IBGE" and doc["sha256"]


def test_release(cliente: TestClient, release: Release) -> None:
    corpo = cliente.get("/api/v1/metadados/release").json()
    assert corpo["versao"] == release.versao
    assert corpo["gerado_em"] == release.manifesto.gerado_em
    assert corpo["tabelas"]["distribuicoes.parquet"]["linhas"] > 0
    assert corpo["linhas_por_dataset_id"]["IBGE_SIDRA_7438"] > 0


def test_camadas(cliente: TestClient) -> None:
    camadas = {c["id"]: c for c in cliente.get("/api/v1/metadados/camadas").json()}
    assert list(camadas) == [c.id for c in registro.camadas()]
    irpf = camadas["br_irpf"]
    assert irpf["entradas"] == ["renda_pessoal_mensal"]
    assert irpf["filtros"] == ["ano", "data_referencia", "conceito_ir"]
    assert irpf["anos"] == [2024]
    assert camadas["eua_renda"]["filtros"] == ["ano", "data_referencia", "conversao_eua"]
    assert camadas["benchmarks"]["filtros"] == ["ano"]
    assert camadas["br_populacao_pc"]["anos"] == list(range(2012, 2026))
    assert camadas["br_populacao_pc"]["titulo"]


def test_startup_carrega_o_release_do_ambiente(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("CALC_RELEASE_DIR", str(Release.DIRETORIO_PADRAO))
    with TestClient(create_app()) as c:
        r = c.get("/api/v1/saude")
    assert r.status_code == 200 and r.json()["release"] == Release(Release.DIRETORIO_PADRAO).versao


def test_fontes_inclui_as_auxiliares_de_conversao(cliente: TestClient) -> None:
    fontes = {f["dataset_id"]: f for f in cliente.get("/api/v1/metadados/fontes").json()}
    esperadas = {
        "IBGE_SIDRA_7526": "apisidra.ibge.gov.br",
        "BCB_SGS_433": "bcdata.sgs.433",
        "BCB_SGS_3694": "bcdata.sgs.3694",
        "WB_WDI_PA_NUS_PRVT_PP": "PA.NUS.PRVT.PP",
    }
    for dataset_id, trecho in esperadas.items():
        fonte = fontes[dataset_id]
        assert fonte["anos"] and fonte["unidade"], dataset_id
        (doc,) = fonte["documentos"]
        assert trecho in doc["url"] and doc["orgao"], dataset_id
        assert doc["sha256"] and doc["baixado_em"], dataset_id  # o download do manifesto
    assert fontes["BCB_SGS_433"]["anos"][0] == 1980
    assert fontes["IBGE_SIDRA_7526"]["anos"] == list(range(2012, 2026))


def test_camadas_listam_recortes_projecoes_e_ano_padrao(cliente: TestClient) -> None:
    camadas = {c["id"]: c for c in cliente.get("/api/v1/metadados/camadas").json()}
    cond = camadas["br_condicional"]["recortes"]
    assert cond["faixas_etarias"] == ["0-17", "14-17", "18-24", "25-34", "35-44", "45-54", "55-64", "65+"]
    assert cond["sexos"] == ["feminino", "masculino"]
    scf = camadas["eua_patrimonio"]["recortes"]
    assert scf["faixas_etarias"] == ["<35", "35-44", "45-54", "55-64", "65-74", "75+"]
    assert camadas["br_populacao_pc"]["recortes"] == {"faixas_etarias": [], "sexos": []}

    mundo = camadas["mundo_bem_estar"]
    assert mundo["anos_projecao"] == [2019, 2025, 2026]  # o PIP marca 2019 como projeção (tipo_estimativa)
    assert mundo["ano_padrao"] == 2024  # o último observado, não a projeção
    assert camadas["br_populacao_pc"]["anos_projecao"] == []
    assert camadas["br_populacao_pc"]["ano_padrao"] == 2025
