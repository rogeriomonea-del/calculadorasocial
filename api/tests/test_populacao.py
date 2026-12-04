"""Tamanho do universo de cada distribuição e quantas pessoas ficam abaixo do perfil."""

import pytest
from fastapi.testclient import TestClient

from app.engine.camadas import br_populacao_pessoal
from app.engine.camadas._comum import com_populacao
from app.engine.tipos import Filtros, ItemResultado, Perfil, Populacao, Resultado
from app.services.release import Release
from tests.fakes import FakeDados, fonte

PERFIL = {
    "renda_familiar_mensal": 10000,
    "renda_pessoal_mensal": 6000,
    "pessoas_na_familia": 3,
    "idade": 35,
    "sexo": "masculino",
    "uf": "SP",
    "bens": 800000,
    "dividas": 100000,
}


def _item(resultado: Resultado) -> ItemResultado:
    return ItemResultado("Brasil", 1.0, resultado, None, 2025, "BRL", "x")


def test_abaixo_e_o_percentil_vezes_o_total() -> None:
    pop = Populacao(total=200_000_000, unidade="pessoas", fonte=fonte("X", 2025))
    item = com_populacao(_item(Resultado(disponivel=True, percentil=87.5)), pop)
    assert item.populacao is not None
    assert item.populacao.abaixo == 175_000_000
    assert item.populacao.total == 200_000_000


@pytest.mark.parametrize(
    "resultado",
    [
        Resultado(disponivel=True, cauda_aberta=True, rotulo="acima de P99"),
        Resultado(disponivel=True, faixa=(5.0, 84.0), rotulo="entre P5 e P84"),
        Resultado(disponivel=False, motivo="sem dados"),
    ],
)
def test_sem_percentil_pontual_nao_ha_abaixo(resultado: Resultado) -> None:
    pop = Populacao(total=1000, unidade="pessoas", fonte=fonte("X", 2025))
    item = com_populacao(_item(resultado), pop)
    assert item.populacao is not None and item.populacao.abaixo is None


def test_camada_anexa_a_populacao_da_distribuicao() -> None:
    dados = FakeDados()
    d = dados.adicionar(br_populacao_pessoal.DS, 2025, [(50.0, 1000.0), (100.0, 5000.0)])
    dados.populacoes[(br_populacao_pessoal.DS, 2025, "Brasil", "total", "total")] = Populacao(
        total=1000, unidade="pessoas", fonte=d.fonte, n_amostra=50
    )
    perfil = Perfil(renda_pessoal_mensal=1000)
    filtros = Filtros(data_referencia=(2025, 6))
    rc = br_populacao_pessoal.CAMADA.calcular(perfil, filtros, dados)
    brasil = rc.resultados[0]
    assert brasil.populacao is not None
    assert brasil.populacao.n_amostra == 50
    assert brasil.resultado.percentil is not None
    assert brasil.populacao.abaixo == pytest.approx(brasil.resultado.percentil * 10)


def test_sem_contagem_no_release_nao_ha_populacao() -> None:
    dados = FakeDados()
    dados.adicionar(br_populacao_pessoal.DS, 2025, [(50.0, 1000.0), (100.0, 5000.0)])
    rc = br_populacao_pessoal.CAMADA.calcular(
        Perfil(renda_pessoal_mensal=1000), Filtros(data_referencia=(2025, 6)), dados
    )
    assert rc.resultados[0].populacao is None


# --- release real ---------------------------------------------------------------------------


def _itens(cliente: TestClient, **filtros: object) -> dict[str, dict[str, dict]]:
    r = cliente.post("/api/v1/posicao", json={"perfil": PERFIL, "filtros": filtros})
    assert r.status_code == 200
    return {c["camada"]: {i["rotulo"]: i for i in c["resultados"]} for c in r.json()["camadas"]}


def test_populacoes_do_release(cliente: TestClient) -> None:
    itens = _itens(cliente)
    irpf = itens["br_irpf"]["Brasil"]["populacao"]
    assert irpf["total"] == 41_676_499  # soma dos centis da RFB, sem as linhas agregadas 100 e 110
    assert irpf["unidade"] == "declarantes"

    pc = itens["br_populacao_pc"]["Brasil"]["populacao"]  # SIDRA 7438 2025: contagem da PNADC 2025
    assert pc["total"] == pytest.approx(212_624_284.8, rel=1e-6)
    assert pc["fonte"]["dataset_id"] == "IBGE_PNADC_2025_RDPC"
    assert pc["nota"]

    condicional = next(iter(itens["br_condicional"].values()))["populacao"]
    assert condicional["n_amostra"] > 100
    assert condicional["total"] > 0

    mundo = itens["mundo_bem_estar"]["mundo"]["populacao"]
    assert mundo["total"] > 7e9 and mundo["unidade"] == "pessoas"

    for camada in ("br_irpf", "br_populacao_pc", "mundo_bem_estar"):
        for item in itens[camada].values():
            pop, r = item["populacao"], item["resultado"]
            if pop is None or r["percentil"] is None:
                continue
            assert pop["abaixo"] == pytest.approx(pop["total"] * r["percentil"] / 100, rel=1e-9)


def test_sidra_fora_de_2025_nao_tem_populacao(cliente: TestClient) -> None:
    itens = _itens(cliente, ano=2019)
    assert itens["br_populacao_pc"]["Brasil"]["populacao"] is None


def test_release_nao_conta_linhas_agregadas(release: Release) -> None:
    d = release.distribuicao("RFB_CENTIS_AC2024_RB4")
    assert d is not None
    pop = release.populacao(d)
    assert pop is not None and pop.total == 41_676_499
