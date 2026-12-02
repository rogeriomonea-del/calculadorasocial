"""Camada eua_renda: renda familiar anual convertida em US$ (PPC ou PTAX) entre domicílios americanos."""

import pytest

from app.engine.camadas.eua_renda import CAMADA
from app.engine.tipos import Filtros, Perfil
from app.services.release import Release
from tests.fakes import FakeDados

DS = "CENSUS_P60_289_T6"
EUA = "Estados Unidos"
ANUAL = "renda mensal multiplicada por 12"
DEFLACAO = "deflacionado de 10/2026 para a média de 2025 pelo IPCA (fator 0,8000)"
PPC = "convertido em US$ pela PPC de consumo privado de 2025 (2,0000 R$ por US$ internacional)"


def _dados(ano: int = 2025, base: str = "constante_2025_C-CPI-U") -> FakeDados:
    dados = FakeDados()
    limiares = [(50.0, 4800.0), (90.0, 10000.0)]
    dados.adicionar(DS, ano, limiares, recorte_geo=EUA, base_preco=base, moeda="USD")
    return dados


def test_metadados() -> None:
    assert CAMADA.id == "eua_renda"
    assert CAMADA.entradas == ("renda_familiar_mensal",)
    assert CAMADA.datasets == (DS,)


def test_por_ppc() -> None:
    rc = CAMADA.calcular(Perfil(renda_familiar_mensal=1000.0), Filtros(), _dados())
    assert rc.disponivel
    assert rc.avisos == ("conversão para US$ pela PPC de consumo privado",)
    (item,) = rc.resultados
    assert item.rotulo == EUA
    assert item.valor_usado == pytest.approx(1000.0 * 12 * 0.8 / 2.0)  # 4800
    assert item.resultado.percentil == pytest.approx(50.0)
    assert item.conversoes == (ANUAL, DEFLACAO, PPC)
    assert (item.ano, item.moeda, item.base_preco) == (2025, "USD", "constante_2025_C-CPI-U")
    assert item.fonte is not None and item.fonte.dataset_id == DS


def test_por_cambio() -> None:
    rc = CAMADA.calcular(Perfil(renda_familiar_mensal=1000.0), Filtros(conversao_eua="cambio"), _dados())
    assert rc.avisos == ("conversão para US$ pelo câmbio (PTAX média anual)",)
    (item,) = rc.resultados
    assert item.valor_usado == pytest.approx(1000.0 * 12 * 0.8 / 5.0)  # 1920
    assert item.conversoes[-1] == "convertido em US$ pela PTAX média de 2025 (5,0000 R$ por US$)"


def test_ano_filtrado_usa_a_distribuicao_do_ano_com_o_mesmo_fator() -> None:
    dados = _dados()
    dados.adicionar(
        DS, 2010, [(50.0, 2400.0)], recorte_geo=EUA, base_preco="constante_2025_C-CPI-U", moeda="USD"
    )
    (item,) = CAMADA.calcular(Perfil(renda_familiar_mensal=1000.0), Filtros(ano=2010), dados).resultados
    assert item.ano == 2010
    assert item.resultado.cauda_aberta  # 4800 acima do único limiar de 2010
    assert item.conversoes == (ANUAL, DEFLACAO, PPC)


def test_dolares_de_outro_ano_usam_o_fator_desse_ano_sem_aviso() -> None:
    dados = _dados(base="constante_2024")
    dados.ppcs[("BRA", 2024)] = 1.5
    rc = CAMADA.calcular(Perfil(renda_familiar_mensal=1000.0), Filtros(), dados)
    assert rc.avisos == ("conversão para US$ pela PPC de consumo privado",)
    (item,) = rc.resultados
    assert item.valor_usado == pytest.approx(12000.0 * 750.0 / 1000.0 / 1.5)
    assert item.conversoes[-1] == (
        "convertido em US$ pela PPC de consumo privado de 2024 (1,5000 R$ por US$ internacional)"
    )


def test_sem_fator_do_ano_base_usa_o_mais_proximo_com_aviso_sem_ajuste() -> None:
    # dólares de 2024, mas só há PPC de 2025: o aviso existe porque o fator do ano-base falta
    rc = CAMADA.calcular(Perfil(renda_familiar_mensal=1000.0), Filtros(), _dados(base="constante_2024"))
    assert rc.avisos == (
        "conversão para US$ pela PPC de consumo privado",
        "valores convertidos em US$ de 2025 e comparados a uma distribuição em constante_2024, "
        "sem ajuste pela inflação americana",
    )
    assert rc.resultados[0].valor_usado == pytest.approx(4800.0)


def test_fator_mais_recente_que_o_ano_base_nao_e_usado() -> None:
    dados = _dados()
    dados.ppcs[("BRA", 2026)] = 3.0
    dados.ipca_anual[2026] = 900.0
    rc = CAMADA.calcular(Perfil(renda_familiar_mensal=1000.0), Filtros(), dados)
    assert rc.avisos == ("conversão para US$ pela PPC de consumo privado",)
    assert rc.resultados[0].conversoes == (ANUAL, DEFLACAO, PPC)


def test_sem_distribuicao() -> None:
    rc = CAMADA.calcular(Perfil(renda_familiar_mensal=1000.0), Filtros(ano=1990), _dados())
    assert not rc.disponivel
    assert rc.motivo == "sem dados de 1990 para este recorte"


def test_sem_ppc() -> None:
    dados = _dados()
    dados.ppcs.clear()
    rc = CAMADA.calcular(Perfil(renda_familiar_mensal=1000.0), Filtros(), dados)
    assert not rc.disponivel
    assert rc.motivo == "PPC de consumo privado indisponível nos últimos 10 anos"


# --- release real: R$ 10.000/mês de renda familiar em 10/2026 --------------------------------

PERFIL_REAL = Perfil(renda_familiar_mensal=10000.0, pessoas_na_familia=3)
REF = (2026, 10)


def test_release_real_por_ppc(release: Release) -> None:
    rc = CAMADA.calcular(PERFIL_REAL, Filtros(data_referencia=REF), release)
    (item,) = rc.resultados
    # 120.000 * 7300,763/7706,515 (IPCA médio de 2025 / out/2026) / 2,5815 (PPC de 2025)
    assert item.valor_usado == pytest.approx(44037.329601476995, rel=1e-12)
    assert item.resultado.percentil == pytest.approx(25.74726576607373, rel=1e-12)
    assert (item.ano, item.base_preco) == (2025, "constante_2025_C-CPI-U")
    assert rc.avisos == ("conversão para US$ pela PPC de consumo privado",)  # dólares de 2025: sem ajuste
    assert item.conversoes[1:] == (
        "deflacionado de 10/2026 para a média de 2025 pelo IPCA (fator 0,9473)",
        "convertido em US$ pela PPC de consumo privado de 2025 (2,5815 R$ por US$ internacional)",
    )


def test_release_real_por_cambio(release: Release) -> None:
    rc = CAMADA.calcular(PERFIL_REAL, Filtros(data_referencia=REF, conversao_eua="cambio"), release)
    (item,) = rc.resultados
    assert item.valor_usado == pytest.approx(20353.044847987094, rel=1e-12)  # ÷ 5,5855 (PTAX média de 2025)
    assert item.resultado.percentil == pytest.approx(10.292211036605917, rel=1e-12)
    assert item.conversoes[-1] == "convertido em US$ pela PTAX média de 2025 (5,5855 R$ por US$)"
