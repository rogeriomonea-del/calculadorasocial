"""Camada br_populacao_pessoal: renda pessoal na PNADC 2025 (total/total), Brasil e UF."""

import pytest

from app.engine.camadas.br_populacao_pessoal import CAMADA
from app.engine.tipos import Filtros, Perfil
from app.services.release import Release
from tests.fakes import FakeDados

DS = "IBGE_PNADC_2025_PESSOAL"


def _dados() -> FakeDados:
    dados = FakeDados()
    dados.adicionar(DS, 2025, [(1.0, 0.0), (50.0, 1600.0), (90.0, 4000.0)])
    dados.adicionar(DS, 2025, [(1.0, 0.0), (50.0, 1000.0), (90.0, 1600.0)], recorte_geo="Bahia")
    # recortes por faixa e sexo não podem ser usados por esta camada
    dados.adicionar(DS, 2025, [(50.0, 1.0)], faixa_idade="25-34", sexo="feminino")
    return dados


def test_metadados() -> None:
    assert CAMADA.id == "br_populacao_pessoal"
    assert CAMADA.entradas == ("renda_pessoal_mensal",)
    assert CAMADA.datasets == (DS,)


def test_brasil_e_uf_no_recorte_total() -> None:
    perfil = Perfil(renda_pessoal_mensal=2000.0, uf="BA", idade=30, sexo="feminino")
    dados = _dados()
    rc = CAMADA.calcular(perfil, Filtros(), dados)
    assert rc.disponivel
    brasil, uf = rc.resultados
    assert brasil.rotulo == "Brasil"
    assert brasil.valor_usado == pytest.approx(1600.0)
    assert brasil.resultado.percentil == pytest.approx(50.0)
    assert brasil.conversoes == ("deflacionado de 10/2026 para a média de 2025 pelo IPCA (fator 0,8000)",)
    assert uf.rotulo == "Bahia"
    assert uf.resultado.percentil == pytest.approx(90.0)
    assert {(c["faixa_idade"], c["sexo"]) for c in dados.chamadas} == {("total", "total")}


def test_sem_uf_e_uf_inexistente() -> None:
    _, sem = CAMADA.calcular(Perfil(renda_pessoal_mensal=100.0), Filtros(), _dados()).resultados
    assert sem.resultado.motivo == "preencha UF para ver isto"
    _, xx = CAMADA.calcular(Perfil(renda_pessoal_mensal=100.0, uf="XX"), Filtros(), _dados()).resultados
    assert xx.resultado.motivo == "UF informada não existe"


def test_ano_sem_dados() -> None:
    rc = CAMADA.calcular(Perfil(renda_pessoal_mensal=100.0, uf="BA"), Filtros(ano=2024), _dados())
    assert not rc.disponivel
    assert rc.motivo == "sem dados de 2024 para este recorte"


def test_release_real(release: Release) -> None:
    rc = CAMADA.calcular(Perfil(renda_pessoal_mensal=3000.0, uf="BA"), Filtros(), release)
    assert rc.disponivel
    brasil, ba = rc.resultados
    assert ba.rotulo == "Bahia"
    for item in (brasil, ba):
        assert item.resultado.percentil is not None
        assert 50.0 < item.resultado.percentil < 95.0
        assert item.fonte is not None
        assert item.fonte.dataset_id == DS
        assert (item.ano, item.moeda, item.base_preco) == (2025, "BRL", "precos_medios_2025")
    assert ba.resultado.percentil > brasil.resultado.percentil  # renda na Bahia é menor que a do país
