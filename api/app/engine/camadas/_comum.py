"""Helpers puros comuns às camadas: deflação pelo IPCA, conversão para US$, UF, faixa etária e itens."""

import re
from collections.abc import Callable
from dataclasses import replace
from typing import Any

from app.engine.conversoes import converter_moeda, deflacionar, renda_per_capita
from app.engine.dados import Dados
from app.engine.percentil import percentil
from app.engine.tipos import (
    Camada,
    Distribuicao,
    Filtros,
    ItemResultado,
    Populacao,
    Resultado,
    ResultadoCamada,
)


class Indisponivel(Exception):
    """Um item não pode ser calculado; o motivo é mostrado ao usuário e não contém valores dele."""

    def __init__(self, motivo: str) -> None:
        super().__init__(motivo)
        self.motivo = motivo


def _mes(ano: int, mes: int) -> str:
    return f"{mes:02d}/{ano}"


def _fator(fator: float) -> str:
    return f"{fator:.4f}".replace(".", ",")


def referencia(filtros: Filtros, dados: Dados) -> tuple[int, int, float]:
    """(ano, mês, índice IPCA) da data a que se referem os valores do perfil."""
    if filtros.data_referencia is None:
        return dados.ipca_mais_recente()
    ano, mes = filtros.data_referencia
    indice = dados.indice_ipca_mensal(ano, mes)
    if indice is None:
        raise Indisponivel(f"IPCA de {_mes(ano, mes)} indisponível")
    return ano, mes, indice


def _deflacionar(
    valor: float, destino: float, descricao: str, filtros: Filtros, dados: Dados
) -> tuple[float, str]:
    ano, mes, origem = referencia(filtros, dados)
    frase = f"deflacionado de {_mes(ano, mes)} para {descricao} pelo IPCA (fator {_fator(destino / origem)})"
    return deflacionar(valor, origem, destino), frase


def para_media_anual(valor: float, ano: int, filtros: Filtros, dados: Dados) -> tuple[float, str]:
    """Fluxo: da data de referência para a média do ano (preços médios do ano da distribuição)."""
    destino = dados.indice_ipca_anual(ano)
    if destino is None:
        raise Indisponivel(f"IPCA médio de {ano} indisponível")
    return _deflacionar(valor, destino, f"a média de {ano}", filtros, dados)


def para_dezembro(valor: float, ano: int, filtros: Filtros, dados: Dados) -> tuple[float, str]:
    """Estoque (saldo em 31/12): da data de referência para dezembro do ano."""
    destino = dados.indice_ipca_mensal(ano, 12)
    if destino is None:
        raise Indisponivel(f"IPCA de {_mes(ano, 12)} indisponível")
    return _deflacionar(valor, destino, _mes(ano, 12), filtros, dados)


_ANOS_FATOR = 10  # até quantos anos para trás procurar um fator de conversão quando o do ano-base falta


def ano_base(d: Distribuicao) -> int | None:
    """Ano citado na base de preço (precos_medios_2025, corrente_2024, constante_2025_C-CPI-U, PPP_2021)."""
    ano = re.search(r"\d{4}", d.base_preco)
    return None if ano is None else int(ano.group())


def para_dolar(
    valor: float, d: Distribuicao, filtros: Filtros, dados: Dados
) -> tuple[float, int, tuple[str, ...]]:
    """R$ da data de referência → US$ do ano dos dólares da distribuição: deflaciona para a média desse ano
    e divide pela PPC de consumo privado ou pela PTAX média dele. Sem o fator (ou o IPCA médio) desse ano,
    usa o ano mais próximo que tenha os dois (no empate, o anterior) e aviso_base_dolar() avisa."""
    ppc = filtros.conversao_eua == "ppc"

    def fator(ano: int) -> float | None:
        if dados.indice_ipca_anual(ano) is None:
            return None
        return dados.ppc("BRA", ano) if ppc else dados.cambio_anual(ano)

    inicio = dados.ipca_mais_recente()[0]
    candidatos = list(range(inicio, inicio - _ANOS_FATOR, -1))  # sem ano na base: o mais recente
    base = ano_base(d)
    if base is not None:
        candidatos = sorted({base, *candidatos}, key=lambda a: (abs(a - base), a))
    for ano in candidatos:
        taxa = fator(ano)
        if taxa is not None:
            break
    else:
        nome = "PPC de consumo privado" if ppc else "câmbio médio"
        raise Indisponivel(f"{nome} indisponível nos últimos {_ANOS_FATOR} anos")
    deflacionado, frase = para_media_anual(valor, ano, filtros, dados)
    if ppc:
        moeda = f"pela PPC de consumo privado de {ano} ({_fator(taxa)} R$ por US$ internacional)"
    else:
        moeda = f"pela PTAX média de {ano} ({_fator(taxa)} R$ por US$)"
    return converter_moeda(deflacionado, taxa), ano, (frase, f"convertido em US$ {moeda}")


def fator_de_moeda(base: int | None, modo: str, dados: Dados) -> tuple[int, float, str]:
    """(ano, R$ por US$, frase) para converter valores já em preços do ano `base`: a PPC de consumo privado
    ou a PTAX média desse ano; sem ela, a do ano mais próximo (no empate, o anterior), até _ANOS_FATOR anos.
    Sem deflação: os valores ficam nos preços do ano da fonte."""
    ppc = modo == "ppc"
    inicio = base if base is not None else dados.ipca_mais_recente()[0]
    candidatos = sorted(
        range(inicio - _ANOS_FATOR, inicio + _ANOS_FATOR + 1), key=lambda a: (abs(a - inicio), a)
    )
    for ano in candidatos:
        taxa = dados.ppc("BRA", ano) if ppc else dados.cambio_anual(ano)
        if taxa is not None:
            break
    else:
        nome = "PPC de consumo privado" if ppc else "câmbio médio"
        raise Indisponivel(f"{nome} indisponível a até {_ANOS_FATOR} anos de {inicio}")
    if ppc:
        frase = f"pela PPC de consumo privado de {ano} ({_fator(taxa)} R$ por US$ internacional)"
    else:
        frase = f"pela PTAX média de {ano} ({_fator(taxa)} R$ por US$)"
    return ano, taxa, frase


def aviso_modo(filtros: Filtros) -> str:
    if filtros.conversao_eua == "ppc":
        return "conversão para US$ pela PPC de consumo privado"
    return "conversão para US$ pelo câmbio (PTAX média anual)"


def aviso_base_dolar(d: Distribuicao, ano: int) -> tuple[str, ...]:
    """Aviso se os dólares da distribuição não são do ano do fator (não há inflação americana nos dados)."""
    if ano_base(d) == ano:
        return ()
    return (
        f"valores convertidos em US$ de {ano} e comparados a uma distribuição em {d.base_preco}, "
        "sem ajuste pela inflação americana",
    )


def por_pessoa(renda_familiar: float, pessoas: int) -> tuple[float, str]:
    """Renda per capita e a frase da conversão."""
    plural = "pessoa" if pessoas == 1 else "pessoas"
    return renda_per_capita(renda_familiar, pessoas), f"renda familiar dividida por {pessoas} {plural}"


def resolver_uf(sigla: str, dados: Dados) -> tuple[str, str]:
    """(código IBGE, nome) da UF; SIDRA e PNADC usam o nome como recorte, a RFB usa a sigla."""
    uf = dados.uf(sigla)
    if uf is None:
        raise Indisponivel("UF informada não existe")
    return uf


_FAIXAS_PNADC = ((18, "0-17"), (25, "18-24"), (35, "25-34"), (45, "35-44"), (55, "45-54"), (65, "55-64"))


def faixa_pnadc(idade: int, *, pessoal: bool) -> str:
    """Faixa etária da PNADC; a renda pessoal só existe a partir de 14 anos (faixa 14-17)."""
    if pessoal and idade < 14:
        raise Indisponivel("renda pessoal só é medida a partir de 14 anos")
    for limite, faixa in _FAIXAS_PNADC:
        if idade < limite:
            return "14-17" if pessoal and faixa == "0-17" else faixa
    return "65+"


_FAIXAS_SCF = ((35, "<35"), (45, "35-44"), (55, "45-54"), (65, "55-64"), (75, "65-74"))


def faixa_scf(idade: int) -> str:
    """Faixa etária do SCF (idade do chefe da família)."""
    for limite, faixa in _FAIXAS_SCF:
        if idade < limite:
            return faixa
    return "75+"


def buscar(dados: Dados, dataset_id: str, filtros: Filtros, **recorte: Any) -> Distribuicao:
    d = dados.distribuicao(dataset_id, ano=filtros.ano, **recorte)
    if d is None:
        quando = f" de {filtros.ano}" if filtros.ano is not None else ""
        raise Indisponivel(f"sem dados{quando} para este recorte")
    return d


def posicionar(
    rotulo: str,
    valor: float,
    d: Distribuicao,
    filtros: Filtros,
    dados: Dados,
    *,
    estoque: bool = False,
    conversoes: tuple[str, ...] = (),
) -> ItemResultado:
    """Deflaciona o valor de hoje para a base de preço da distribuição (o ano citado nela, senão o ano da
    fonte) e o posiciona nela."""
    deflacao = para_dezembro if estoque else para_media_anual
    ano = ano_base(d)
    convertido, frase = deflacao(valor, d.fonte.ano_ref if ano is None else ano, filtros, dados)
    return com_populacao(montar(rotulo, convertido, d, (*conversoes, frase)), dados.populacao(d))


def com_populacao(item: ItemResultado, populacao: Populacao | None) -> ItemResultado:
    """Anexa o tamanho do universo e quantos ficam abaixo do perfil: total vezes percentil, sobre 100, só com
    percentil pontual (cauda aberta, faixa ou indisponível não dizem quantos)."""
    if populacao is None:
        return item
    p = item.resultado.percentil
    abaixo = None if p is None or not item.resultado.disponivel else populacao.total * p / 100
    return replace(item, populacao=replace(populacao, abaixo=abaixo))


def montar(rotulo: str, valor: float, d: Distribuicao, conversoes: tuple[str, ...]) -> ItemResultado:
    """Posiciona um valor já convertido para a moeda e a base de preço da distribuição."""
    return ItemResultado(
        rotulo=rotulo,
        valor_usado=valor,
        resultado=percentil(valor, d),
        fonte=d.fonte,
        ano=d.fonte.ano_ref,
        moeda=d.moeda,
        base_preco=d.base_preco,
        conversoes=conversoes,
    )


def indisponivel(rotulo: str, motivo: str) -> ItemResultado:
    return ItemResultado(rotulo, None, Resultado(disponivel=False, motivo=motivo), None, None, None, None)


def tentar(rotulo: str, calcular: Callable[[], ItemResultado]) -> ItemResultado:
    try:
        return calcular()
    except Indisponivel as e:
        return indisponivel(rotulo, e.motivo)


def concluir(
    camada: Camada, itens: tuple[ItemResultado, ...], avisos: tuple[str, ...] = ()
) -> ResultadoCamada:
    """A camada está disponível se algum item estiver; senão o motivo junta os dos itens."""
    disponivel = any(i.resultado.disponivel for i in itens)
    motivos = dict.fromkeys(i.resultado.motivo for i in itens if i.resultado.motivo is not None)
    return ResultadoCamada(
        camada=camada.id,
        titulo=camada.titulo,
        universo=camada.universo,
        unidade=camada.unidade,
        resultados=itens,
        disponivel=disponivel,
        motivo=None if disponivel else "; ".join(motivos),
        avisos=avisos,
    )
