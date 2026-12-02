"""Renda entre declarantes de IRPF: centis da RFB (ano-calendário 2024) no conceito escolhido.

A Receita só publica centis por UF no conceito RB4; com outro conceito o item UF fica indisponível.
"""

from app.engine.camadas._comum import Indisponivel, buscar, concluir, posicionar, resolver_uf, tentar
from app.engine.dados import Dados
from app.engine.registro import registrar
from app.engine.tipos import Camada, Filtros, ItemResultado, Perfil, ResultadoCamada

_PREFIXO = "RFB_CENTIS_AC2024_"
_CONCEITOS = ("RTB", *(f"RB{i}" for i in range(1, 11)))
DS_UF = f"{_PREFIXO}RB4_UF"


def _calcular(perfil: Perfil, filtros: Filtros, dados: Dados) -> ResultadoCamada:
    assert perfil.renda_pessoal_mensal is not None
    valor = perfil.renda_pessoal_mensal * 12
    conversoes = ("renda mensal multiplicada por 12",)

    def brasil() -> ItemResultado:
        d = buscar(dados, f"{_PREFIXO}{filtros.conceito_ir}", filtros, recorte_geo="Brasil")
        return posicionar("Brasil", valor, d, filtros, dados, conversoes=conversoes)

    def uf() -> ItemResultado:
        if filtros.conceito_ir != "RB4":
            raise Indisponivel("a Receita só publica centis por UF no conceito RB4")
        if perfil.uf is None:
            raise Indisponivel("preencha UF para ver isto")
        _, nome = resolver_uf(perfil.uf, dados)
        d = buscar(dados, DS_UF, filtros, recorte_geo=perfil.uf)  # a RFB usa a sigla como recorte
        return posicionar(nome, valor, d, filtros, dados, conversoes=conversoes)

    return concluir(CAMADA, (tentar("Brasil", brasil), tentar("UF", uf)))


CAMADA = registrar(
    Camada(
        id="br_irpf",
        titulo="Renda entre declarantes de IRPF",
        universo="entre declarantes de IRPF no Brasil e na UF",
        unidade="R$/ano por declarante",
        entradas=("renda_pessoal_mensal",),
        datasets=(*(f"{_PREFIXO}{c}" for c in _CONCEITOS), DS_UF),
        calcular=_calcular,
    )
)
