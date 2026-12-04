"""Bens e direitos declarados ao IRPF (RFB, centis): entre declarantes com bens e entre todos.

A tabela da RFB só tem centis dos declarantes com bens > 0. Para todos os declarantes, o percentil é
reescalado com as contagens publicadas: p_total = (n0 + p/100 · n_pos) / (n0 + n_pos) · 100, com n0 os
declarantes sem bens (centil 0) e n_pos a soma dos centis 1 a 100.
"""

import math
from dataclasses import replace

from app.engine.camadas._comum import Indisponivel, buscar, concluir, indisponivel, posicionar, tentar
from app.engine.dados import Dados
from app.engine.percentil import _p
from app.engine.registro import registrar
from app.engine.tipos import (
    Camada,
    Distribuicao,
    Filtros,
    ItemResultado,
    Perfil,
    Resultado,
    ResultadoCamada,
)

DS = "RFB_BENS_CENTIS_T3"
COM_BENS = "entre declarantes com bens"
TODOS = "entre todos os declarantes"


def _contagens(dados: Dados, ano: int) -> tuple[float, float]:
    n0 = dados.contagem(DS, ano, "centil_0_bens_zerados")
    centis = [dados.contagem(DS, ano, f"centil_rfb_{k}") for k in range(1, 101)]
    if n0 is None or any(c is None for c in centis):
        raise Indisponivel(f"contagens de declarantes de {ano} indisponíveis")
    return n0, math.fsum(c for c in centis if c is not None)


def _todos(item: ItemResultado, zero: bool, d: Distribuicao, dados: Dados) -> ItemResultado:
    n0, n_pos = _contagens(dados, d.fonte.ano_ref)

    def reescalar(p: float) -> float:
        return (n0 + p / 100.0 * n_pos) / (n0 + n_pos) * 100.0

    r = item.resultado
    if zero:  # empata com todos os declarantes sem bens
        topo = n0 / (n0 + n_pos) * 100.0
        novo = Resultado(
            disponivel=True,
            percentil=topo,
            faixa=(0.0, topo),
            avisos=("o valor empata com todos os declarantes sem bens; o percentil informado é o maior",),
        )
    else:
        assert r.faixa is not None
        piso, teto = reescalar(r.faixa[0]), reescalar(r.faixa[1])
        # rótulos arredondados para fora em 2 casas, para que "acima de" e "entre" continuem verdadeiros
        rotulo = None
        if r.cauda_aberta:
            rotulo = f"acima de {_p(math.floor(piso * 100.0) / 100.0)}"
        elif r.rotulo is not None:  # platô: a faixa vai de um extremo a outro
            rotulo = f"entre {_p(math.floor(piso * 100.0) / 100.0)} e {_p(math.ceil(teto * 100.0) / 100.0)}"
        novo = Resultado(
            disponivel=True,
            percentil=None if r.percentil is None else reescalar(r.percentil),
            faixa=(piso, teto),
            cauda_aberta=r.cauda_aberta,
            rotulo=rotulo,
            avisos=r.avisos,
        )
    return replace(item, rotulo=TODOS, resultado=novo)


def _calcular(perfil: Perfil, filtros: Filtros, dados: Dados) -> ResultadoCamada:
    assert perfil.bens is not None
    zero = perfil.bens == 0
    try:
        d = buscar(dados, DS, filtros)
        item = posicionar(COM_BENS, perfil.bens, d, filtros, dados, estoque=True)
    except Indisponivel as e:
        return concluir(CAMADA, (indisponivel(COM_BENS, e.motivo), indisponivel(TODOS, e.motivo)))
    todos = tentar(TODOS, lambda: _todos(item, zero, d, dados))
    if zero:
        sem_bens = "este universo só inclui declarantes com bens maiores que zero"
        item = replace(item, resultado=Resultado(disponivel=False, motivo=sem_bens))
    return concluir(CAMADA, (item, todos), (f"dado de {d.fonte.ano_ref}, valor fiscal declarado",))


CAMADA = registrar(
    Camada(
        id="br_patrimonio_fiscal",
        titulo="Bens e direitos declarados ao IRPF",
        universo="entre declarantes de IRPF (com bens e todos)",
        unidade="R$ de bens e direitos brutos por declarante (estoque em 31/12)",
        entradas=("bens",),
        datasets=(DS,),
        calcular=_calcular,
    )
)
