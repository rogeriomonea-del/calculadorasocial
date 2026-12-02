"""Conversões de valores: deflação, câmbio, renda per capita e renda diária em PPC. Funções puras."""


def deflacionar(valor: float, indice_origem: float, indice_destino: float) -> float:
    if not (indice_origem > 0 and indice_destino > 0):
        raise ValueError("os índices de preço devem ser positivos")
    return valor * indice_destino / indice_origem


def converter_moeda(valor: float, taxa: float) -> float:
    """taxa = unidades da moeda de origem por 1 unidade da moeda de destino."""
    if not taxa > 0:
        raise ValueError("a taxa de conversão deve ser positiva")
    return valor / taxa


def renda_per_capita(renda_familiar: float, pessoas: int) -> float:
    if pessoas < 1:
        raise ValueError("o número de pessoas deve ser ao menos 1")
    return renda_familiar / pessoas


def renda_diaria_ppp(renda_mensal_pc_brl_2021: float, ppc_2021: float) -> float:
    if not ppc_2021 > 0:
        raise ValueError("a ppc deve ser positiva")
    return renda_mensal_pc_brl_2021 * 12 / 365 / ppc_2021


def converter_limiares(
    limiares: tuple[tuple[float, float], ...], taxa: float, *, para_dolar: bool
) -> tuple[tuple[float, float], ...]:
    """Limiares (percentil, valor) noutra moeda: taxa = R$ por US$; divide para dólar, multiplica para real.
    O percentil não muda: a conversão por um fator único preserva a ordem."""
    if not taxa > 0:
        raise ValueError("a taxa de conversão deve ser positiva")
    return tuple((p, v / taxa if para_dolar else v * taxa) for p, v in limiares)
