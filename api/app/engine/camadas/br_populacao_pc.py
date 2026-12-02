"""Renda domiciliar per capita entre residentes (SIDRA 7438), no Brasil e na UF do perfil."""

from app.engine.camadas._comum import Indisponivel, buscar, concluir, posicionar, resolver_uf, tentar
from app.engine.conversoes import renda_per_capita
from app.engine.dados import Dados
from app.engine.registro import registrar
from app.engine.tipos import Camada, Filtros, ItemResultado, Perfil, ResultadoCamada

DS = "IBGE_SIDRA_7438"


def _calcular(perfil: Perfil, filtros: Filtros, dados: Dados) -> ResultadoCamada:
    assert perfil.renda_familiar_mensal is not None and perfil.pessoas_na_familia is not None
    pessoas = perfil.pessoas_na_familia
    valor = renda_per_capita(perfil.renda_familiar_mensal, pessoas)
    conversoes = (f"renda familiar dividida por {pessoas} {'pessoa' if pessoas == 1 else 'pessoas'}",)

    def brasil() -> ItemResultado:
        d = buscar(dados, DS, filtros, recorte_geo="Brasil")
        return posicionar("Brasil", valor, d, filtros, dados, conversoes=conversoes)

    def uf() -> ItemResultado:
        if perfil.uf is None:
            raise Indisponivel("preencha UF para ver isto")
        _, nome = resolver_uf(perfil.uf, dados)
        d = buscar(dados, DS, filtros, recorte_geo=nome)
        return posicionar(nome, valor, d, filtros, dados, conversoes=conversoes)

    return concluir(CAMADA, (tentar("Brasil", brasil), tentar("UF", uf)))


CAMADA = registrar(
    Camada(
        id="br_populacao_pc",
        titulo="Renda domiciliar per capita na população",
        universo="entre residentes no Brasil e na UF",
        unidade="R$/mês por pessoa (rendimento domiciliar per capita)",
        entradas=("renda_familiar_mensal", "pessoas_na_familia"),
        datasets=(DS,),
        calcular=_calcular,
    )
)
