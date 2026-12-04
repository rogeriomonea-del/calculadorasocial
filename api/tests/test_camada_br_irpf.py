"""Camada br_irpf: centis da RFB (ano-calendário 2024) pelo conceito escolhido; UF só no RB4."""

import pytest

from app.engine.camadas.br_irpf import CAMADA
from app.engine.tipos import Filtros, Perfil
from app.services.release import Release
from tests.fakes import FakeDados

DEFLACAO_2024 = "deflacionado de 10/2026 para a média de 2024 pelo IPCA (fator 0,7500)"


def _dados() -> FakeDados:
    dados = FakeDados()
    dados.adicionar("RFB_CENTIS_AC2024_RB4", 2024, [(50.0, 9000.0), (90.0, 90000.0)])
    dados.adicionar("RFB_CENTIS_AC2024_RTB", 2024, [(50.0, 4500.0), (90.0, 9000.0)])
    dados.adicionar("RFB_CENTIS_AC2024_RB4_UF", 2024, [(50.0, 4500.0), (90.0, 9000.0)], recorte_geo="BA")
    return dados


def _perfil(uf: str | None = "BA") -> Perfil:
    return Perfil(renda_pessoal_mensal=1000.0, uf=uf)


def test_metadados() -> None:
    assert CAMADA.id == "br_irpf"
    assert CAMADA.entradas == ("renda_pessoal_mensal",)
    assert "RFB_CENTIS_AC2024_RB4_UF" in CAMADA.datasets
    assert {f"RFB_CENTIS_AC2024_{c}" for c in ("RTB", "RB1", "RB10")} <= set(CAMADA.datasets)


def test_rb4_brasil_e_uf_pela_sigla() -> None:
    rc = CAMADA.calcular(_perfil(), Filtros(), _dados())
    brasil, uf = rc.resultados
    assert brasil.rotulo == "Brasil"
    assert brasil.valor_usado == pytest.approx(9000.0)
    assert brasil.resultado.percentil == pytest.approx(50.0)
    assert brasil.conversoes == ("renda mensal multiplicada por 12", DEFLACAO_2024)
    assert brasil.fonte is not None
    assert brasil.fonte.dataset_id == "RFB_CENTIS_AC2024_RB4"
    assert uf.rotulo == "Bahia"
    assert uf.resultado.percentil == pytest.approx(90.0)
    assert uf.fonte is not None
    assert uf.fonte.dataset_id == "RFB_CENTIS_AC2024_RB4_UF"


def test_outro_conceito_deixa_o_item_uf_indisponivel_com_motivo() -> None:
    rc = CAMADA.calcular(_perfil(), Filtros(conceito_ir="RTB"), _dados())
    assert rc.disponivel
    brasil, uf = rc.resultados
    assert brasil.fonte is not None
    assert brasil.fonte.dataset_id == "RFB_CENTIS_AC2024_RTB"
    assert brasil.resultado.percentil == pytest.approx(90.0)
    assert not uf.resultado.disponivel
    assert uf.resultado.motivo == "a Receita só publica centis por UF no conceito RB4"


def test_sem_uf_e_uf_inexistente() -> None:
    _, sem = CAMADA.calcular(_perfil(None), Filtros(), _dados()).resultados
    assert sem.resultado.motivo == "preencha UF para ver isto"
    _, xx = CAMADA.calcular(_perfil("XX"), Filtros(), _dados()).resultados
    assert xx.resultado.motivo == "UF informada não existe"


def test_conceito_sem_dados() -> None:
    rc = CAMADA.calcular(_perfil(None), Filtros(conceito_ir="RB9"), _dados())
    assert not rc.disponivel
    assert rc.motivo == "sem dados para este recorte; a Receita só publica centis por UF no conceito RB4"


def test_release_real_rb4(release: Release) -> None:
    rc = CAMADA.calcular(Perfil(renda_pessoal_mensal=10000.0, uf="SP"), Filtros(), release)
    assert rc.disponivel
    brasil, sp = rc.resultados
    assert sp.rotulo == "São Paulo"
    for item in (brasil, sp):
        assert item.resultado.percentil is not None
        assert 50.0 < item.resultado.percentil < 95.0
        assert item.fonte is not None
        assert (item.ano, item.moeda, item.base_preco) == (2024, "BRL", "corrente_2024")
    assert sp.fonte is not None
    assert sp.fonte.dataset_id == "RFB_CENTIS_AC2024_RB4_UF"


def test_release_real_rb9_renda_zero_e_plato(release: Release) -> None:
    rc = CAMADA.calcular(Perfil(renda_pessoal_mensal=0.0, uf="SP"), Filtros(conceito_ir="RB9"), release)
    brasil, uf = rc.resultados
    r = brasil.resultado
    assert r.disponivel
    assert r.faixa is not None
    assert r.faixa[0] == 0.0
    assert r.percentil == r.faixa[1]
    assert r.percentil is not None
    assert r.percentil > 10.0
    assert r.avisos  # empate no platô
    assert uf.resultado.motivo == "a Receita só publica centis por UF no conceito RB4"


def test_release_real_acima_do_ultimo_limiar(release: Release) -> None:
    brasil, _ = CAMADA.calcular(Perfil(renda_pessoal_mensal=1e8), Filtros(), release).resultados
    assert brasil.resultado.cauda_aberta
    assert brasil.resultado.percentil is None
    assert brasil.resultado.rotulo == "acima de P99,99"


def test_rb10_nao_e_renda_e_fica_indisponivel_com_motivo() -> None:
    dados = _dados()
    dados.adicionar("RFB_CENTIS_AC2024_RB10", 2024, [(50.0, 4500.0), (99.0, 16754.0)])
    rc = CAMADA.calcular(_perfil(), Filtros(conceito_ir="RB10"), dados)
    brasil, _ = rc.resultados
    assert not rc.disponivel
    assert not brasil.resultado.disponivel
    assert brasil.resultado.motivo is not None
    assert "desconto simplificado" in brasil.resultado.motivo


@pytest.mark.parametrize("conceito", ["RB5", "RB8", "RB9"])
def test_conceitos_parciais_avisam_que_a_medida_nao_e_a_renda_informada(conceito: str) -> None:
    dados = _dados()
    dados.adicionar(f"RFB_CENTIS_AC2024_{conceito}", 2024, [(50.0, 4500.0), (90.0, 9000.0)])
    rc = CAMADA.calcular(_perfil(), Filtros(conceito_ir=conceito), dados)
    assert rc.resultados[0].resultado.disponivel
    assert any("não a renda informada" in a for a in rc.avisos)


def test_rb4_sem_aviso_de_medida() -> None:
    assert CAMADA.calcular(_perfil(), Filtros(), _dados()).avisos == ()
