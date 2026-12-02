"""GET /api/v1/referencias/{camada}: médias e medianas publicadas por faixa etária, numa chamada só."""

from typing import Any

import pyarrow.parquet as pq
import pytest
from fastapi.testclient import TestClient

from app.services.release import Release

URL = "/api/v1/referencias"
FAIXAS_GN = ["0-18", "19-30", "31-40", "41-50", "51-60", "61-70", "71-80", "81+"]
FAIXAS_SCF = ["<35", "35-44", "45-54", "55-64", "65-74", "75+"]


def _ok(cliente: TestClient, caminho: str, **params: Any) -> Any:
    r = cliente.get(f"{URL}/{caminho}", params=params)
    assert r.status_code == 200, r.text
    return r.json()


def _erro(cliente: TestClient, caminho: str, status: int, codigo: str, **params: Any) -> Any:
    r = cliente.get(f"{URL}/{caminho}", params=params)
    assert r.status_code == status, r.text
    corpo = r.json()
    assert set(corpo) == {"codigo", "mensagem", "detalhe", "camada"}
    assert corpo["codigo"] == codigo
    return corpo


def _serie(corpo: Any, variavel: str, estatistica: str, recorte_geo: str = "Brasil") -> Any:
    (serie,) = [
        s
        for s in corpo["series"]
        if s["variavel"] == variavel and s["estatistica"] == estatistica and s["recorte_geo"] == recorte_geo
    ]
    return serie


def _linhas(release: Release, tabela: str, **filtro: Any) -> list[dict[str, Any]]:
    linhas = pq.read_table(release.pasta / f"{tabela}.parquet").to_pylist()
    return [linha for linha in linhas if all(linha[k] == v for k, v in filtro.items())]


def test_grandes_numeros_por_faixa_etaria_batem_com_o_parquet(cliente: TestClient, release: Release) -> None:
    corpo = _ok(cliente, "benchmarks", sexo="masculino")
    assert {s["sexo"] for s in corpo["series"]} == {"masculino"}
    assert corpo["camada"] == "benchmarks" and corpo["disponivel"] is True and corpo["motivo"] is None
    assert any("não é percentil" in a for a in corpo["avisos"])
    linhas = _linhas(
        release,
        "benchmarks_irpf",
        dataset_id="RFB_GN_AC2024_TAB3",
        recorte_geo="Brasil",
        sexo="masculino",
        variavel="rendimento_total",
    )
    esperado = {linha["faixa_idade"]: linha["valor"] for linha in linhas}
    serie = _serie(corpo, "rendimento_total", "media")
    assert [p["faixa_idade"] for p in serie["pontos"]] == FAIXAS_GN  # sem "total" nem "invalida"
    for ponto in serie["pontos"]:
        assert ponto["valor"] == pytest.approx(esperado[ponto["faixa_idade"]], rel=1e-12)
        assert ponto["fonte"]["dataset_id"] == "RFB_GN_AC2024_TAB3"
        assert ponto["fonte"]["localizacao"]
    assert serie["sexo"] == "masculino" and serie["ano"] == 2024
    assert serie["unidade"] == "R$/ano por declarante"
    assert serie["moeda"] == "BRL" and serie["base_preco"] == "corrente_2024"
    variaveis = {s["variavel"] for s in corpo["series"]}
    assert {"rendimento_total", "bens_e_direitos", "dividas_e_onus"} <= variaveis
    assert {s["recorte_geo"] for s in corpo["series"]} == {"Brasil"}


def test_grandes_numeros_com_uf_trazem_a_uf_pelo_nome(cliente: TestClient) -> None:
    corpo = _ok(cliente, "benchmarks", sexo="feminino", uf="sp")
    assert {s["recorte_geo"] for s in corpo["series"]} == {"Brasil", "São Paulo"}
    sp = _serie(corpo, "bens_e_direitos", "media", "São Paulo")
    assert sp["unidade"] == "R$ por declarante (estoque em 31/12)"
    assert sp["rotulo"] == "média de bens e direitos, São Paulo, feminino"
    assert len(sp["pontos"]) == len(FAIXAS_GN)


def test_grandes_numeros_sem_sexo_trazem_os_dois_sexos(cliente: TestClient, release: Release) -> None:
    corpo = _ok(cliente, "benchmarks")
    rendimento = [s for s in corpo["series"] if s["variavel"] == "rendimento_total"]
    assert [s["sexo"] for s in rendimento] == ["masculino", "feminino"]
    (linha,) = _linhas(
        release,
        "benchmarks_irpf",
        dataset_id="RFB_GN_AC2024_TAB3",
        recorte_geo="Brasil",
        sexo="feminino",
        variavel="rendimento_total",
        faixa_idade="31-40",
    )
    ponto = next(p for p in rendimento[1]["pontos"] if p["faixa_idade"] == "31-40")
    assert ponto["valor"] == pytest.approx(linha["valor"], rel=1e-12)
    bens = next(s for s in corpo["series"] if s["variavel"] == "bens_e_direitos")
    assert bens["base_preco"] == "valor_declarado_31dez2024"  # a base que a fonte declara, não a do fluxo


def test_scf_medianas_e_medias_por_idade(cliente: TestClient, release: Release) -> None:
    corpo = _ok(cliente, "eua_patrimonio")
    linhas = _linhas(release, "distribuicoes", dataset_id="FED_SCF_2025_NW_AGE")
    for estatistica in ("mediana", "media"):
        serie = _serie(corpo, "net_worth", estatistica, "Estados Unidos")
        assert [p["faixa_idade"] for p in serie["pontos"]] == FAIXAS_SCF
        esperado = {
            linha["faixa_idade"]: linha["valor"] for linha in linhas if linha["estatistica"] == estatistica
        }
        assert {p["faixa_idade"]: p["valor"] for p in serie["pontos"]} == esperado
        assert serie["moeda"] == "USD" and serie["base_preco"] == "constante_2025" and serie["ano"] == 2025
        assert serie["unidade"] == "US$ por família"
        assert serie["pontos"][0]["fonte"]["dataset_id"] == "FED_SCF_2025_NW_AGE"
    assert _serie(corpo, "net_worth", "mediana", "Estados Unidos")["pontos"][0]["valor"] == 33000


def test_camada_sem_referencias_por_idade_fica_indisponivel_com_motivo(cliente: TestClient) -> None:
    corpo = _ok(cliente, "br_irpf")
    assert corpo["disponivel"] is False and corpo["series"] == []
    assert "referência" in corpo["motivo"]


def test_erros_no_formato_unico(cliente: TestClient) -> None:
    assert _erro(cliente, "nao_existe", 404, "camada_inexistente")["camada"] == "nao_existe"
    corpo = _erro(cliente, "eua_patrimonio", 422, "entrada_incompativel", sexo="feminino")
    assert corpo["detalhe"]["erros"] == [{"campo": "query.sexo", "mensagem": "não se aplica a esta camada"}]
    _erro(cliente, "benchmarks", 422, "entrada_invalida", uf="XX")
    _erro(cliente, "benchmarks", 422, "entrada_invalida", sexo="total")  # a RFB não publica por faixa
    _erro(cliente, "benchmarks", 404, "sem_dados", ano=2019)


def test_post_com_uf_e_sexo_no_corpo_responde_como_o_get_e_sem_cache(cliente: TestClient) -> None:
    params = {"uf": "SP", "sexo": "feminino"}
    get = cliente.get(f"{URL}/benchmarks", params=params)
    post = cliente.post(f"{URL}/benchmarks", json=params)
    assert get.status_code == post.status_code == 200, post.text
    assert post.json() == get.json()
    assert post.headers["cache-control"] == "no-store"
    r = cliente.post(f"{URL}/eua_patrimonio", json={"uf": "SP"})
    assert r.status_code == 422
    assert r.json()["detalhe"]["erros"] == [{"campo": "corpo.uf", "mensagem": "não se aplica a esta camada"}]
