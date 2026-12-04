"""Renda pessoal de todas as fontes entre pessoas de 14 anos ou mais (PNADC 2025), Brasil e UF."""

from app.engine.camadas._comum import Indisponivel, buscar, concluir, posicionar, resolver_uf, tentar
from app.engine.dados import Dados
from app.engine.registro import registrar
from app.engine.tipos import Camada, Filtros, ItemResultado, Perfil, ResultadoCamada

DS = "IBGE_PNADC_2025_PESSOAL"


def _calcular(perfil: Perfil, filtros: Filtros, dados: Dados) -> ResultadoCamada:
    assert perfil.renda_pessoal_mensal is not None
    valor = perfil.renda_pessoal_mensal

    def brasil() -> ItemResultado:
        return posicionar("Brasil", valor, buscar(dados, DS, filtros, recorte_geo="Brasil"), filtros, dados)

    def uf() -> ItemResultado:
        if perfil.uf is None:
            raise Indisponivel("preencha UF para ver isto")
        _, nome = resolver_uf(perfil.uf, dados)
        return posicionar(nome, valor, buscar(dados, DS, filtros, recorte_geo=nome), filtros, dados)

    return concluir(CAMADA, (tentar("Brasil", brasil), tentar("UF", uf)))


CAMADA = registrar(
    Camada(
        id="br_populacao_pessoal",
        titulo="Renda pessoal na população de 14 anos ou mais",
        universo="entre pessoas de 14 anos ou mais residentes no Brasil e na UF",
        unidade="R$/mês por pessoa (rendimento pessoal de todas as fontes)",
        entradas=("renda_pessoal_mensal",),
        datasets=(DS,),
        calcular=_calcular,
    )
)
