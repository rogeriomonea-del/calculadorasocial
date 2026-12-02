"""Séries anuais: o limiar de um percentil ano a ano (GET, público, com cache) e o perfil em cada ano (POST).

O perfil é posicionado pelo motor: a camada é calculada uma vez por ano, com filtros.ano naquele ano, e cada
ponto traz os mesmos itens de /posicao. Em br_populacao_pc a série usa a SIDRA 7438 nominal de cada ano com a
renda deflacionada pelo IPCA; ela é conferida com a SIDRA 7526, que o IBGE já publica a preços de 2025.
"""

import logging
from dataclasses import dataclass
from functools import lru_cache
from typing import Literal

from app.engine.camadas.mundo_bem_estar import AVISO_RESOLUCAO
from app.engine.conversoes import deflacionar
from app.engine.percentil import _p, inverso
from app.engine.registro import ERRO_INTERNO
from app.engine.tipos import Camada, Distribuicao, Filtros, Perfil
from app.engine.tipos import Fonte as FonteMotor
from app.erros import ErroAPI, entrada_incompativel
from app.schemas.comum import Fonte, ItemResultado, fonte_comum
from app.schemas.serie import Limiares, PontoLimiar, PontoSerieUsuario, SerieLimiar, SerieUsuario
from app.services.release import ANO_BASE_7526, IPCA, MUNDO, PPC, PTAX, Release

_log = logging.getLogger("app.engine")
SIDRA_7438 = "IBGE_SIDRA_7438"
LIMITE_7526 = 0.02  # diferença relativa acima da qual a série avisa


@dataclass(frozen=True)
class _Serie:
    dataset_id: str
    recorte_geo: str
    rotulo: str
    # como levar o limiar aos preços do último ano: IPCA médio (fluxo), IPCA de dezembro (estoque em 31/12)
    # ou nada, quando a fonte já publica a preços constantes
    real: Literal["media", "dezembro", "constante"]
    # como o valor do perfil (R$, deflacionado pelo IPCA) chega à moeda da série: fica em R$, vai a US$ pela
    # PPC ou pela PTAX conforme filtros.conversao_eua, ou sempre pela PPC (mundo, em US$ PPC 2021)
    dolar: Literal["nao", "filtro", "ppc"] = "nao"


SERIES = {
    "br_populacao_pc": _Serie(SIDRA_7438, "Brasil", "Brasil", "media"),
    "br_patrimonio_fiscal": _Serie("RFB_BENS_CENTIS_T3", "Brasil", "Brasil", "dezembro"),
    "eua_renda": _Serie("CENSUS_P60_289_T6", "Estados Unidos", "Estados Unidos", "constante", "filtro"),
    "mundo_bem_estar": _Serie(MUNDO, "Mundo", "mundo", "constante", "ppc"),
}


def exigir_serie(camada: str) -> None:
    if camada not in SERIES:
        raise ErroAPI("sem_serie", "esta camada não tem série histórica", 404, camada=camada)


# --- GET: limiar ano a ano ---------------------------------------------------------------------------


def limiares(release: Release, camada: str, p: float, uf: str | None) -> Limiares:
    return _limiares(release, release.versao, camada, p, uf)


@lru_cache(maxsize=512)
def _limiares(release: Release, versao: str, camada: str, p: float, uf: str | None) -> Limiares:
    cfg = SERIES[camada]
    recortes = [(cfg.rotulo, cfg.recorte_geo)]
    if uf is not None:
        uf_release = release.uf(uf)
        assert uf_release is not None  # validada na rota
        recortes.append((uf_release[1], uf_release[1]))  # a SIDRA usa o nome da UF como recorte
    ultimo = max(
        d.limiares[-1][0]
        for _, recorte in recortes
        for ano in release.anos(cfg.dataset_id, recorte_geo=recorte)
        if (d := release.distribuicao(cfg.dataset_id, ano=ano, recorte_geo=recorte)) is not None
    )
    if p > ultimo:  # como em /mapa: a série inteira sairia nula
        mensagem = f"acima do último percentil publicado nesta camada ({_p(ultimo)})"
        raise entrada_incompativel([{"campo": "query.metrica", "mensagem": mensagem}], camada)
    series = [_serie_limiar(release, cfg, p, rotulo, recorte) for rotulo, recorte in recortes]
    recente = release.distribuicao(cfg.dataset_id, recorte_geo=cfg.recorte_geo)
    assert recente is not None
    avisos = []
    if cfg.real == "constante":
        avisos.append(
            f"valores publicados em {recente.base_preco}, já a preços constantes: sem deflação pelo IPCA"
        )
    if cfg.dataset_id == MUNDO:
        avisos.append(AVISO_RESOLUCAO)
    return Limiares(
        camada=camada,
        metrica=f"p{p:g}",
        rotulo_metrica=_p(p),
        unidade=recente.unidade,
        moeda=recente.moeda,
        series=series,
        avisos=avisos,
        fontes_auxiliares=_auxiliares(release, [] if cfg.real == "constante" else [IPCA]),
    )


def _auxiliares(release: Release, dataset_ids: list[str]) -> list[Fonte]:
    fontes = (release.fonte_auxiliar(d) for d in dataset_ids)
    return [Fonte.model_validate(f) for f in fontes if f is not None]


def _indice(release: Release, cfg: _Serie, ano: int) -> float | None:
    if cfg.real == "dezembro":
        return release.indice_ipca_mensal(ano, 12)
    return release.indice_ipca_anual(ano)


def _serie_limiar(release: Release, cfg: _Serie, p: float, rotulo: str, recorte: str) -> SerieLimiar:
    anos = release.anos(cfg.dataset_id, recorte_geo=recorte)
    ultimo = anos[-1]
    destino = _indice(release, cfg, ultimo)
    pontos = []
    d: Distribuicao | None = None
    for ano in anos:
        d = release.distribuicao(cfg.dataset_id, ano=ano, recorte_geo=recorte)
        assert d is not None
        valor = inverso(p, d)
        origem = _indice(release, cfg, ano)
        if cfg.real == "constante" or valor is None:
            real = valor
        elif origem is None or destino is None:
            real = None
        else:
            real = deflacionar(valor, origem, destino)
        pontos.append(
            PontoLimiar(
                ano=ano,
                valor=valor,
                base_preco=d.base_preco,
                valor_real=real,
                projecao=release.projecao(cfg.dataset_id, ano),
                interpolado=p not in dict(d.limiares),
                fonte=Fonte.model_validate(d.fonte),
            )
        )
    assert d is not None
    if cfg.real == "constante":
        base_real = d.base_preco
    else:
        base_real = f"dezembro_{ultimo}" if cfg.real == "dezembro" else f"precos_medios_{ultimo}"
    return SerieLimiar(rotulo=rotulo, universo=d.universo, base_preco_real=base_real, pontos=pontos)


# --- POST: o perfil em cada ano (sem cache: o perfil nunca é guardado) -------------------------------


def serie_usuario(release: Release, camada: Camada, perfil: Perfil, filtros: Filtros) -> SerieUsuario:
    cfg = SERIES[camada.id]
    pontos = []
    for ano in release.anos(cfg.dataset_id, recorte_geo=cfg.recorte_geo):
        projecao = release.projecao(cfg.dataset_id, ano)
        try:
            rc = camada.calcular(perfil, filtros.model_copy(update={"ano": ano}), release)
            itens = [ItemResultado.model_validate(i) for i in rc.resultados]
        except Exception as e:
            # cada ano isolado: a falha de um não derruba a série; no log, só a camada, o ano e o tipo
            _log.error("camada %s falhou no ano %s com %s", camada.id, ano, type(e).__name__)
            pontos.append(
                PontoSerieUsuario(
                    ano=ano, projecao=projecao, disponivel=False, motivo=ERRO_INTERNO, itens=[], avisos=[]
                )
            )
            continue
        pontos.append(
            PontoSerieUsuario(
                ano=ano,
                projecao=projecao,
                disponivel=rc.disponivel,
                motivo=rc.motivo,
                itens=itens,
                avisos=list(rc.avisos),
            )
        )
    avisos = []
    auxiliares = [Fonte.model_validate(f) for f in _conversoes(release, cfg, filtros)]
    if cfg.dataset_id == SIDRA_7438:
        recortes = ["Brasil"]
        uf = None if perfil.uf is None else release.uf(perfil.uf)
        if uf is not None:
            recortes.append(uf[1])
        avisados = [(r, a) for r in recortes if (a := aviso_7526(release, r)) is not None]
        avisos = [a for _, a in avisados]
        conferidas = [c.fonte for r, _ in avisados for c in comparar_7526(release, r)]
        if conferidas:
            auxiliares.append(fonte_comum(conferidas))
    return SerieUsuario(
        camada=camada.id,
        titulo=camada.titulo,
        universo=camada.universo,
        unidade=camada.unidade,
        pontos=pontos,
        avisos=avisos,
        fontes_auxiliares=auxiliares,
    )


def _conversoes(release: Release, cfg: _Serie, filtros: Filtros) -> list[FonteMotor]:
    """Fontes das conversões do valor do perfil: IPCA sempre; PPC ou PTAX quando vai a dólares."""
    ids = [IPCA]
    if cfg.dolar == "ppc" or (cfg.dolar == "filtro" and filtros.conversao_eua == "ppc"):
        ids.append(PPC)
    elif cfg.dolar == "filtro":
        ids.append(PTAX)
    return [f for d in ids if (f := release.fonte_auxiliar(d)) is not None]


# --- conferência com a SIDRA 7526 --------------------------------------------------------------------


@dataclass(frozen=True)
class Comparacao7526:
    ano: int
    p50_ipca: float  # P50 da 7438 do ano, levado a preços médios de 2025 pelo IPCA
    p50_7526: float  # P50 da 7526 do ano, a preços médios de 2025 pelo deflator do IBGE
    diferenca: float  # relativa: p50_ipca / p50_7526 - 1
    fonte: FonteMotor  # a linha da 7526 conferida


def comparar_7526(release: Release, recorte_geo: str) -> tuple[Comparacao7526, ...]:
    return _comparar_7526(release, release.versao, recorte_geo)


@lru_cache(maxsize=64)
def _comparar_7526(release: Release, versao: str, recorte_geo: str) -> tuple[Comparacao7526, ...]:
    destino = release.indice_ipca_anual(ANO_BASE_7526)
    if destino is None:
        return ()
    comparacoes = []
    for ano in release.anos(SIDRA_7438, recorte_geo=recorte_geo):
        d = release.distribuicao(SIDRA_7438, ano=ano, recorte_geo=recorte_geo)
        p50 = None if d is None else dict(d.limiares).get(50.0)
        referencia = release.sidra_7526(recorte_geo, ano, 50.0)
        origem = release.indice_ipca_anual(ano)
        if p50 is None or referencia is None or origem is None:
            continue
        nosso = deflacionar(p50, origem, destino)
        comparacoes.append(
            Comparacao7526(ano, nosso, referencia[0], nosso / referencia[0] - 1, referencia[1])
        )
    return tuple(comparacoes)


def aviso_7526(release: Release, recorte_geo: str) -> str | None:
    """Aviso quando, em algum ano, a deflação pelo IPCA se afasta mais de 2% da que o IBGE publica."""
    acima = [c for c in comparar_7526(release, recorte_geo) if abs(c.diferenca) > LIMITE_7526]
    if not acima:
        return None
    maxima = max(acima, key=lambda c: abs(c.diferenca))
    anos = ", ".join(str(c.ano) for c in acima)
    pct = f"{abs(maxima.diferenca) * 100:.1f}".replace(".", ",")
    return (
        f"{recorte_geo}: o P50 da SIDRA 7438 levado a preços médios de {ANO_BASE_7526} pelo IPCA difere do "
        f"da SIDRA 7526 (deflacionada pelo IBGE) em mais de 2% em {anos}; diferença máxima de {pct}% em "
        f"{maxima.ano}"
    )
