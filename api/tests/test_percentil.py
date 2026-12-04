"""As 6 regras de percentil() (docs/planos/fase-2.md), com distribuições sintéticas pequenas."""

import math

import pytest

from app.engine.percentil import percentil
from tests.apoio import dist

# (p, v): platô de zeros em P10 a P30, platô no meio em P60 a P80
D = dist(
    [
        (10.0, 0.0),
        (20.0, 0.0),
        (30.0, 0.0),
        (50.0, 100.0),
        (60.0, 1000.0),
        (70.0, 2000.0),
        (80.0, 2000.0),
        (99.99, 5000.0),
    ]
)


# Regra 1: valor não finito
@pytest.mark.parametrize("valor", [math.nan, math.inf, -math.inf])
def test_regra1_valor_nao_finito_levanta_value_error(valor: float) -> None:
    with pytest.raises(ValueError):
        percentil(valor, D)


# Regra 2: acima do último limiar
def test_regra2_acima_do_ultimo_limiar_e_cauda_aberta() -> None:
    r = percentil(5000.01, D)
    assert r.disponivel
    assert r.cauda_aberta and not r.cauda_inferior
    assert r.percentil is None
    assert r.faixa == (99.99, 100.0)
    assert r.rotulo == "acima de P99,99"


@pytest.mark.parametrize(
    ("p_ultimo", "rotulo"),
    [(50.0, "acima de P50"), (99.9, "acima de P99,9"), (99.99, "acima de P99,99"), (100.0, "acima de P100")],
)
def test_formatacao_do_rotulo_sem_zeros_a_direita_e_com_virgula(p_ultimo: float, rotulo: str) -> None:
    r = percentil(2.0, dist([(p_ultimo, 1.0)]))
    assert r.rotulo == rotulo


# Regra 3: valor igual a um ou mais limiares
def test_regra3_valor_exatamente_num_limiar_isolado() -> None:
    r = percentil(100.0, D)
    assert r.disponivel
    assert r.percentil == 50.0
    assert r.faixa == (50.0, 50.0)
    assert r.avisos == ()
    assert not r.cauda_aberta and not r.cauda_inferior


def test_regra3_valor_igual_ao_ultimo_limiar_nao_e_cauda_aberta() -> None:
    r = percentil(5000.0, D)
    assert r.percentil == 99.99
    assert not r.cauda_aberta


def test_regra3_plato_de_zeros_nos_primeiros_centis() -> None:
    r = percentil(0.0, dist([(10.0, 0.0), (20.0, 0.0), (30.0, 0.0), (50.0, 100.0)], ancora_zero=0.0))
    assert r.percentil == 30.0  # o maior percentil do platô
    assert r.faixa == (0.0, 30.0)  # desde a âncora
    assert len(r.avisos) == 1
    assert "P10" in r.avisos[0] and "P30" in r.avisos[0]
    assert r.rotulo == "entre P0 e P30"


def test_regra3_zero_no_primeiro_limiar_com_ancora_parte_da_ancora_com_aviso() -> None:
    # como o RB4 e o RDPC da PNADC: só o primeiro limiar é zero; coerente com o platô de zeros
    r = percentil(0.0, dist([(1.0, 0.0), (2.0, 170.04)], ancora_zero=0.0))
    assert r.percentil == 1.0
    assert r.faixa == (0.0, 1.0)
    assert r.rotulo == "entre P0 e P1"
    assert len(r.avisos) == 1
    assert "P1" in r.avisos[0]


def test_regra3_zero_no_primeiro_limiar_com_ancora_nao_nula() -> None:
    r = percentil(0.0, dist([(10.0, 0.0), (20.0, 100.0)], ancora_zero=5.0))
    assert r.percentil == 10.0
    assert r.faixa == (5.0, 10.0)
    assert r.rotulo == "entre P5 e P10"
    assert len(r.avisos) == 1


def test_regra3_limiar_isolado_nao_nulo_no_inicio_continua_pontual() -> None:
    r = percentil(100.0, dist([(10.0, 100.0), (20.0, 200.0)], ancora_zero=0.0))
    assert r.faixa == (10.0, 10.0)
    assert r.avisos == ()


def test_regra3_plato_no_inicio_faixa_parte_da_ancora_nao_nula() -> None:
    r = percentil(0.0, dist([(10.0, 0.0), (20.0, 0.0), (50.0, 100.0)], ancora_zero=5.0))
    assert r.percentil == 20.0
    assert r.faixa == (5.0, 20.0)


def test_regra3_plato_no_inicio_sem_ancora_faixa_parte_de_zero() -> None:
    r = percentil(-10.0, dist([(10.0, -10.0), (20.0, -10.0), (50.0, 100.0)], ancora_zero=None))
    assert r.percentil == 20.0
    assert r.faixa == (0.0, 20.0)
    assert len(r.avisos) == 1


def test_regra3_plato_no_meio_faixa_desde_o_limiar_anterior() -> None:
    r = percentil(2000.0, D)
    assert r.percentil == 80.0
    assert r.faixa == (60.0, 80.0)
    assert len(r.avisos) == 1
    assert r.rotulo == "entre P60 e P80"


# Regra 4: entre dois limiares
def test_regra4_interpolacao_log_conferida_a_mao() -> None:
    # log10(316.2277660168379) = 2.5, a meio caminho entre log10(100) e log10(1000)
    r = percentil(316.2277660168379, dist([(50.0, 100.0), (60.0, 1000.0)]))
    assert r.percentil == pytest.approx(55.0, rel=1e-12)
    assert r.faixa == (r.percentil, r.percentil)
    assert r.avisos == ()
    assert r.rotulo is None


def test_regra4_interpolacao_log_a_partir_do_fim_do_plato() -> None:
    # entre P80 (2000, fim do platô) e P99,99 (5000): parte de P80, não de P70
    r = percentil(2000.0001, D)
    assert r.percentil is not None
    assert 80.0 < r.percentil < 80.01


def test_regra4_interpolacao_linear_quando_limiar_inferior_e_zero() -> None:
    # entre P30 (0) e P50 (100): linear em valor
    r = percentil(25.0, D)
    assert r.percentil == pytest.approx(35.0, rel=1e-12)
    assert r.faixa == (r.percentil, r.percentil)


def test_regra4_interpolacao_linear_quando_limiar_inferior_e_negativo() -> None:
    d = dist([(10.0, -100.0), (20.0, 300.0)], ancora_zero=None)
    assert percentil(0.0, d).percentil == pytest.approx(12.5, rel=1e-12)


# Regra 5: abaixo do primeiro limiar
def test_regra5_abaixo_do_primeiro_com_ancora_interpola_linear_desde_zero() -> None:
    d = dist([(20.0, 200.0), (50.0, 1000.0)], ancora_zero=4.0)
    r = percentil(50.0, d)
    assert r.percentil == pytest.approx(8.0, rel=1e-12)  # 4 + (20 - 4) * 50/200
    assert r.faixa == (r.percentil, r.percentil)
    assert not r.cauda_inferior


def test_regra5_abaixo_do_primeiro_nao_passa_dele_por_arredondamento() -> None:
    # 2,48 + (7,94 - 2,48) * x / 27 dava 7,940000000000001 com x a 1 ulp abaixo de 27 (achado da propriedade)
    r = percentil(math.nextafter(27.0, 0), dist([(7.94, 27.0)], ancora_zero=2.48))
    assert r.percentil is not None
    assert r.percentil <= 7.94


def test_regra5_valor_zero_com_ancora_recebe_a_ancora() -> None:
    d = dist([(20.0, 200.0)], ancora_zero=4.0)
    assert percentil(0.0, d).percentil == 4.0


def test_regra5_valor_negativo_com_ancora_levanta_value_error() -> None:
    with pytest.raises(ValueError, match="negativ"):
        percentil(-0.01, dist([(20.0, 200.0)], ancora_zero=0.0))


def test_regra5_sem_ancora_e_cauda_inferior() -> None:
    d = dist([(5.0, -1000.0), (84.0, 500.0)], ancora_zero=None)
    r = percentil(-5000.0, d)
    assert r.disponivel
    assert r.cauda_inferior and not r.cauda_aberta
    assert r.percentil is None
    assert r.faixa == (0.0, 5.0)
    assert r.rotulo == "abaixo de P5"


# Regra 6: limites e monotonicidade (as propriedades gerais estão em test_propriedades.py)
def test_regra6_percentis_em_0_100_e_nao_decrescentes_numa_varredura() -> None:
    valores = [0.0, 0.5, 25.0, 99.0, 100.0, 316.0, 999.0, 1000.0, 1500.0, 2000.0, 2500.0, 5000.0]
    ps = [percentil(v, D).percentil for v in valores]
    assert all(p is not None and 0.0 <= p <= 100.0 for p in ps)
    assert ps == sorted(ps)  # type: ignore[type-var]


def test_regra4_interpolacao_nao_passa_do_limiar_seguinte_por_arredondamento() -> None:
    # x a 1 ulp abaixo do limiar seguinte: sem limitar a [p0, p1], dava 6,3100000000000005 > P6,31
    d = dist([(1.31, 250325879.2063318), (6.31, 254467415.21549982)])
    r = percentil(math.nextafter(254467415.21549982, 0), d)
    assert r.percentil is not None
    assert 1.31 <= r.percentil <= 6.31


def test_regra4_limiares_distintos_com_o_mesmo_log_devolvem_o_percentil_de_cima() -> None:
    v0 = 4024828.873834156
    v1 = math.nextafter(math.nextafter(v0, math.inf), math.inf)  # 2 ulp acima: log(v1) == log(v0)
    r = percentil(math.nextafter(v0, math.inf), dist([(10.0, v0), (20.0, v1)]))
    assert r.percentil == 20.0
