"""Concentração (Lorenz, participações, Gini) pelas somas por faixa publicadas pela RFB.

Funções puras sobre o Release; o cache usa a versão do release na chave.
"""

from collections.abc import Callable
from functools import lru_cache
from itertools import pairwise

from app.erros import ErroAPI
from app.schemas.comum import Fonte
from app.schemas.concentracao import Concentracao, Participacoes, PontoLorenz
from app.services.release import Release, Somas

_RFB_RENDA = "RFB_CENTIS_AC2024_"
_RFB_BENS = "RFB_BENS_CENTIS_T3"
_SEM_SOMAS = "a fonte desta camada não publica somas por faixa, sem as quais não há curva de Lorenz"


def dataset(camada: str, conceito: str | None) -> str | None:
    """Dataset com somas por faixa de cada camada; None para camadas cuja fonte não as publica."""
    if camada == "br_irpf":
        return f"{_RFB_RENDA}{conceito or 'RB4'}"
    if camada == "br_patrimonio_fiscal":
        return _RFB_BENS
    return None


def concentracao(release: Release, camada: str, ano: int | None, conceito: str | None) -> Concentracao:
    return _concentracao(release, release.versao, camada, ano, conceito)


@lru_cache(maxsize=512)
def _concentracao(
    release: Release, versao: str, camada: str, ano: int | None, conceito: str | None
) -> Concentracao:
    dataset_id = dataset(camada, conceito)
    if dataset_id is None:
        return Concentracao(
            camada=camada,
            disponivel=False,
            motivo=_SEM_SOMAS,
            universo=None,
            moeda=None,
            base_preco=None,
            unidade_valores=None,
            unidade_participacoes="%",
            ano=None,
            lorenz=[],
            participacoes=None,
            gini_aproximado=None,
            fonte=None,
        )
    somas = release.somas(dataset_id, ano)
    if somas is None:
        raise ErroAPI(
            "sem_dados", "sem somas por faixa para esta combinação de ano e conceito", 404, camada=camada
        )
    lorenz = _lorenz(somas)
    return Concentracao(
        camada=camada,
        disponivel=True,
        motivo=None,
        universo=somas.universo,
        moeda=somas.moeda,
        base_preco=somas.base_preco,
        unidade_valores=somas.unidade,
        unidade_participacoes="%",
        ano=somas.fonte.ano_ref,
        lorenz=lorenz,
        participacoes=_participacoes(somas),
        gini_aproximado=_gini(lorenz),
        fonte=Fonte.model_validate(somas.fonte),
    )


def _lorenz(somas: Somas) -> list[PontoLorenz]:
    total_n = sum(f.contagem for f in somas.faixas)
    total = sum(f.soma for f in somas.faixas)
    pontos = [PontoLorenz(pop_acum=0.0, renda_acum=0.0)]
    n = s = 0.0
    for f in somas.faixas[:-1]:
        n += f.contagem
        s += f.soma
        pontos.append(PontoLorenz(pop_acum=100 * n / total_n, renda_acum=100 * s / total))
    pontos.append(PontoLorenz(pop_acum=100.0, renda_acum=100.0))  # sem o resíduo da soma em ponto flutuante
    return pontos


def _participacoes(somas: Somas) -> Participacoes:
    """Pelas faixas nominais da fonte (P99, P90, P50), não pela população acumulada das contagens."""
    total = sum(f.soma for f in somas.faixas)

    def parcela(incluir: Callable[[float], bool]) -> float:
        return 100 * sum(f.soma for f in somas.faixas if incluir(f.percentil_sup)) / total

    return Participacoes(
        top_1=parcela(lambda p: p > 99),
        top_10=parcela(lambda p: p > 90),
        metade_inferior=parcela(lambda p: p <= 50),
    )


def _gini(lorenz: list[PontoLorenz]) -> float:
    area = sum((b.pop_acum - a.pop_acum) * (a.renda_acum + b.renda_acum) / 2 for a, b in pairwise(lorenz))
    return 1 - 2 * area / 100**2
