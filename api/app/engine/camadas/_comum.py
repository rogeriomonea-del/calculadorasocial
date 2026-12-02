"""Helpers puros comuns às camadas: deflação pelo IPCA, UF, faixa etária e montagem dos resultados."""

from collections.abc import Callable
from typing import Any

from app.engine.conversoes import deflacionar, renda_per_capita
from app.engine.dados import Dados
from app.engine.percentil import percentil
from app.engine.tipos import Camada, Distribuicao, Filtros, ItemResultado, Resultado, ResultadoCamada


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
    """Deflaciona o valor de hoje para a base de preço da distribuição e o posiciona nela."""
    ano = d.fonte.ano_ref
    deflacao = para_dezembro if estoque else para_media_anual
    convertido, frase = deflacao(valor, ano, filtros, dados)
    return ItemResultado(
        rotulo=rotulo,
        valor_usado=convertido,
        resultado=percentil(convertido, d),
        fonte=d.fonte,
        ano=ano,
        moeda=d.moeda,
        base_preco=d.base_preco,
        conversoes=(*conversoes, frase),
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
