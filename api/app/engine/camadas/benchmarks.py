"""Valores de referência: médias dos Grandes Números do IRPF por faixa etária, sexo e UF (e Brasil) e a
mediana da SPE por sexo. Cada item é uma referência ao lado do resultado, nunca um percentil.
"""

from functools import partial

from app.engine.camadas._comum import Indisponivel, concluir, indisponivel, resolver_uf, tentar
from app.engine.dados import Dados
from app.engine.registro import registrar
from app.engine.tipos import Camada, Filtros, ItemResultado, Perfil, Resultado, ResultadoCamada

GN = "RFB_GN_AC2024_TAB3"
SPE = "SPE_2025_COMB_2023"
_VARIAVEIS = (
    ("rendimento_total", "rendimento total"),
    ("bens_e_direitos", "bens e direitos"),
    ("dividas_e_onus", "dívidas e ônus"),
)
_FAIXAS_GN = (
    (19, "0-18"),
    (31, "19-30"),
    (41, "31-40"),
    (51, "41-50"),
    (61, "51-60"),
    (71, "61-70"),
    (81, "71-80"),
)


def _faixa_gn(idade: int) -> tuple[str, str]:
    """(rótulo da faixa na Tab3 dos Grandes Números, texto para o usuário)."""
    for limite, faixa in _FAIXAS_GN:
        if idade < limite:
            return faixa, f"{faixa} anos"
    return "81+", "81 anos ou mais"


def _referencia(rotulo: str, filtros: Filtros, dados: Dados, **chave: str) -> ItemResultado:
    if filtros.ano is not None:
        chave["ano_ref"] = str(filtros.ano)
    refs = dados.benchmark(**chave)
    if not refs:
        if filtros.ano is not None:
            raise Indisponivel(f"sem dados de {filtros.ano} para este recorte")
        raise Indisponivel("combinação sem dados na fonte")
    if len(refs) > 1:  # não há como escolher; vira motivo do item, sem derrubar a camada
        raise Indisponivel("referência ambígua")
    (ref,) = refs
    if ref.valor is None:
        raise Indisponivel(ref.notas or "valor suprimido na fonte")
    ano = ref.fonte.ano_ref
    return ItemResultado(
        rotulo=f"{rotulo} ({ref.unidade})",
        valor_usado=ref.valor,
        resultado=Resultado(
            disponivel=True, rotulo="referência", avisos=() if ref.notas is None else (ref.notas,)
        ),
        fonte=ref.fonte,
        ano=ano,
        moeda="BRL",
        base_preco=f"corrente_{ano}",
        conversoes=(f"valor publicado pela fonte, em R$ correntes de {ano}, sem deflação",),
    )


def _calcular(perfil: Perfil, filtros: Filtros, dados: Dados) -> ResultadoCamada:
    assert perfil.idade is not None and perfil.sexo is not None
    sexo = perfil.sexo
    faixa, texto_faixa = _faixa_gn(perfil.idade)

    def grandes_numeros(geo: str) -> list[ItemResultado]:
        itens = []
        for variavel, nome in _VARIAVEIS:
            rotulo = f"média de {nome}, {geo}, {texto_faixa}, {sexo}"
            chave = {"recorte_geo": geo, "faixa_idade": faixa, "sexo": sexo, "variavel": variavel}
            busca = partial(_referencia, rotulo, filtros, dados, dataset_id=GN, estatistica="media", **chave)
            itens.append(tentar(rotulo, busca))
        return itens

    itens = grandes_numeros("Brasil")
    try:
        if perfil.uf is None:
            raise Indisponivel("preencha UF para ver isto")
        _, nome_uf = resolver_uf(perfil.uf, dados)
        itens += grandes_numeros(nome_uf)
    except Indisponivel as e:
        itens.append(indisponivel("UF", e.motivo))
    rotulo = f"mediana do rendimento anual dos adultos, Brasil, {sexo}"
    spe = {"recorte_geo": "Brasil", "sexo": sexo, "variavel": "rendimento_anual", "estatistica": "mediana"}
    itens.append(tentar(rotulo, partial(_referencia, rotulo, filtros, dados, dataset_id=SPE, **spe)))
    return concluir(CAMADA, tuple(itens))


CAMADA = registrar(
    Camada(
        id="benchmarks",
        titulo="Valores de referência",
        universo="declarantes de IRPF (Grandes Números) e adultos (SPE)",
        unidade="R$ correntes do ano da fonte",
        entradas=("idade", "sexo"),
        datasets=(GN, SPE),
        calcular=_calcular,
    )
)
