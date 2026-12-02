"""Renda per capita em US$ PPC 2021 por dia: no mundo (1000-bin do PIP) e nas curvas do Brasil e dos EUA.

O valor do perfil é deflacionado para a média de 2021 e convertido pela PPC de 2021 do Brasil, a base de
preço do PIP. No mundo, o ano padrão é o mais recente observado (não projeção nem nowcast).
"""

from app.engine.camadas._comum import (
    Indisponivel,
    _fator,
    buscar,
    com_populacao,
    concluir,
    indisponivel,
    montar,
    para_media_anual,
    por_pessoa,
    tentar,
)
from app.engine.conversoes import renda_diaria_ppp
from app.engine.dados import Dados
from app.engine.registro import registrar
from app.engine.tipos import Camada, Filtros, ItemResultado, Perfil, ResultadoCamada

MUNDO = "WB_PIP_1000BIN_2021PPP"
PIP = "WB_PIP_PERCENTILES_2021PPP"
ROTULOS = ("mundo", "Brasil", "Estados Unidos")
AVISO_RESOLUCAO = (
    "limiares mundiais em passos de 0,1 ponto percentual; cada limiar é a média de um bin nacional de "
    "0,1% (resolução da fonte)"
)


def _ano_mundo(filtros: Filtros, dados: Dados, avisos: list[str]) -> int:
    if filtros.ano is not None:
        if dados.projecao(MUNDO, filtros.ano):
            avisos.append(f"o mundo em {filtros.ano} é projeção do Banco Mundial, não observação")
        return filtros.ano
    observados = [a for a in dados.anos(MUNDO, recorte_geo="Mundo") if not dados.projecao(MUNDO, a)]
    if not observados:
        raise Indisponivel("sem ano observado do mundo")
    return max(observados)


def _calcular(perfil: Perfil, filtros: Filtros, dados: Dados) -> ResultadoCamada:
    assert perfil.renda_familiar_mensal is not None and perfil.pessoas_na_familia is not None
    per_capita, conversao = por_pessoa(perfil.renda_familiar_mensal, perfil.pessoas_na_familia)
    try:
        em_2021, deflacao = para_media_anual(per_capita, 2021, filtros, dados)
        ppc = dados.ppc("BRA", 2021)
        if ppc is None:
            raise Indisponivel("PPC de 2021 do Brasil indisponível")
    except Indisponivel as e:
        return concluir(CAMADA, tuple(indisponivel(r, e.motivo) for r in ROTULOS))
    diario = renda_diaria_ppp(em_2021, ppc)
    conversoes = (
        conversao,
        deflacao,
        "convertido em US$ PPC de 2021 por dia: vezes 12, dividido por 365 e pela PPC de 2021 do Brasil "
        f"({_fator(ppc)} R$ por US$ PPC)",
    )
    avisos = [AVISO_RESOLUCAO]

    def mundo() -> ItemResultado:
        ano = _ano_mundo(filtros, dados, avisos)
        d = buscar(dados, MUNDO, filtros.model_copy(update={"ano": ano}), recorte_geo="Mundo")
        return com_populacao(montar("mundo", diario, d, conversoes), dados.populacao(d))

    def nacional(rotulo: str, pais: str) -> ItemResultado:
        d = buscar(dados, PIP, filtros, recorte_geo="national", pais=pais)
        return montar(rotulo, diario, d, conversoes)

    itens = (
        tentar("mundo", mundo),
        tentar("Brasil", lambda: nacional("Brasil", "BRA")),
        tentar("Estados Unidos", lambda: nacional("Estados Unidos", "USA")),
    )
    return concluir(CAMADA, itens, tuple(avisos))


CAMADA = registrar(
    Camada(
        id="mundo_bem_estar",
        titulo="Bem-estar no mundo",
        universo="no mundo, no Brasil e nos Estados Unidos",
        unidade="US$ PPC 2021/dia por pessoa",
        entradas=("renda_familiar_mensal", "pessoas_na_familia"),
        datasets=(MUNDO, PIP),
        calcular=_calcular,
    )
)
