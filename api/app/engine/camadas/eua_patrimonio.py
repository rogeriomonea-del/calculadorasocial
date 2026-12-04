"""Patrimônio líquido (bens menos dívidas) em US$ entre famílias americanas (SCF), geral e na faixa etária.

O patrimônio líquido pode ser negativo: a distribuição não tem âncora em zero, e abaixo do primeiro limiar
publicado o resultado é cauda inferior. A dívida aparece como item informativo, sem percentil.
"""

from app.engine.camadas._comum import (
    Indisponivel,
    aviso_base_dolar,
    aviso_modo,
    buscar,
    com_populacao,
    concluir,
    faixa_scf,
    indisponivel,
    montar,
    para_dolar,
    tentar,
)
from app.engine.dados import Dados
from app.engine.registro import registrar
from app.engine.tipos import Camada, Distribuicao, Filtros, ItemResultado, Perfil, Resultado, ResultadoCamada

DS = "FED_SCF_2025_MICRO_NW"
EUA = "Estados Unidos"
TODAS = "todas as famílias"
DIVIDAS = "dívidas (informativo, sem percentil)"
_IDADES = {"<35": "menos de 35 anos", "75+": "75 anos ou mais"}


def _calcular(perfil: Perfil, filtros: Filtros, dados: Dados) -> ResultadoCamada:
    assert perfil.bens is not None
    liquido = perfil.bens - (perfil.dividas or 0.0)
    try:
        d = buscar(dados, DS, filtros, recorte_geo=EUA)
        dolares, ano, conversoes = para_dolar(liquido, d, filtros, dados)
    except Indisponivel as e:
        return concluir(CAMADA, (indisponivel(TODAS, e.motivo),))
    conversoes = ("patrimônio líquido = bens menos dívidas", *conversoes)

    def faixa() -> ItemResultado:
        pedida = filtros.recorte.faixa_etaria if filtros.recorte else None
        if pedida is None and perfil.idade is None:
            raise Indisponivel("preencha idade para ver isto")
        fx = pedida if pedida is not None else faixa_scf(perfil.idade or 0)
        rotulo = f"famílias com chefe de {_IDADES.get(fx, f'{fx} anos')}"
        ok, motivo = dados.celula_disponivel("scf_celulas", dataset_id=DS, faixa_idade=fx)
        if not ok:
            return indisponivel(rotulo, motivo or "combinação sem dados na fonte")
        df = buscar(dados, DS, filtros, recorte_geo=EUA, faixa_idade=fx)
        return com_populacao(montar(rotulo, dolares, df, conversoes), dados.populacao(df))

    avisos = [aviso_modo(filtros), *aviso_base_dolar(d, ano)]
    if perfil.dividas is None:
        avisos.append("dívidas não informadas: consideradas zero")
    itens = (
        com_populacao(montar(TODAS, dolares, d, conversoes), dados.populacao(d)),
        tentar("faixa etária", faixa),
        _divida(perfil, filtros, dados, d),
    )
    return concluir(CAMADA, itens, tuple(avisos))


def _divida(perfil: Perfil, filtros: Filtros, dados: Dados, d: Distribuicao) -> ItemResultado:
    if perfil.dividas is None:
        return indisponivel(DIVIDAS, "preencha dívidas para ver isto")
    dolares, _, conversoes = para_dolar(perfil.dividas, d, filtros, dados)
    return ItemResultado(
        rotulo=DIVIDAS,
        valor_usado=dolares,
        resultado=Resultado(disponivel=True, rotulo="informativo"),
        fonte=d.fonte,
        ano=d.fonte.ano_ref,
        moeda=d.moeda,
        base_preco=d.base_preco,
        conversoes=conversoes,
    )


CAMADA = registrar(
    Camada(
        id="eua_patrimonio",
        titulo="Patrimônio líquido nos Estados Unidos",
        universo="entre famílias americanas",
        unidade="US$ de patrimônio líquido por família",
        entradas=("bens",),
        datasets=(DS,),
        calcular=_calcular,
    )
)
