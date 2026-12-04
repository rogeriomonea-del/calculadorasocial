"""GET /api/v1/distribuicoes/{camada}: as curvas (percentil, valor) que cada camada usa."""

from itertools import pairwise
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.engine import registro
from app.services.release import Release

URL = "/api/v1/distribuicoes"
MAXIMO_ABSOLUTO_RFB = 3727515670.25  # linha-máximo do RB4 2024 (centil_rfb_100/110/120)
COM_DISTRIBUICAO = [c.id for c in registro.camadas() if c.id not in ("benchmarks", "br_condicional")]


def _ok(cliente: TestClient, camada: str, **params: Any) -> Any:
    r = cliente.get(f"{URL}/{camada}", params=params)
    assert r.status_code == 200, r.text
    corpo = r.json()
    assert corpo["camada"] == camada
    return corpo


def _erro(cliente: TestClient, camada: str, status: int, codigo: str, **params: Any) -> Any:
    r = cliente.get(f"{URL}/{camada}", params=params)
    assert r.status_code == status, r.text
    corpo = r.json()
    assert set(corpo) == {"codigo", "mensagem", "detalhe", "camada"}
    assert corpo["codigo"] == codigo
    return corpo


def _percentis(serie: Any) -> list[float]:
    return [p["percentil"] for p in serie["pontos"]]


def test_br_populacao_pc_brasil_e_uf(cliente: TestClient) -> None:
    (brasil,) = _ok(cliente, "br_populacao_pc")["series"]
    assert brasil["rotulo"] == "Brasil" and brasil["ano"] == 2025
    assert brasil["anos_disponiveis"] == list(range(2012, 2026))
    assert brasil["fonte"]["dataset_id"] == "IBGE_SIDRA_7438" and brasil["fonte"]["ano_ref"] == 2025
    assert brasil["unidade"] == "R$/mês por pessoa (rendimento domiciliar per capita)"
    assert brasil["universo"] == "entre residentes no Brasil"
    assert (brasil["moeda"], brasil["ultimo_percentil"]) == ("BRL", brasil["pontos"][-1]["percentil"])
    corpo = _ok(cliente, "br_populacao_pc", uf="sp", ano=2015)
    assert [s["rotulo"] for s in corpo["series"]] == ["Brasil", "São Paulo"]
    assert [s["ano"] for s in corpo["series"]] == [2015, 2015]
    assert corpo["indisponiveis"] == []


def test_br_irpf_nunca_inclui_as_linhas_maximo(cliente: TestClient) -> None:
    for params in ({}, {"uf": "SP"}, {"pontos": 5}, {"conceito": "RTB"}):
        for serie in _ok(cliente, "br_irpf", **params)["series"]:
            valores = [p["valor"] for p in serie["pontos"]]
            assert MAXIMO_ABSOLUTO_RFB not in valores
            assert max(valores) < 1e9
            assert serie["ultimo_percentil"] == 99.99
    corpo = _ok(cliente, "br_irpf", uf="SP")
    assert [s["fonte"]["dataset_id"] for s in corpo["series"]] == [
        "RFB_CENTIS_AC2024_RB4",
        "RFB_CENTIS_AC2024_RB4_UF",
    ]


def test_br_irpf_uf_so_no_rb4(cliente: TestClient) -> None:
    corpo = _ok(cliente, "br_irpf", uf="SP", conceito="RB1")
    assert [s["fonte"]["dataset_id"] for s in corpo["series"]] == ["RFB_CENTIS_AC2024_RB1"]
    (falta,) = corpo["indisponiveis"]
    assert falta["rotulo"] == "São Paulo" and "RB4" in falta["motivo"]


def test_subamostragem_respeita_o_limite_e_preserva_extremos_e_p50_p90_p99(cliente: TestClient) -> None:
    (serie,) = _ok(cliente, "br_irpf", pontos=20)["series"]
    percentis = _percentis(serie)
    assert len(percentis) == 20
    assert percentis[0] == 1.0 and percentis[-1] == 99.99
    assert {50.0, 90.0, 99.0} <= set(percentis)
    for serie in _ok(cliente, "mundo_bem_estar", pontos=50)["series"]:
        percentis = _percentis(serie)
        assert len(percentis) <= 50
        assert {50.0, 90.0, 99.0} <= set(percentis)  # os limiares do mundo estão em 0,1 … 99,9


def test_serie_curta_vem_inteira(cliente: TestClient) -> None:
    (serie,) = _ok(cliente, "eua_renda")["series"]
    assert _percentis(serie) == [10.0, 20.0, 30.0, 40.0, 50.0, 60.0, 70.0, 80.0, 90.0, 95.0]


@pytest.mark.parametrize("camada", COM_DISTRIBUICAO)
def test_curvas_monotonicas_e_no_limite_padrao(cliente: TestClient, camada: str) -> None:
    for serie in _ok(cliente, camada)["series"]:
        assert len(serie["pontos"]) <= 200
        for a, b in pairwise(serie["pontos"]):
            assert b["percentil"] > a["percentil"] and b["valor"] >= a["valor"]
        assert serie["ano"] in serie["anos_disponiveis"]
        assert all(serie["fonte"].values())


def test_br_condicional_exige_sexo_faixa_e_uf(cliente: TestClient) -> None:
    corpo = _erro(cliente, "br_condicional", 422, "entrada_incompativel", uf="SP")
    assert {e["campo"] for e in corpo["detalhe"]["erros"]} == {"query.sexo", "query.faixa_etaria"}
    corpo = _ok(cliente, "br_condicional", uf="SP", sexo="masculino", faixa_etaria="35-44")
    assert [s["fonte"]["dataset_id"] for s in corpo["series"]] == [
        "IBGE_PNADC_2025_RDPC",
        "IBGE_PNADC_2025_PESSOAL",
    ]
    assert corpo["series"][0]["universo"] == "entre homens de 35 a 44 anos residentes da UF São Paulo"
    corpo = _ok(cliente, "br_condicional", uf="SP", sexo="feminino", faixa_etaria="0-17")
    assert [s["fonte"]["dataset_id"] for s in corpo["series"]] == ["IBGE_PNADC_2025_RDPC"]
    assert [i["rotulo"] for i in corpo["indisponiveis"]] == ["renda pessoal — 0-17 anos, feminino, São Paulo"]


def test_eua_patrimonio_por_faixa_etaria_do_scf(cliente: TestClient) -> None:
    corpo = _ok(cliente, "eua_patrimonio", faixa_etaria="<35")
    geral, faixa = corpo["series"]
    assert geral["pontos"][0]["valor"] < 0  # patrimônio líquido pode ser negativo
    assert faixa["universo"].endswith("chefiadas por pessoa com menos de 35 anos")
    assert faixa["avisos"]  # célula do SCF com poucas famílias nas pontas


def test_mundo_bem_estar_mundo_brasil_e_eua(cliente: TestClient) -> None:
    corpo = _ok(cliente, "mundo_bem_estar")
    mundo, brasil, eua = corpo["series"]
    assert [s["rotulo"] for s in corpo["series"]] == ["mundo", "Brasil", "Estados Unidos"]
    assert mundo["ano"] == 2024  # o mais recente observado (2025 e 2026 são projeção)
    assert any("resolução da fonte" in a for a in mundo["avisos"])
    assert brasil["fonte"]["dataset_id"] == eua["fonte"]["dataset_id"] == "WB_PIP_PERCENTILES_2021PPP"
    so_eua = _ok(cliente, "mundo_bem_estar", pais="USA")
    assert [s["rotulo"] for s in so_eua["series"]] == ["mundo", "Estados Unidos"]
    projetado = _ok(cliente, "mundo_bem_estar", ano=2025, pais="USA")
    assert any("projeção" in a for a in projetado["series"][0]["avisos"])


def test_camada_inexistente_404(cliente: TestClient) -> None:
    assert _erro(cliente, "nao_existe", 404, "camada_inexistente")["camada"] == "nao_existe"


@pytest.mark.parametrize(
    ("camada", "params"),
    [("benchmarks", {}), ("br_irpf", {"ano": 2019}), ("eua_patrimonio", {"ano": 2010})],
)
def test_combinacao_sem_dados_404(cliente: TestClient, camada: str, params: Any) -> None:
    assert _erro(cliente, camada, 404, "sem_dados", **params)["camada"] == camada


@pytest.mark.parametrize(
    ("camada", "params", "campo"),
    [
        ("eua_renda", {"uf": "SP"}, "query.uf"),  # não se aplica
        ("br_populacao_pc", {"conceito": "RB4"}, "query.conceito"),
        ("br_populacao_pc", {"uf": "ZZ"}, "query.uf"),
        ("br_populacao_pc", {"pontos": 4}, "query.pontos"),
        ("br_populacao_pc", {"pontos": 1001}, "query.pontos"),
        ("br_populacao_pc", {"ano": 2999}, "query.ano"),
        ("br_populacao_pc", {"cor": "azul"}, "query"),  # desconhecido: só o caminho do pai
        ("mundo_bem_estar", {"pais": "ARG"}, "query.pais"),
    ],
)
def test_parametro_invalido_422(cliente: TestClient, camada: str, params: Any, campo: str) -> None:
    # válido no schema mas não nesta camada → entrada_incompativel; violação do schema → entrada_invalida
    incompativel = (camada, campo) in {("eua_renda", "query.uf"), ("br_populacao_pc", "query.conceito")}
    corpo = _erro(
        cliente, camada, 422, "entrada_incompativel" if incompativel else "entrada_invalida", **params
    )
    assert [e["campo"] for e in corpo["detalhe"]["erros"]] == [campo]


# ---------- recorte inexistente na camada: 404 em vez de 200 com a série em "indisponiveis" ----------


@pytest.mark.parametrize(
    ("camada", "params"),
    [
        ("eua_patrimonio", {"faixa_etaria": "99-120"}),
        ("br_condicional", {"uf": "SP", "sexo": "masculino", "faixa_etaria": "99-120"}),
    ],
)
def test_faixa_etaria_inexistente_na_camada_da_404(cliente: TestClient, camada: str, params: Any) -> None:
    corpo = _erro(cliente, camada, 404, "recorte_inexistente", **params)
    assert corpo["camada"] == camada and corpo["detalhe"] is None
    assert "99-120" not in corpo["mensagem"]


def test_recorte_que_existe_em_uma_das_series_segue_com_indisponiveis(cliente: TestClient) -> None:
    corpo = _ok(cliente, "br_condicional", uf="SP", sexo="feminino", faixa_etaria="0-17")
    assert len(corpo["series"]) == 1 and len(corpo["indisponiveis"]) == 1


def test_br_condicional_ambos_os_sexos_com_o_rotulo_da_posicao(cliente: TestClient) -> None:
    corpo = _ok(cliente, "br_condicional", uf="SP", sexo="total", faixa_etaria="35-44")
    rotulos = [s["rotulo"] for s in corpo["series"]]
    sufixo = "35-44 anos, ambos os sexos, São Paulo"
    assert rotulos == [f"renda domiciliar per capita — {sufixo}", f"renda pessoal — {sufixo}"]
    assert corpo["series"][0]["universo"].startswith("entre pessoas de 35 a 44 anos")


def _fatores(release: Release, tabela: str) -> dict[Any, float]:
    import pyarrow.parquet as pq

    linhas = pq.read_table(release.pasta / f"{tabela}.parquet").to_pylist()
    if tabela == "ppc":
        return {r["ano"]: r["fator_ppc"] for r in linhas if r["pais"] == "BRA"}
    return {r["ano"]: r["brl_por_usd"] for r in linhas}


def test_moeda_converte_os_limiares_brasileiros_para_dolar_pela_ppc(
    cliente: TestClient, release: Release
) -> None:
    nativa = _ok(cliente, "br_populacao_pc", ano=2025)["series"][0]
    convertida = _ok(cliente, "br_populacao_pc", ano=2025, moeda="usd")["series"][0]
    ppc = _fatores(release, "ppc")[2025]
    assert nativa["moeda"] == "BRL" and nativa["conversao"] is None and nativa["fonte_conversao"] is None
    assert convertida["moeda"] == "USD"
    for a, b in zip(nativa["pontos"], convertida["pontos"], strict=True):
        assert b["percentil"] == a["percentil"]
        assert b["valor"] == pytest.approx(a["valor"] / ppc, rel=1e-12)
    assert "PPC de consumo privado de 2025" in convertida["conversao"]
    assert convertida["fonte_conversao"]["dataset_id"] == "WB_WDI_PA_NUS_PRVT_PP"
    assert convertida["ultimo_percentil"] == nativa["ultimo_percentil"]


def test_moeda_converte_os_limiares_americanos_para_real_pelo_cambio(
    cliente: TestClient, release: Release
) -> None:
    nativa = _ok(cliente, "eua_renda")["series"][0]
    convertida = _ok(cliente, "eua_renda", moeda="brl", conversao="cambio")["series"][0]
    cambio = _fatores(release, "cambio")[2025]
    assert convertida["moeda"] == "BRL"
    for a, b in zip(nativa["pontos"], convertida["pontos"], strict=True):
        assert b["valor"] == pytest.approx(a["valor"] * cambio, rel=1e-12)
    assert "PTAX média de 2025" in convertida["conversao"]
    assert convertida["fonte_conversao"]["dataset_id"] == "BCB_SGS_3694"


def test_moeda_igual_a_nativa_nao_converte(cliente: TestClient) -> None:
    serie = _ok(cliente, "eua_patrimonio", moeda="usd")["series"][0]
    assert serie["moeda"] == "USD" and serie["conversao"] is None


def test_moeda_em_camada_sem_reais_nem_dolares_e_incompativel(cliente: TestClient) -> None:
    corpo = _erro(cliente, "mundo_bem_estar", 422, "entrada_incompativel", moeda="brl")
    assert {"campo": "query.moeda", "mensagem": "não se aplica a esta camada"} in corpo["detalhe"]["erros"]
    corpo = _erro(cliente, "br_irpf", 422, "entrada_incompativel", conversao="cambio")
    assert {"campo": "query.conversao", "mensagem": "só com moeda"} in corpo["detalhe"]["erros"]


def test_post_com_o_recorte_no_corpo_responde_como_o_get_e_sem_cache(cliente: TestClient) -> None:
    params = {"faixa_etaria": "35-44", "sexo": "masculino", "uf": "SP", "pontos": 50}
    get = cliente.get("/api/v1/distribuicoes/br_condicional", params=params)
    post = cliente.post("/api/v1/distribuicoes/br_condicional", json=params)
    assert get.status_code == post.status_code == 200, post.text
    assert post.json() == get.json()
    assert post.headers["cache-control"] == "no-store"


def test_post_recusa_parametro_incompativel_e_chave_desconhecida_no_corpo(cliente: TestClient) -> None:
    r = cliente.post("/api/v1/distribuicoes/eua_renda", json={"uf": "SP"})
    assert r.status_code == 422
    assert r.json()["detalhe"]["erros"] == [{"campo": "corpo.uf", "mensagem": "não se aplica a esta camada"}]
    r = cliente.post("/api/v1/distribuicoes/br_condicional", json={"sexo": "masculino", "renda": 1})
    assert r.status_code == 422
    assert r.json()["codigo"] == "entrada_invalida"
