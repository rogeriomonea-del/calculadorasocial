import math

import pytest

from app.engine.conversoes import converter_moeda, deflacionar, renda_diaria_ppp, renda_per_capita


def test_deflacionar_multiplica_pela_razao_destino_origem() -> None:
    assert deflacionar(1000.0, indice_origem=200.0, indice_destino=100.0) == pytest.approx(500.0)
    assert deflacionar(1000.0, indice_origem=100.0, indice_destino=150.0) == pytest.approx(1500.0)


@pytest.mark.parametrize(
    ("origem", "destino"), [(0.0, 1.0), (1.0, 0.0), (-1.0, 1.0), (1.0, -2.0), (math.nan, 1.0)]
)
def test_deflacionar_exige_indices_positivos(origem: float, destino: float) -> None:
    with pytest.raises(ValueError, match="índices"):
        deflacionar(1.0, origem, destino)


def test_converter_moeda_divide_pela_taxa() -> None:
    # taxa = unidades de origem por 1 de destino: R$ 5,00 por US$ 1
    assert converter_moeda(1000.0, taxa=5.0) == pytest.approx(200.0)


@pytest.mark.parametrize("taxa", [0.0, -5.0, math.nan])
def test_converter_moeda_exige_taxa_positiva(taxa: float) -> None:
    with pytest.raises(ValueError, match="taxa"):
        converter_moeda(1.0, taxa)


def test_renda_per_capita_divide_pelo_numero_de_pessoas() -> None:
    assert renda_per_capita(3000.0, 4) == pytest.approx(750.0)
    assert renda_per_capita(3000.0, 1) == 3000.0


@pytest.mark.parametrize("pessoas", [0, -1])
def test_renda_per_capita_exige_ao_menos_uma_pessoa(pessoas: int) -> None:
    with pytest.raises(ValueError, match="pessoas"):
        renda_per_capita(3000.0, pessoas)


def test_renda_diaria_ppp_anualiza_divide_por_dias_e_pela_ppc() -> None:
    # 365 * 2.5 / 12 reais por mês = 2.5 reais por dia; com PPC 2.5 -> 1 dólar PPC por dia
    assert renda_diaria_ppp(365 * 2.5 / 12, ppc_2021=2.5) == pytest.approx(1.0)


@pytest.mark.parametrize("ppc", [0.0, -2.5, math.nan])
def test_renda_diaria_ppp_exige_ppc_positiva(ppc: float) -> None:
    with pytest.raises(ValueError, match="ppc"):
        renda_diaria_ppp(1000.0, ppc)
