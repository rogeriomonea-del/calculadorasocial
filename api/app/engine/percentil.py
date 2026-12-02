"""Posiciona um valor numa distribuição dada por limiares (percentil, valor). Funções puras."""

import math
from bisect import bisect_left, bisect_right

from app.engine.tipos import Distribuicao, Resultado


def _p(p: float) -> str:
    """Rótulo de percentil: sem zeros à direita, vírgula decimal (P50, P99,9, P99,99)."""
    texto = f"{p:.6f}".rstrip("0").rstrip(".")
    return "P" + texto.replace(".", ",")


def _interpolar(valor: float, v0: float, v1: float, p0: float, p1: float) -> float:
    """Percentil entre (v0, p0) e (v1, p1), com v0 < valor < v1: em log(valor) se v0 > 0, senão linear."""
    if v0 > 0:
        largura = math.log(v1) - math.log(v0)
        if largura == 0:  # limiares distintos com o mesmo log (a poucos ulp): não há como interpolar
            return p1
        t = (math.log(valor) - math.log(v0)) / largura
    else:
        t = (valor - v0) / (v1 - v0)
    return min(max(p0 + t * (p1 - p0), p0), p1)  # o arredondamento não pode tirar o percentil do segmento


def percentil(valor: float, d: Distribuicao) -> Resultado:
    if not math.isfinite(valor):
        raise ValueError("valor não finito")
    ps = [p for p, _ in d.limiares]
    vs = [v for _, v in d.limiares]

    # Regra 2: acima do último limiar
    if valor > vs[-1]:
        return Resultado(
            disponivel=True,
            cauda_aberta=True,
            faixa=(ps[-1], 100.0),
            rotulo=f"acima de {_p(ps[-1])}",
        )

    i = bisect_left(vs, valor)  # primeiro limiar com v >= valor; existe, pois valor <= vs[-1]

    # Regra 3: valor igual a um ou mais limiares (platô i..j)
    if vs[i] == valor:
        j = bisect_right(vs, valor) - 1
        a = d.ancora_zero
        # zero no primeiro limiar com âncora: todos de a a p1 têm valor zero, como num platô de zeros
        zero_desde_ancora = i == 0 and valor == 0 and a is not None and a < ps[0]
        if i == j and not zero_desde_ancora:
            return Resultado(disponivel=True, percentil=ps[j], faixa=(ps[j], ps[j]))
        # platô no início: a faixa parte da âncora; sem âncora, de 0 (limite inferior desconhecido)
        piso = a if a is not None else 0.0
        inicio = ps[i - 1] if i > 0 else piso
        if i == j:
            aviso = (
                f"o valor zero empata com todos de {_p(inicio)} a {_p(ps[j])}; "
                f"o percentil informado é o maior ({_p(ps[j])})"
            )
        else:
            aviso = (
                f"o valor empata com os limiares de {_p(ps[i])} a {_p(ps[j])}; "
                f"o percentil informado é o maior ({_p(ps[j])})"
            )
        return Resultado(
            disponivel=True,
            percentil=ps[j],
            faixa=(inicio, ps[j]),
            rotulo=f"entre {_p(inicio)} e {_p(ps[j])}",
            avisos=(aviso,),
        )

    # Regra 4: v_k < valor < v_{k+1}
    if i > 0:
        k = i - 1
        p = _interpolar(valor, vs[k], vs[i], ps[k], ps[i])
        return Resultado(disponivel=True, percentil=p, faixa=(p, p))

    # Regra 5: abaixo do primeiro limiar
    a = d.ancora_zero
    if a is None:
        return Resultado(
            disponivel=True,
            cauda_inferior=True,
            faixa=(0.0, ps[0]),
            rotulo=f"abaixo de {_p(ps[0])}",
        )
    if valor < 0:
        raise ValueError("valor negativo numa distribuição com âncora em zero")
    p = min(a + (ps[0] - a) * valor / vs[0], ps[0])  # o arredondamento não pode passar de p1
    return Resultado(disponivel=True, percentil=p, faixa=(p, p))


def inverso(p: float, d: Distribuicao) -> float | None:
    """Valor no percentil p, pela mesma interpolação de percentil(); None fora do alcance dos limiares."""
    if not (0.0 <= p <= 100.0):
        raise ValueError("percentil fora de [0, 100]")
    ps = [q for q, _ in d.limiares]
    vs = [v for _, v in d.limiares]
    if p > ps[-1]:
        return None

    i = bisect_left(ps, p)  # primeiro limiar com percentil >= p; existe, pois p <= ps[-1]
    if ps[i] == p:
        return vs[i]

    if i > 0:
        v0, v1 = vs[i - 1], vs[i]
        if v0 == v1:  # dentro de um platô
            return v0
        t = (p - ps[i - 1]) / (ps[i] - ps[i - 1])
        x = (
            math.exp(math.log(v0) + t * (math.log(v1) - math.log(v0)))  # em log, como em percentil()
            if v0 > 0
            else v0 + t * (v1 - v0)
        )
        return min(max(x, v0), v1)  # o arredondamento não pode tirar o valor do segmento

    a = d.ancora_zero
    if a is None:
        return None
    if p <= a:  # abaixo da âncora não há valor menor que zero
        return 0.0
    return min(max(vs[0] * (p - a) / (ps[0] - a), 0.0), vs[0])  # segmento de (a, 0) a (p1, v1)
