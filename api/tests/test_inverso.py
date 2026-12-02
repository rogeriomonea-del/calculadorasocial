"""inverso(p, d): valor no percentil p, pela mesma interpolação de percentil()."""

import math

import pytest

from app.engine.percentil import inverso, percentil
from tests.apoio import dist

D = dist(
    [
        (10.0, 0.0),
        (20.0, 0.0),
        (50.0, 100.0),
        (60.0, 1000.0),
        (70.0, 2000.0),
        (80.0, 2000.0),
        (99.99, 5000.0),
    ]
)


@pytest.mark.parametrize("p", [-0.001, 100.001, math.nan, math.inf])
def test_p_fora_de_0_100_levanta_value_error(p: float) -> None:
    with pytest.raises(ValueError):
        inverso(p, D)


def test_p_exatamente_num_limiar_devolve_o_valor_do_limiar() -> None:
    assert inverso(50.0, D) == 100.0
    assert inverso(99.99, D) == 5000.0


def test_interpolacao_log_conferida_a_mao() -> None:
    assert inverso(55.0, dist([(50.0, 100.0), (60.0, 1000.0)])) == pytest.approx(316.2277660168379, rel=1e-12)


def test_interpolacao_linear_quando_limiar_inferior_e_zero() -> None:
    assert inverso(35.0, D) == pytest.approx(50.0, rel=1e-12)  # entre P20 (0) e P50 (100)


def test_dentro_de_um_plato_devolve_o_valor_do_plato() -> None:
    assert inverso(75.0, D) == 2000.0
    assert inverso(15.0, D) == 0.0


def test_acima_do_ultimo_percentil_e_none() -> None:
    assert inverso(99.995, D) is None
    assert inverso(100.0, D) is None


def test_abaixo_do_primeiro_sem_ancora_e_none() -> None:
    assert inverso(4.0, dist([(5.0, -1000.0), (84.0, 500.0)], ancora_zero=None)) is None


def test_abaixo_do_primeiro_com_ancora_interpola_linear_desde_zero() -> None:
    d = dist([(20.0, 200.0), (50.0, 1000.0)], ancora_zero=4.0)
    assert inverso(8.0, d) == pytest.approx(50.0, rel=1e-12)
    assert inverso(4.0, d) == 0.0


def test_abaixo_da_ancora_devolve_zero() -> None:
    assert inverso(1.0, dist([(20.0, 200.0)], ancora_zero=4.0)) == 0.0


def test_ancora_igual_ao_primeiro_percentil_nao_divide_por_zero() -> None:
    assert inverso(10.0, dist([(10.0, 200.0)], ancora_zero=10.0)) == 200.0
    assert inverso(5.0, dist([(10.0, 200.0)], ancora_zero=10.0)) == 0.0


def test_valor_interpolado_nunca_sai_do_segmento_por_arredondamento() -> None:
    # exp(log(5.0)) == 4.999999999999999: sem limitar ao segmento, o valor cairia abaixo de P0,01
    d = dist([(0.01, 5.0), (0.02, 6.0)], ancora_zero=None)
    x = inverso(0.010000000000000002, d)
    assert x is not None
    assert 5.0 <= x <= 6.0
    assert percentil(x, d).percentil is not None


@pytest.mark.parametrize(
    ("limiares", "ancora"),
    [
        # o exemplo da revisão já dava 1 ulp abaixo de v1 (passa com e sem a limitação)
        ([(50.0, 479.4734266149142), (60.0, 1000.0)], 7.7956),
        # aqui v1 * (p - a) / (p1 - a) arredondava para 1 ulp ACIMA de v1 = inverso(p1)
        ([(31.99, 1884419.815729087), (32.99, 3768839.631458174)], 12.72),
    ],
)
def test_segmento_da_ancora_nao_passa_do_primeiro_limiar_por_arredondamento(
    limiares: list[tuple[float, float]], ancora: float
) -> None:
    d = dist(limiares, ancora_zero=ancora)
    p1, v1 = limiares[0]
    x = inverso(math.nextafter(p1, 0), d)
    assert x is not None
    assert 0.0 <= x <= v1 == inverso(p1, d)
