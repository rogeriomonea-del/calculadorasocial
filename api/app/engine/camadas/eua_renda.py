"""Renda familiar anual convertida em US$ (PPC de consumo privado ou PTAX) entre domicílios americanos."""

from app.engine.camadas._comum import (
    Indisponivel,
    aviso_base_dolar,
    aviso_modo,
    buscar,
    concluir,
    indisponivel,
    montar,
    para_dolar,
)
from app.engine.dados import Dados
from app.engine.registro import registrar
from app.engine.tipos import Camada, Filtros, Perfil, ResultadoCamada

DS = "CENSUS_P60_289_T6"
EUA = "Estados Unidos"


def _calcular(perfil: Perfil, filtros: Filtros, dados: Dados) -> ResultadoCamada:
    assert perfil.renda_familiar_mensal is not None
    try:
        d = buscar(dados, DS, filtros, recorte_geo=EUA)
        dolares, ano, conversoes = para_dolar(perfil.renda_familiar_mensal * 12, d, filtros, dados)
    except Indisponivel as e:
        return concluir(CAMADA, (indisponivel(EUA, e.motivo),))
    item = montar(EUA, dolares, d, ("renda mensal multiplicada por 12", *conversoes))
    return concluir(CAMADA, (item,), (aviso_modo(filtros), *aviso_base_dolar(d, ano)))


CAMADA = registrar(
    Camada(
        id="eua_renda",
        titulo="Renda familiar nos Estados Unidos",
        universo="entre domicílios americanos",
        unidade="US$/ano por domicílio (renda monetária)",
        entradas=("renda_familiar_mensal",),
        datasets=(DS,),
        calcular=_calcular,
    )
)
