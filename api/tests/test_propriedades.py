"""Propriedades de percentil(), inverso() e conversões sobre distribuições sintéticas geradas."""

import math

import pytest
from hypothesis import assume, given, settings
from hypothesis import strategies as st

from app.engine.conversoes import converter_moeda, deflacionar
from app.engine.percentil import inverso, percentil
from app.engine.tipos import Distribuicao, Resultado
from tests.apoio import dist


@st.composite
def distribuicoes(draw: st.DrawFn, ancora: bool | None = None, *, nao_inteiros: bool = False) -> Distribuicao:
    """Distribuições válidas, com e sem platôs, com e sem âncora (com âncora, valores >= 0).

    Com nao_inteiros, os limiares podem ser floats quaisquer (inclusive a poucos ulp uns dos outros), não
    só inteiros: bom para as propriedades de ordem; as de ida e volta precisam de segmentos com precisão.
    """
    n = draw(st.integers(1, 8))
    centesimos = draw(st.lists(st.integers(1, 10_000), min_size=n, max_size=n, unique=True))
    ps = sorted(c / 100 for c in centesimos)
    com_ancora = draw(st.booleans()) if ancora is None else ancora
    minimo = 0 if com_ancora else -1_000_000
    valor: st.SearchStrategy[float] = st.integers(minimo, 10_000_000).map(float)
    if nao_inteiros:
        valor = st.one_of(valor, st.floats(minimo, 10_000_000))
    vs = sorted(draw(st.lists(valor, min_size=n, max_size=n)))
    if n > 1 and draw(st.booleans()):  # força um platô
        k = draw(st.integers(0, n - 2))
        vs[k + 1] = vs[k]
    # âncora na mesma grade de centésimos dos percentis, como nos dados reais
    a = draw(st.integers(0, min(centesimos))) / 100 if com_ancora else None
    return dist(list(zip(ps, vs, strict=True)), ancora_zero=a)


def _valores(d: Distribuicao) -> st.SearchStrategy[float]:
    """Valores de teste: limiares exatos, seus vizinhos a ±1 ulp, pontos entre eles e além das pontas."""
    vs = [v for _, v in d.limiares]
    piso = 0.0 if d.ancora_zero is not None else vs[0] - 1_000.0
    vizinhos = [w for v in vs for w in (math.nextafter(v, -math.inf), math.nextafter(v, math.inf))]
    return st.one_of(
        st.sampled_from(vs),
        st.sampled_from([w for w in vizinhos if w >= piso]),
        st.floats(piso, vs[-1] + 1_000.0),
    )


def _chave(r: Resultado) -> float:
    """Ordem total dos resultados: cauda inferior < qualquer percentil < cauda aberta."""
    if r.cauda_inferior:
        return -math.inf
    if r.cauda_aberta:
        return math.inf
    assert r.percentil is not None
    return r.percentil


@given(st.data())
def test_percentil_e_nao_decrescente_em_valor(data: st.DataObject) -> None:
    d = data.draw(distribuicoes(nao_inteiros=True))
    x1, x2 = sorted([data.draw(_valores(d)), data.draw(_valores(d))])
    assert _chave(percentil(x1, d)) <= _chave(percentil(x2, d))


@settings(max_examples=1000)  # a quebra por arredondamento é rara: mil exemplos a encontram quase sempre
@given(distribuicoes(nao_inteiros=True))
def test_percentil_e_nao_decrescente_em_torno_de_cada_limiar(d: Distribuicao) -> None:
    """Cada limiar contra seus vizinhos a ±1 ulp, onde o arredondamento da interpolação quebraria a ordem."""
    for _, v in d.limiares:
        abaixo, acima = math.nextafter(v, -math.inf), math.nextafter(v, math.inf)
        if d.ancora_zero is None or abaixo >= 0.0:
            assert _chave(percentil(abaixo, d)) <= _chave(percentil(v, d))
        assert _chave(percentil(v, d)) <= _chave(percentil(acima, d))


@given(st.data())
def test_percentil_em_0_100_e_dentro_da_faixa(data: st.DataObject) -> None:
    d = data.draw(distribuicoes(nao_inteiros=True))
    r = percentil(data.draw(_valores(d)), d)
    assert r.disponivel and r.faixa is not None
    assert 0.0 <= r.faixa[0] <= r.faixa[1] <= 100.0
    if r.percentil is not None:
        assert 0.0 <= r.percentil <= 100.0
        assert r.faixa[0] <= r.percentil <= r.faixa[1]
    else:
        assert r.cauda_aberta or r.cauda_inferior


@given(st.data())
def test_inverso_de_percentil_volta_ao_valor_entre_limiares_distintos(data: st.DataObject) -> None:
    d = data.draw(distribuicoes())
    pares = [(v0, v1) for (_, v0), (_, v1) in zip(d.limiares, d.limiares[1:], strict=False) if v0 < v1]
    assume(pares)
    v0, v1 = data.draw(st.sampled_from(pares))
    x = data.draw(st.floats(v0, v1, exclude_min=True, exclude_max=True))
    p = percentil(x, d).percentil
    assert p is not None
    # no segmento linear (v0 <= 0) o erro de arredondamento é absoluto, proporcional à largura:
    # x perto de 0 num segmento que cruza o zero não tem precisão relativa
    folga = 1e-9 * (v1 - v0) if v0 <= 0 else 0.0
    assert inverso(p, d) == pytest.approx(x, rel=1e-9, abs=folga)


@given(st.data())
def test_inverso_de_percentil_volta_ao_valor_abaixo_do_primeiro_com_ancora(data: st.DataObject) -> None:
    d = data.draw(distribuicoes(ancora=True))
    (p1, v1), a = d.limiares[0], d.ancora_zero
    assert a is not None
    assume(v1 > 0 and a < p1)
    x = data.draw(st.floats(0.0, v1, exclude_max=True))
    p = percentil(x, d).percentil
    assert p is not None
    # segmento linear de (0, a) a (v1, p1): erro absoluto proporcional à largura, como acima
    assert inverso(p, d) == pytest.approx(x, rel=1e-9, abs=1e-9 * v1)


@given(st.data())
def test_percentil_de_inverso_volta_ao_percentil_fora_de_platos(data: st.DataObject) -> None:
    d = data.draw(distribuicoes())
    segmentos = [(p0, p1) for (p0, v0), (p1, v1) in zip(d.limiares, d.limiares[1:], strict=False) if v0 < v1]
    (p1, v1), a = d.limiares[0], d.ancora_zero
    if a is not None and v1 > 0 and a < p1:
        segmentos.append((a, p1))
    assume(segmentos)
    q0, q1 = data.draw(st.sampled_from(segmentos))
    p = data.draw(st.floats(q0, q1, exclude_min=True, exclude_max=True))
    x = inverso(p, d)
    assert x is not None
    # p a um ulp do fim do segmento pode arredondar x para o próprio limiar; aí x está NO platô
    # seguinte e a regra 3 (maior percentil do platô) vale, não esta propriedade
    assume(all(x != v for _, v in d.limiares))
    assert percentil(x, d).percentil == pytest.approx(p, abs=1e-6)


finitos = st.floats(-1e12, 1e12)
indices = st.floats(1e-3, 1e4)


@given(finitos, indices, indices)
def test_deflacionar_ida_e_volta_preserva_o_valor(valor: float, i0: float, i1: float) -> None:
    assert deflacionar(deflacionar(valor, i0, i1), i1, i0) == pytest.approx(valor, rel=1e-12)


@given(finitos, st.floats(1e-4, 1e4))
def test_converter_moeda_ida_e_volta_preserva_o_valor(valor: float, taxa: float) -> None:
    assert converter_moeda(converter_moeda(valor, taxa), 1 / taxa) == pytest.approx(valor, rel=1e-12)
