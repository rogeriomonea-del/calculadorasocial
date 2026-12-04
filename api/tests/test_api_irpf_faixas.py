"""GET /api/v1/irpf/faixas-topo: as 8 faixas mais altas do IRPF; cada número existe no parquet."""

from itertools import pairwise
from typing import Any

import pyarrow.parquet as pq
import pytest
from fastapi.testclient import TestClient

from app.services.release import Release

URL = "/api/v1/irpf/faixas-topo"
DATASET_TAB11 = "RFB_GN_AC2024_TAB11"


def _brasil(release: Release) -> list[dict[str, Any]]:
    linhas = pq.read_table(release.pasta / "faixas_irpf.parquet").to_pylist()
    return sorted((r for r in linhas if r["recorte_geo"] == "Brasil"), key=lambda r: r["ordem"], reverse=True)


def _total_tab11(release: Release) -> int:
    linhas = pq.read_table(release.pasta / "benchmarks_irpf.parquet").to_pylist()
    (total,) = {
        r["n_declarantes"]
        for r in linhas
        if r["dataset_id"] == DATASET_TAB11
        and r["recorte_geo"] == "Brasil"
        and r["variavel"] == "rendimento_total"
    }
    return int(total)


@pytest.fixture(scope="module")
def corpo(cliente: TestClient) -> Any:
    r = cliente.get(URL)
    assert r.status_code == 200, r.text
    return r.json()


def test_200_com_os_campos(corpo: Any) -> None:
    assert set(corpo) == {"faixas", "fonte", "total_declarantes", "salario_minimo", "lacunas"}
    assert len(corpo["faixas"]) == 8
    for f in corpo["faixas"]:
        assert set(f) == {
            "faixa", "limite_inf_sm", "limite_sup_sm", "limite_inf_brl_ano", "limite_sup_brl_ano",
            "declarantes", "participacao", "acumulado_desde_o_topo", "aberta", "suprimido",
            "n_celulas_suprimidas",
        }  # fmt: skip
    assert set(corpo["fonte"]) == {"id", "titulo", "url", "ano"}
    assert set(corpo["salario_minimo"]) == {"valor", "fonte", "ano"}
    assert {x["codigo"] for x in corpo["lacunas"]} >= {
        "faixa_aberta",
        "celulas_suprimidas",
        "posicao_na_faixa_nao_observada",
        "poucos_declarantes",
    }
    assert all(set(x) == {"codigo", "texto"} and x["texto"] for x in corpo["lacunas"])


def test_da_mais_alta_para_a_mais_baixa_e_so_a_primeira_aberta(corpo: Any) -> None:
    faixas = corpo["faixas"]
    assert faixas[0]["aberta"] is True and faixas[0]["limite_sup_sm"] is None
    assert faixas[0]["limite_sup_brl_ano"] is None
    assert not any(f["aberta"] for f in faixas[1:])
    inferiores = [f["limite_inf_sm"] for f in faixas]
    assert inferiores == sorted(inferiores, reverse=True)
    for acima, abaixo in pairwise(faixas):
        assert abaixo["limite_sup_sm"] == acima["limite_inf_sm"]


def test_soma_dos_declarantes_e_regra_do_acumulado(corpo: Any) -> None:
    faixas, total = corpo["faixas"], corpo["total_declarantes"]
    soma = 0
    for f in faixas:
        soma += f["declarantes"]
        assert f["participacao"] == pytest.approx(f["declarantes"] / total)
        assert f["acumulado_desde_o_topo"] == pytest.approx(soma / total)
    assert faixas[0]["acumulado_desde_o_topo"] == pytest.approx(faixas[0]["participacao"])
    acumulados = [f["acumulado_desde_o_topo"] for f in faixas]
    assert acumulados == sorted(acumulados) and acumulados[-1] <= 1
    assert soma <= total


def test_rastreabilidade_cada_numero_servido_existe_no_parquet(corpo: Any, release: Release) -> None:
    brasil = _brasil(release)
    assert len(brasil) == 17
    topo = brasil[:8]
    assert [f["faixa"] for f in corpo["faixas"]] == [r["faixa"] for r in topo]
    for f, r in zip(corpo["faixas"], topo, strict=True):
        assert f["limite_inf_sm"] == r["limite_inf_sm"]
        assert f["limite_sup_sm"] == r["limite_sup_sm"]
        assert f["limite_inf_brl_ano"] == r["limite_inf_brl_ano"]
        assert f["limite_sup_brl_ano"] == r["limite_sup_brl_ano"]
        assert f["declarantes"] == r["n_declarantes"]
        assert f["aberta"] == r["aberta"]
        assert f["suprimido"] == r["suprimido"]
        assert f["n_celulas_suprimidas"] == r["n_celulas_suprimidas"]
    assert corpo["total_declarantes"] == _total_tab11(release)
    r0 = topo[0]
    assert corpo["fonte"] == {
        "id": r0["dataset_id"],
        "titulo": r0["texto_cabecalho_faixa"],
        "url": r0["url"],
        "ano": r0["ano_ref"],
    }
    assert corpo["salario_minimo"] == {
        "valor": r0["salario_minimo_brl_mes"],
        "fonte": r0["salario_minimo_fonte"],
        "ano": r0["ano_ref"],
    }
    # o limite em R$ é o salário mínimo mensal x 12 x o limite em salários mínimos
    for r in topo:
        assert r["limite_inf_brl_ano"] == pytest.approx(r["limite_inf_sm"] * r["salario_minimo_brl_mes"] * 12)


def test_lacunas_so_com_o_que_os_dados_sustentam(corpo: Any, release: Release) -> None:
    brasil = _brasil(release)
    por_codigo = {x["codigo"]: x["texto"] for x in corpo["lacunas"]}
    total = _total_tab11(release)
    publicados = sum(r["n_declarantes"] for r in brasil)
    suprimidas = sum(r["n_celulas_suprimidas"] for r in brasil)
    assert suprimidas > 0 and total > publicados  # a Tab8 tem células "x"
    milhar = lambda n: f"{n:,}".replace(",", ".")  # noqa: E731
    texto = por_codigo["celulas_suprimidas"]
    assert f"{suprimidas} célula" in texto and milhar(total - publicados) in texto
    n_topo = brasil[0]["n_declarantes"]
    assert f"{milhar(n_topo)} declarantes em {milhar(total)}" in por_codigo["poucos_declarantes"]
    assert f"1/{milhar(n_topo)}" in por_codigo["poucos_declarantes"]
    assert (
        "teto" in por_codigo["faixa_aberta"] and "interpolada" in por_codigo["posicao_na_faixa_nao_observada"]
    )


def test_etag_e_cache_como_os_outros_get(cliente: TestClient) -> None:
    r = cliente.get(URL)
    etag = r.headers["etag"]
    assert etag and r.headers["cache-control"].startswith("public")
    nao_modificado = cliente.get(URL, headers={"If-None-Match": etag})
    assert nao_modificado.status_code == 304 and nao_modificado.headers["etag"] == etag
    assert cliente.get(URL).headers["etag"] == etag
    assert cliente.get("/api/v1/metadados/release").headers["etag"] != etag


def test_release_sem_a_tabela_responde_404(release: Release, tmp_path: Any) -> None:
    import copy

    from app.config import Config
    from app.main import create_app

    sem = copy.copy(release)
    sem.pasta = tmp_path  # sem faixas_irpf.parquet
    sem._faixas_irpf = None
    with TestClient(create_app(sem, Config(rate_limit=0))) as c:
        r = c.get(URL)
    assert r.status_code == 404 and r.json()["codigo"] == "sem_dados"
