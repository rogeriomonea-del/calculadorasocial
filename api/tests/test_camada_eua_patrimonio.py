"""Camada eua_patrimonio: patrimônio líquido (bens menos dívidas) em US$ entre famílias americanas (SCF)."""

import pytest

from app.engine.camadas.eua_patrimonio import CAMADA
from app.engine.tipos import Filtros, Perfil, Recorte
from app.services.release import Release
from tests.fakes import FakeDados

DS = "FED_SCF_2025_MICRO_NW"
EUA = "Estados Unidos"
TODAS = "todas as famílias"
FAIXA = "famílias com chefe de 35-44 anos"
DIVIDAS = "dívidas (informativo, sem percentil)"
LIQUIDO = "patrimônio líquido = bens menos dívidas"
DEFLACAO = "deflacionado de 10/2026 para a média de 2025 pelo IPCA (fator 0,8000)"
PPC = "convertido em US$ pela PPC de consumo privado de 2025 (2,0000 R$ por US$ internacional)"
MODO = "conversão para US$ pela PPC de consumo privado"


def _dados() -> FakeDados:
    dados = FakeDados()
    for faixa, limiares in [
        ("total", [(1.0, -1000.0), (50.0, 800.0), (99.9, 10000.0)]),
        ("35-44", [(5.0, -500.0), (50.0, 800.0), (98.0, 5000.0)]),
    ]:
        dados.adicionar(
            DS, 2025, limiares, recorte_geo=EUA, faixa_idade=faixa, base_preco="constante_2025", moeda="USD",
            ancora_zero=None,
        )  # fmt: skip
    dados.celula(
        "scf_celulas", True, "menos de 30 famílias acima do corte", dataset_id=DS, faixa_idade="35-44"
    )
    return dados


def test_metadados() -> None:
    assert CAMADA.id == "eua_patrimonio"
    assert CAMADA.entradas == ("bens",)
    assert CAMADA.datasets == (DS,)


def test_geral_faixa_e_divida_informativa() -> None:
    rc = CAMADA.calcular(Perfil(bens=3000.0, dividas=1000.0, idade=40), Filtros(), _dados())
    assert rc.disponivel
    assert rc.avisos == (MODO,)
    todas, faixa, dividas = rc.resultados
    assert todas.rotulo == TODAS
    assert todas.valor_usado == pytest.approx(2000.0 * 0.8 / 2.0)  # 800
    assert todas.resultado.percentil == pytest.approx(50.0)
    assert todas.conversoes == (LIQUIDO, DEFLACAO, PPC)
    assert (todas.ano, todas.moeda, todas.base_preco) == (2025, "USD", "constante_2025")
    assert faixa.rotulo == FAIXA
    assert faixa.resultado.percentil == pytest.approx(50.0)
    assert faixa.fonte is not None
    assert dividas.rotulo == DIVIDAS
    assert dividas.valor_usado == pytest.approx(1000.0 * 0.8 / 2.0)
    assert dividas.resultado.disponivel
    assert dividas.resultado.percentil is None and dividas.resultado.faixa is None
    assert dividas.resultado.rotulo == "informativo"
    assert dividas.fonte == todas.fonte
    assert dividas.conversoes == (DEFLACAO, PPC)


def test_patrimonio_negativo_abaixo_do_primeiro_limiar_e_cauda_inferior() -> None:
    todas, faixa, _ = CAMADA.calcular(
        Perfil(bens=0.0, dividas=5000.0, idade=40), Filtros(), _dados()
    ).resultados
    assert todas.valor_usado == pytest.approx(-2000.0)
    assert todas.resultado.cauda_inferior and todas.resultado.percentil is None
    assert todas.resultado.rotulo == "abaixo de P1"
    assert faixa.resultado.rotulo == "abaixo de P5"  # a faixa não publica P1 a P4


def test_patrimonio_negativo_entre_limiares_tem_percentil() -> None:
    (todas, *_) = CAMADA.calcular(Perfil(bens=0.0, dividas=1000.0), Filtros(), _dados()).resultados
    assert todas.valor_usado == pytest.approx(-400.0)
    assert 1.0 < (todas.resultado.percentil or 0.0) < 50.0


def test_acima_do_topo_da_faixa_e_cauda_aberta() -> None:
    _, faixa, _ = CAMADA.calcular(Perfil(bens=20000.0, idade=40), Filtros(), _dados()).resultados
    assert faixa.resultado.cauda_aberta
    assert faixa.resultado.rotulo == "acima de P98"


def test_sem_dividas_consideradas_zero_com_aviso() -> None:
    rc = CAMADA.calcular(Perfil(bens=2000.0), Filtros(), _dados())
    assert rc.avisos == (MODO, "dívidas não informadas: consideradas zero")
    todas, faixa, dividas = rc.resultados
    assert todas.valor_usado == pytest.approx(800.0)
    assert faixa.rotulo == "faixa etária" and faixa.resultado.motivo == "preencha idade para ver isto"
    assert dividas.rotulo == DIVIDAS and dividas.resultado.motivo == "preencha dívidas para ver isto"


def test_celula_da_faixa_indisponivel() -> None:
    dados = _dados()
    dados.celula("scf_celulas", False, "menos de 30 famílias", dataset_id=DS, faixa_idade="<35")
    _, faixa, _ = CAMADA.calcular(Perfil(bens=1.0, idade=20), Filtros(), dados).resultados
    assert faixa.rotulo == "famílias com chefe de menos de 35 anos"
    assert faixa.resultado.motivo == "menos de 30 famílias"
    assert all(c["faixa_idade"] != "<35" for c in dados.chamadas)


def test_celula_ausente_e_indisponivel_sem_motivo_publicado() -> None:
    dados = _dados()
    dados.celula("scf_celulas", False, None, dataset_id=DS, faixa_idade="75+")
    _, faixa, _ = CAMADA.calcular(Perfil(bens=1.0, idade=80), Filtros(), dados).resultados
    assert faixa.rotulo == "famílias com chefe de 75 anos ou mais"
    assert faixa.resultado.motivo == "combinação sem dados na fonte"


def test_por_cambio() -> None:
    rc = CAMADA.calcular(Perfil(bens=2000.0, dividas=0.0), Filtros(conversao_eua="cambio"), _dados())
    assert rc.avisos == ("conversão para US$ pelo câmbio (PTAX média anual)",)
    assert rc.resultados[0].valor_usado == pytest.approx(2000.0 * 0.8 / 5.0)
    assert rc.resultados[2].valor_usado == 0.0


def test_sem_distribuicao_ou_sem_fator() -> None:
    rc = CAMADA.calcular(Perfil(bens=1.0), Filtros(ano=2019), _dados())
    assert not rc.disponivel and rc.motivo == "sem dados de 2019 para este recorte"
    dados = _dados()
    dados.ppcs.clear()
    rc = CAMADA.calcular(Perfil(bens=1.0), Filtros(), dados)
    assert not rc.disponivel and rc.motivo == "PPC de consumo privado indisponível nos últimos 10 anos"


# --- release real ---------------------------------------------------------------------------

REF = Filtros(data_referencia=(2026, 10))


def test_release_real_geral_e_faixa(release: Release) -> None:
    rc = CAMADA.calcular(Perfil(bens=500000.0, dividas=100000.0, idade=40), REF, release)
    assert rc.avisos == (MODO,)  # SCF em dólares de 2025, mesmo ano do fator
    todas, faixa, dividas = rc.resultados
    assert todas.valor_usado == pytest.approx(146791.09867158998, rel=1e-12)
    assert todas.resultado.percentil == pytest.approx(43.1203270286098, rel=1e-12)
    assert faixa.rotulo == FAIXA
    assert faixa.resultado.percentil == pytest.approx(48.67583733276164, rel=1e-12)
    assert dividas.valor_usado == pytest.approx(36697.774667897495, rel=1e-12)


def test_release_real_negativo_abaixo_dos_limiares_publicados(release: Release) -> None:
    todas, faixa, _ = CAMADA.calcular(Perfil(bens=0.0, dividas=1e6, idade=30), REF, release).resultados
    assert todas.resultado.cauda_inferior and todas.resultado.rotulo == "abaixo de P1"
    # <35 não publica P1 a P4 (regra das 30 famílias): a cauda inferior começa em P5
    assert faixa.resultado.cauda_inferior and faixa.resultado.rotulo == "abaixo de P5"


def test_recorte_de_faixa_etaria_troca_a_da_idade() -> None:
    filtros = Filtros(recorte=Recorte(faixa_etaria="35-44"))
    _, faixa, _ = CAMADA.calcular(Perfil(bens=3000.0, dividas=1000.0, idade=70), filtros, _dados()).resultados
    assert faixa.rotulo == FAIXA
    assert faixa.resultado.percentil == pytest.approx(50.0)


def test_recorte_de_faixa_dispensa_a_idade() -> None:
    _, faixa, _ = CAMADA.calcular(
        Perfil(bens=3000.0, dividas=1000.0), Filtros(recorte=Recorte(faixa_etaria="35-44")), _dados()
    ).resultados
    assert faixa.resultado.disponivel


def test_recorte_de_faixa_que_o_scf_nao_tem() -> None:
    _, faixa, _ = CAMADA.calcular(
        Perfil(bens=3000.0, idade=40), Filtros(recorte=Recorte(faixa_etaria="25-34")), _dados()
    ).resultados
    assert not faixa.resultado.disponivel
    assert faixa.resultado.motivo == "combinação sem dados na fonte"
