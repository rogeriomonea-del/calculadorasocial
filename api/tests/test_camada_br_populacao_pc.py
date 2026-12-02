"""Camada br_populacao_pc: renda domiciliar per capita na SIDRA 7438, Brasil e UF."""

import pytest

from app.engine.camadas.br_populacao_pc import CAMADA
from app.engine.tipos import Filtros, Perfil
from app.services.release import Release
from tests.fakes import FakeDados

DS = "IBGE_SIDRA_7438"
DEFLACAO_2025 = "deflacionado de 10/2026 para a média de 2025 pelo IPCA (fator 0,8000)"


def _dados() -> FakeDados:
    dados = FakeDados()
    dados.adicionar(DS, 2025, [(50.0, 800.0), (90.0, 2000.0)])
    dados.adicionar(DS, 2025, [(50.0, 400.0), (90.0, 800.0)], recorte_geo="Bahia")
    dados.adicionar(DS, 2024, [(50.0, 750.0), (90.0, 2000.0)])
    return dados


def _perfil(uf: str | None = "BA") -> Perfil:
    return Perfil(renda_familiar_mensal=3000.0, pessoas_na_familia=3, uf=uf)


def test_metadados() -> None:
    assert CAMADA.id == "br_populacao_pc"
    assert CAMADA.entradas == ("renda_familiar_mensal", "pessoas_na_familia")
    assert CAMADA.datasets == (DS,)


def test_brasil_e_uf() -> None:
    rc = CAMADA.calcular(_perfil(), Filtros(), _dados())
    assert rc.disponivel
    assert rc.camada == "br_populacao_pc"
    brasil, uf = rc.resultados
    assert brasil.rotulo == "Brasil"
    assert brasil.valor_usado == pytest.approx(800.0)
    assert brasil.resultado.percentil == pytest.approx(50.0)
    assert brasil.conversoes == ("renda familiar dividida por 3 pessoas", DEFLACAO_2025)
    assert (brasil.ano, brasil.moeda, brasil.base_preco) == (2025, "BRL", "precos_2025")
    assert uf.rotulo == "Bahia"
    assert uf.resultado.percentil == pytest.approx(90.0)
    assert uf.fonte is not None
    assert uf.fonte.dataset_id == DS


def test_ano_do_filtro_deflaciona_para_a_media_desse_ano() -> None:
    rc = CAMADA.calcular(_perfil(None), Filtros(ano=2024), _dados())
    brasil, _ = rc.resultados
    assert brasil.ano == 2024
    assert brasil.valor_usado == pytest.approx(750.0)
    assert brasil.resultado.percentil == pytest.approx(50.0)
    assert brasil.conversoes[-1] == "deflacionado de 10/2026 para a média de 2024 pelo IPCA (fator 0,7500)"


def test_sem_uf_no_perfil_item_uf_pede_a_uf() -> None:
    rc = CAMADA.calcular(_perfil(None), Filtros(), _dados())
    assert rc.disponivel
    _, uf = rc.resultados
    assert not uf.resultado.disponivel
    assert uf.resultado.motivo == "preencha UF para ver isto"


def test_uf_inexistente_deixa_so_o_item_uf_indisponivel() -> None:
    rc = CAMADA.calcular(_perfil("XX"), Filtros(), _dados())
    brasil, uf = rc.resultados
    assert brasil.resultado.disponivel
    assert (uf.rotulo, uf.resultado.disponivel, uf.resultado.motivo) == (
        "UF",
        False,
        "UF informada não existe",
    )


def test_ano_sem_dados_deixa_a_camada_indisponivel() -> None:
    rc = CAMADA.calcular(_perfil(), Filtros(ano=2019), _dados())
    assert not rc.disponivel
    assert rc.motivo == "sem dados de 2019 para este recorte"


def test_release_real(release: Release) -> None:
    rc = CAMADA.calcular(
        Perfil(renda_familiar_mensal=6000.0, pessoas_na_familia=3, uf="SP"), Filtros(), release
    )
    assert rc.disponivel
    brasil, sp = rc.resultados
    assert sp.rotulo == "São Paulo"
    for item in (brasil, sp):
        assert item.resultado.disponivel
        assert item.resultado.percentil is not None
        assert 50.0 < item.resultado.percentil < 95.0  # R$ 2 mil per capita de hoje: acima da mediana
        assert item.fonte is not None
        assert item.fonte.dataset_id == DS
        assert item.fonte.url.startswith("https://")
        assert (item.ano, item.moeda, item.base_preco) == (2025, "BRL", "precos_medios_2025")
        assert "para a média de 2025 pelo IPCA" in item.conversoes[-1]
    assert sp.resultado.percentil < brasil.resultado.percentil  # SP é mais rico que a média


def test_uma_pessoa_no_singular() -> None:
    perfil = Perfil(renda_familiar_mensal=1000.0, pessoas_na_familia=1)
    brasil, _ = CAMADA.calcular(perfil, Filtros(), _dados()).resultados
    assert brasil.conversoes[0] == "renda familiar dividida por 1 pessoa"
