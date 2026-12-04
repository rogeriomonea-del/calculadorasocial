"""GET /liquidez e POST /liquidez/comparacao: cada número existe nos parquets do release."""

import logging
import math
from typing import Any

import pyarrow.parquet as pq
import pytest
from fastapi.testclient import TestClient

from app.config import Config
from app.engine.percentil import percentil
from app.engine.tipos import Distribuicao
from app.main import create_app
from app.services.release import Release

URL = "/api/v1/liquidez"
POST = f"{URL}/comparacao"
CODIGOS = [
    "meses_de_renda",
    "fatia_liquida",
    "vs_media_da_sua_renda",
    "vs_media_top1",
    "limiar_private",
    "eua_ativos_financeiros",
]
REFERENCIA = {"renda_pessoal_mensal": 6000, "bens": 800000, "dividas": 100000}
SEM = "Informe seus investimentos para ver isto"


def _tabela(release: Release, nome: str) -> list[dict[str, Any]]:
    return pq.read_table(release.pasta / f"{nome}.parquet").to_pylist()


def _centil(release: Release, codigo: int) -> dict[str, Any]:
    return next(r for r in _tabela(release, "financeiros_centil") if int(r["codigo_centil"]) == codigo)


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


def test_get_campos(corpo: Any) -> None:
    assert set(corpo) == {"brasil", "eua", "lacunas"}
    assert set(corpo["brasil"]) == {
        "marcos",
        "segmentos_varejo",
        "financeiros_por_centil_de_renda",
        "bens_por_tipo",
    }
    assert [m["codigo"] for m in corpo["brasil"]["marcos"]] == ["investe", "so_poupanca", "private"]
    assert set(corpo["eua"]) == {"fin", "liq", "conversoes"}


def test_get_marcos_contra_os_parquets(corpo: Any, release: Release) -> None:
    raio = {r["indicador"]: r for r in _tabela(release, "raio_x_investidor")}
    privado = {r["indicador"]: r for r in _tabela(release, "liquidez_private")}
    investe, poupanca, private = corpo["brasil"]["marcos"]
    assert investe["pessoas"] == raio["investe_pessoas"]["valor"]
    assert investe["fracao_da_populacao_adulta"] == pytest.approx(raio["investe_pct"]["valor"] / 100)
    assert investe["limiar_brl"] is None and investe["aproximado"] is True
    assert investe["pagina"] == 8 and investe["trecho"] == raio["investe_pct"]["trecho"]
    assert investe["fonte"]["id"] == "ANBIMA_RAIO_X_8" and investe["fonte"]["url"]
    assert poupanca["fracao_da_populacao_adulta"] == pytest.approx(0.20)
    assert private["limiar_brl"] == 5_000_000
    assert private["pessoas"] == privado["cpfs_distintos"]["valor"] == 212368
    populacao = raio["populacao_16_mais"]["valor"]
    assert private["fracao_da_populacao_adulta"] == pytest.approx(212368 / populacao)
    assert private["aproximado"] is True
    assert "capacidade financeira" in private["trecho"]
    texto = " ".join(private["avisos"])
    assert "pessoas jurídicas" in texto and "avaliada pela instituição" in texto and "÷" in texto


def test_get_varejo(corpo: Any, release: Release) -> None:
    v = corpo["brasil"]["segmentos_varejo"]
    dados = [r for r in _tabela(release, "liquidez_varejo") if r["nivel"] != "metadado"]
    assert len(v["linhas"]) == len(dados) == 13
    for linha, r in zip(v["linhas"], dados, strict=True):
        assert (linha["segmento"], linha["produto"]) == (r["segmento"], r["produto"])
        assert linha["volume_brl"] == r["volume_brl"] and linha["contas"] == r["contas"]
        assert linha["volume_medio_por_conta_brl"] == pytest.approx(r["volume_brl"] / r["contas"])
        assert linha["contas_sao_cpfs"] is False and linha["dupla_contagem"] is True
    assert "pelas próprias instituições" in v["criterio_de_alta_renda"]["trecho"]
    assert "por conta, não por pessoa" in " ".join(v["avisos"])


def test_get_centis_e_bens(corpo: Any, release: Release) -> None:
    f = corpo["brasil"]["financeiros_por_centil_de_renda"]
    assert [c["codigo_centil"] for c in f["centis"]] == list(range(1, 101))
    assert [c["codigo_centil"] for c in f["topo"]] == [110, 120]
    for c in (*f["centis"][:1], f["centis"][49], f["centis"][99], *f["topo"]):
        r = _centil(release, c["codigo_centil"])
        assert c["media_aplicacoes_por_declarante_brl"] == r["media_financeiros_por_contribuinte_brl"]
        assert c["limite_superior_renda_brl"] == r["limite_sup_rb4_brl"]
        assert c["n_declarantes"] == int(r["n_contribuintes"])
    assert f["topo"][0]["centil_inf"] == 99.9 and f["topo"][1]["centil_inf"] == 99.99
    b = corpo["brasil"]["bens_por_tipo"]
    tabela = _tabela(release, "bens_por_tipo")
    assert len(b["itens"]) == len(tabela)
    assert sum(i["valor_total_brl"] for i in b["itens"]) == pytest.approx(
        sum(r["valor_total_brl"] for r in tabela)
    )
    assert b["fonte"]["id"] == tabela[0]["dataset_id"]


def test_get_eua_contra_distribuicoes(corpo: Any, release: Release) -> None:
    taxas = {c["modo"]: c["taxa"] for c in corpo["eua"]["conversoes"]}
    assert set(taxas) == {"ppc", "cambio"}
    assert taxas["cambio"] == release.cambio_anual(2025)
    for chave, ds in (("fin", "FED_SCF_2025_MICRO_FIN"), ("liq", "FED_SCF_2025_MICRO_LIQ")):
        brutas = {
            r["percentil_sup"]: r["valor"]
            for r in _tabela(release, "distribuicoes")
            if r["dataset_id"] == ds and r["faixa_idade"] == "total"
        }
        e = corpo["eua"][chave]
        assert [p["percentil"] for p in e["percentis"]] == [10, 25, 50, 75, 90, 95, 99]
        for p in e["percentis"]:
            assert p["valor_usd"] == brutas[float(p["percentil"])]
            for modo, taxa in taxas.items():
                assert p["valor_brl"][modo] == pytest.approx(p["valor_usd"] * taxa)
        assert e["fonte"]["id"] == ds and "famílias" in e["universo"]
        assert 0 < e["fracao_de_familias_com_zero"] < 0.1
    assert corpo["eua"]["fin"]["fracao_de_familias_com_zero"] == pytest.approx(0.0111)
    assert "aposentadoria" in " ".join(corpo["eua"]["fin"]["avisos"])


def test_get_lacunas(corpo: Any) -> None:
    codigos = [lacuna["codigo"] for lacuna in corpo["lacunas"]]
    assert codigos == [
        "sem_distribuicao_publica",
        "contas_nao_sao_pessoas",
        "alta_renda_sem_piso",
        "private_inclui_pj_no_volume",
        "receita_ordena_por_renda",
        "declarado_ao_custo",
        "fgc_nao_obtido",
    ]
    assert all(lacuna["texto"] for lacuna in corpo["lacunas"])


def test_get_cache_etag(cliente: TestClient) -> None:
    r = cliente.get(URL)
    assert "ETag" in r.headers and "public" in r.headers["Cache-Control"]
    assert cliente.get(URL, headers={"If-None-Match": r.headers["ETag"]}).status_code == 304


def _fin(release: Release) -> Distribuicao:
    d = release.distribuicao("FED_SCF_2025_MICRO_FIN", recorte_geo="Estados Unidos")
    assert d is not None
    return d


def test_post_perfil_de_referencia(cliente: TestClient, release: Release) -> None:
    corpo, it = _itens(cliente, {**REFERENCIA, "investimentos": 150000})
    assert it["meses_de_renda"]["valor"] == pytest.approx(25.0)
    assert "25,0 meses" in it["meses_de_renda"]["explicacao"]
    assert it["fatia_liquida"]["valor"] == pytest.approx(150000 / 800000 * 100)
    assert it["fatia_liquida"]["unidade"] == "%"
    deflator = release.indice_ipca_mensal(2024, 12)
    assert deflator is not None
    base = release.ipca_mais_recente()[2]
    inv_2024 = 150000 * deflator / base
    top = _centil(release, 100)["media_financeiros_por_contribuinte_brl"]
    assert it["vs_media_top1"]["valor"] == pytest.approx(inv_2024 / top)
    assert it["vs_media_top1"]["referencia"]["valor"] == top
    # o centil de renda: o da posição de 72.000/ano entre declarantes (mesma rotina da br_irpf)
    posicao = cliente.post("/api/v1/posicao", json={"perfil": REFERENCIA}).json()
    camada = next(c for c in posicao["camadas"] if c["camada"] == "br_irpf")
    p = camada["resultados"][0]["resultado"]["percentil"]
    centil = _centil(release, max(1, math.ceil(p)))
    media = centil["media_financeiros_por_contribuinte_brl"]
    mine = it["vs_media_da_sua_renda"]
    assert mine["valor"] == pytest.approx(inv_2024 / media)
    assert mine["referencia"]["valor"] == media
    assert f"centil {max(1, math.ceil(p))}" in mine["explicacao"]
    for i in (mine, it["vs_media_top1"]):
        assert "média, não a mediana" in " ".join(i["avisos"])
        assert "poucos saldos muito altos" in " ".join(i["avisos"])
    assert it["limiar_private"]["valor"] == pytest.approx(5_000_000 - 150000)
    assert (
        "R$ 4.850.000" in it["limiar_private"]["explicacao"]
        and "212.368" in it["limiar_private"]["explicacao"]
    )
    assert "capacidade financeira" in " ".join(it["limiar_private"]["avisos"])
    # EUA: mesma função de percentil sobre o dólar convertido pela mesma rotina da camada eua_patrimonio
    eua = it["eua_ativos_financeiros"]
    taxa = corpo["conversao"]["taxa"]
    assert corpo["conversao"]["modo"] == "ppc" and corpo["conversao"]["ano"] == 2025
    d = _fin(release)
    esperado = percentil(inv_2024_media(release, 150000) / taxa, d)
    assert eua["valor"] == pytest.approx(esperado.percentil)
    assert eua["unidade"] == "percentil"
    assert "aposentadoria" in " ".join(eua["avisos"]) and "famílias" in " ".join(eua["avisos"])
    for i in it.values():
        assert i["disponivel"] is True and i["explicacao"] and i["motivo"] is None


def inv_2024_media(release: Release, valor: float) -> float:
    """R$ de hoje para a média de 2025 (a base de preço do SCF), como a camada faz."""
    media = release.indice_ipca_anual(2025)
    assert media is not None
    return valor * media / release.ipca_mais_recente()[2]


def test_post_acima_do_private(cliente: TestClient) -> None:
    _, it = _itens(cliente, {**REFERENCIA, "investimentos": 6_000_000})
    p = it["limiar_private"]
    assert p["valor"] == 0 and "atingem o piso" in p["explicacao"] and "212.368" in p["explicacao"]
    assert it["fatia_liquida"]["disponivel"] is False
    assert it["fatia_liquida"]["motivo"] == "investimentos maiores que os bens informados"
    assert it["meses_de_renda"]["valor"] == pytest.approx(1000)
    assert it["eua_ativos_financeiros"]["disponivel"] is True


def test_post_cauda_vira_acima_de(cliente: TestClient) -> None:
    _, it = _itens(cliente, {"investimentos": 1e11})
    eua = it["eua_ativos_financeiros"]
    assert eua["valor"] is None and eua["rotulo"].startswith("acima de P")
    assert eua["rotulo"] in eua["explicacao"]


def test_post_sem_investimentos_tudo_indisponivel(cliente: TestClient) -> None:
    corpo, it = _itens(cliente, REFERENCIA)
    for i in it.values():
        assert i["disponivel"] is False and i["motivo"] == SEM
        assert i["valor"] is None and i["explicacao"] is None
    assert corpo["conversao"] is None


def test_post_dados_parciais(cliente: TestClient) -> None:
    _, it = _itens(cliente, {"investimentos": 1000})
    assert it["meses_de_renda"]["motivo"] == "Informe sua renda pessoal mensal para ver isto"
    assert it["fatia_liquida"]["motivo"] == "Informe seus bens para ver isto"
    assert it["vs_media_da_sua_renda"]["disponivel"] is False
    assert it["vs_media_top1"]["disponivel"] is True and it["limiar_private"]["disponivel"] is True
    _, zero = _itens(cliente, {"investimentos": 0, "renda_pessoal_mensal": 0, "bens": 0})
    assert zero["meses_de_renda"]["disponivel"] is False


def test_post_investimentos_maiores_que_bens(cliente: TestClient) -> None:
    _, it = _itens(cliente, {"investimentos": 900000, "bens": 800000})
    assert it["fatia_liquida"]["disponivel"] is False
    assert "investimentos maiores que os bens" in it["fatia_liquida"]["motivo"]


def test_post_sem_cache_e_corpo_invalido(cliente: TestClient) -> None:
    r = cliente.post(POST, json={"perfil": {**REFERENCIA, "investimentos": 1}})
    assert r.headers["Cache-Control"] == "no-store" and "ETag" not in r.headers
    assert cliente.post(POST, json={"perfil": {"investimentos": -1}}).status_code == 422
    assert cliente.post(POST, json={"perfil": {}, "extra": 1}).status_code == 422


def test_posicao_nao_muda_com_investimentos(cliente: TestClient) -> None:
    perfil = {**REFERENCIA, "idade": 35, "uf": "SP", "renda_familiar_mensal": 10000, "pessoas_na_familia": 3}
    sem = cliente.post("/api/v1/posicao", json={"perfil": perfil})
    com = cliente.post("/api/v1/posicao", json={"perfil": {**perfil, "investimentos": 150000}})
    assert sem.status_code == com.status_code == 200
    assert sem.json() == com.json()


def test_log_nao_contem_valores_do_perfil(release: Release, caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.DEBUG)
    perfil = {
        "renda_pessoal_mensal": 7654321.12,
        "bens": 98765432.1,
        "dividas": 1357913.5,
        "investimentos": 2468013.57,
    }
    with TestClient(create_app(release, Config(rate_limit=0))) as c:
        assert c.post(POST, json={"perfil": perfil}).status_code == 200
        assert c.post(POST, json={"perfil": {**perfil, "investimentos": -2468013.57}}).status_code == 422
        assert c.post("/api/v1/posicao", json={"perfil": perfil}).status_code == 200
    servidor = [r for r in caplog.records if not r.name.startswith(("httpx", "httpcore"))]
    texto = "\n".join(f"{r.name} {r.getMessage()} {r.args!r}" for r in servidor)
    assert any(r.name == "app.acesso" for r in caplog.records)
    for marcado in ("7654321", "98765432", "1357913", "2468013", "?"):
        assert marcado not in texto, marcado
