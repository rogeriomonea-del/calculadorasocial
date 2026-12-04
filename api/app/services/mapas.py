"""Mapas por UF e por país: o limiar de uma métrica (GET, público, com cache) e o perfil em cada UF (POST).

A posição do perfil reaproveita o motor: a camada é calculada com a UF trocada e o item da UF vira o item do
mapa, o mesmo que /posicao devolveria com aquela UF. No mundo não há distribuição por país, só as médias de
bin de mundo_paises: o perfil cai numa faixa entre elas, nunca num percentil exato.
"""

import logging
from dataclasses import dataclass
from functools import lru_cache

from app.engine.camadas._comum import Indisponivel
from app.engine.camadas.mundo_bem_estar import _ano_mundo
from app.engine.percentil import _p
from app.engine.registro import ERRO_INTERNO, camadas
from app.engine.tipos import Camada, Filtros, Perfil, Resultado
from app.erros import ErroAPI, entrada_incompativel
from app.schemas.comum import Fonte, ItemResultado, fonte_comum
from app.schemas.comum import Resultado as ResultadoSaida
from app.schemas.mapa import ItemMapa, ItemMapaUsuario, Mapa, MapaUsuario
from app.services.release import METRICAS_PAIS, Pais, Release
from app.validacao import percentil_da_metrica


@dataclass(frozen=True)
class _MapaUF:
    dataset_id: str
    universo: str
    por_sigla: bool = False  # a RFB usa a sigla como recorte; SIDRA e PNADC, o nome da UF


MAPAS_UF = {
    "br_populacao_pc": _MapaUF("IBGE_SIDRA_7438", "entre residentes de cada UF"),
    "br_populacao_pessoal": _MapaUF(
        "IBGE_PNADC_2025_PESSOAL", "entre pessoas de 14 anos ou mais residentes em cada UF"
    ),
    "br_irpf": _MapaUF(
        "RFB_CENTIS_AC2024_RB4_UF", "entre declarantes de IRPF de cada UF (conceito RB4)", por_sigla=True
    ),
}
MUNDO_BEM_ESTAR = "mundo_bem_estar"
CAMADAS_COM_MAPA = frozenset({*MAPAS_UF, MUNDO_BEM_ESTAR})

_log = logging.getLogger("app.engine")
_ITEM_UF = 1  # nas camadas brasileiras, resultados = (Brasil, UF)
_UNIVERSO_PAISES = "entre residentes de cada país"
_AVISO_BIN = "o valor de cada país é a média do bin nacional de 0,1% que cruza o percentil, não o limiar"
_AVISO_FAIXA = (
    "a posição em cada país é a faixa entre as médias de bin nacionais em que o valor cai, "
    "não um percentil exato"
)
_LIMITES_PAIS = tuple((float(m.removeprefix("media_bin_p")), m) for m in METRICAS_PAIS[1:])


def exigir_mapa(camada: str) -> None:
    if camada not in CAMADAS_COM_MAPA:
        raise ErroAPI("sem_mapa", "esta camada não tem mapa por UF nem por país", 404, camada=camada)


def metrica_padrao(camada: str) -> str:
    return "media_bin_p50" if camada == MUNDO_BEM_ESTAR else "p50"


def erro_de_metrica(camada: str, metrica: str) -> dict[str, str] | None:
    if camada == MUNDO_BEM_ESTAR:
        if metrica not in METRICAS_PAIS:
            mensagem = "use media ou media_bin_p10, _p25, _p50, _p75, _p90 ou _p99 nesta camada"
            return {"campo": "query.metrica", "mensagem": mensagem}
    elif percentil_da_metrica(metrica) is None:
        return {"campo": "query.metrica", "mensagem": "use pN, com N um percentil publicado (ex. p50, p99.9)"}
    return None


def _ano_do_mundo(ano: int | None, release: Release, avisos: list[str]) -> tuple[int, tuple[Pais, ...]]:
    """O ano pedido ou o observado mais recente (como a camada), e os países dele."""
    try:
        ano_mundo = _ano_mundo(Filtros(ano=ano), release, avisos)
    except Indisponivel as e:
        raise ErroAPI("sem_dados", e.motivo, 404, camada=MUNDO_BEM_ESTAR) from e
    paises = release.paises(ano_mundo)
    if not paises:
        raise ErroAPI("sem_dados", "sem dados de países neste ano", 404, camada=MUNDO_BEM_ESTAR)
    return ano_mundo, paises


# --- GET: limiar público -----------------------------------------------------------------------------


def mapa(release: Release, camada: str, metrica: str, ano: int | None) -> Mapa:
    return _mapa(release, release.versao, camada, metrica, ano)


@lru_cache(maxsize=512)
def _mapa(release: Release, versao: str, camada: str, metrica: str, ano: int | None) -> Mapa:
    if camada == MUNDO_BEM_ESTAR:
        return _mapa_paises(release, metrica, ano)
    return _mapa_ufs(release, camada, MAPAS_UF[camada], metrica, ano)


def _mapa_ufs(release: Release, camada: str, cfg: _MapaUF, metrica: str, ano: int | None) -> Mapa:
    p = percentil_da_metrica(metrica)
    assert p is not None  # validada na rota
    ufs = [(codigo, sigla, nome, sigla if cfg.por_sigla else nome) for codigo, sigla, nome in release.ufs()]
    if ano is None:  # um só ano para todas as UFs: o mais recente de qualquer uma
        ano = max((a for *_, r in ufs for a in release.anos(cfg.dataset_id, recorte_geo=r)), default=None)
    dists = {
        sigla: None if ano is None else release.distribuicao(cfg.dataset_id, ano=ano, recorte_geo=recorte)
        for _, sigla, _, recorte in ufs
    }
    existentes = [d for d in dists.values() if d is not None]
    if ano is None or not existentes:
        raise ErroAPI("sem_dados", "sem dados neste ano para esta camada", 404, camada=camada)
    if not any(p in dict(d.limiares) for d in existentes):
        raise entrada_incompativel(
            [{"campo": "query.metrica", "mensagem": "percentil não publicado nesta camada"}], camada
        )
    itens = []
    for codigo, sigla, nome, _ in ufs:
        d = dists[sigla]
        valor = None if d is None else dict(d.limiares).get(p)
        motivo = None
        if d is None:
            motivo = "sem dados desta UF no ano"
        elif valor is None:
            motivo = "percentil não publicado nesta UF"
        itens.append(
            ItemMapa(
                codigo=codigo,
                sigla=sigla,
                nome=nome,
                tem_geometria=None,
                valor=valor,
                disponivel=valor is not None,
                motivo=motivo,
                fonte=None if d is None else Fonte.model_validate(d.fonte),
            )
        )
    base = existentes[0]
    return Mapa(
        camada=camada,
        nivel="uf",
        metrica=metrica,
        rotulo_metrica=_p(p),
        universo=cfg.universo,
        unidade=base.unidade,
        moeda=base.moeda,
        base_preco=base.base_preco,
        ano=ano,
        itens=itens,
        fonte=fonte_comum([d.fonte for d in existentes]),
        avisos=[],
    )


def _mapa_paises(release: Release, metrica: str, ano: int | None) -> Mapa:
    avisos: list[str] = []
    ano_mundo, paises = _ano_do_mundo(ano, release, avisos)
    if metrica == "media":
        rotulo = "média do país"
    else:
        rotulo = f"média do bin nacional que cruza {_p(float(metrica.removeprefix('media_bin_p')))}"
        avisos.insert(0, _AVISO_BIN)
    return Mapa(
        camada=MUNDO_BEM_ESTAR,
        nivel="pais",
        metrica=metrica,
        rotulo_metrica=rotulo,
        universo=_UNIVERSO_PAISES,
        unidade=_camada(MUNDO_BEM_ESTAR).unidade,
        moeda=paises[0].moeda,
        base_preco=paises[0].base_preco,
        ano=ano_mundo,
        itens=[
            ItemMapa(
                codigo=p.codigo,
                sigla=None,
                nome=p.nome,
                tem_geometria=p.tem_geometria,
                valor=p.metricas[metrica],
                disponivel=True,
                motivo=None,
                fonte=Fonte.model_validate(p.fonte),
            )
            for p in paises
        ],
        fonte=fonte_comum([p.fonte for p in paises]),
        avisos=avisos,
    )


# --- POST: o perfil em cada UF ou país (sem cache: o perfil nunca é guardado) --------------------------


def _camada(camada: str) -> Camada:
    return next(c for c in camadas() if c.id == camada)


def mapa_usuario(release: Release, camada: Camada, perfil: Perfil, filtros: Filtros) -> MapaUsuario:
    if camada.id == MUNDO_BEM_ESTAR:
        return _paises_usuario(release, camada, perfil, filtros)
    if filtros.ano is not None:  # como no GET: ano sem dados em nenhuma UF é 404, não 27 itens vazios
        cfg = MAPAS_UF[camada.id]
        recortes = [sigla if cfg.por_sigla else nome for _, sigla, nome in release.ufs()]
        if not any(filtros.ano in release.anos(cfg.dataset_id, recorte_geo=r) for r in recortes):
            raise ErroAPI("sem_dados", "sem dados neste ano para esta camada", 404, camada=camada.id)
    itens = []
    avisos: dict[str, None] = {}
    for codigo, sigla, nome in release.ufs():
        local = {"rotulo": nome, "codigo": codigo, "sigla": sigla, "nome": nome, "tem_geometria": None}
        try:
            rc = camada.calcular(perfil.model_copy(update={"uf": sigla}), filtros, release)
            item = ItemResultado.model_validate(rc.resultados[_ITEM_UF]).model_dump()
        except Exception as e:
            # cada UF isolada: a falha de uma não derruba o mapa; no log, só a camada, a UF e o tipo
            _log.error("camada %s falhou na UF %s com %s", camada.id, sigla, type(e).__name__)
            itens.append(ItemMapaUsuario.model_validate(_item_com_erro() | local))
            continue
        avisos |= dict.fromkeys(rc.avisos)
        itens.append(ItemMapaUsuario.model_validate(item | local))
    return MapaUsuario(
        camada=camada.id,
        nivel="uf",
        titulo=camada.titulo,
        universo=MAPAS_UF[camada.id].universo,
        unidade=camada.unidade,
        ano=next((i.ano for i in itens if i.ano is not None), None),
        itens=itens,
        avisos=list(avisos),
    )


def _item_com_erro() -> dict[str, object]:
    """Campos de ItemResultado para um recorte cujo cálculo levantou exceção."""
    return {
        "valor_usado": None,
        "resultado": ResultadoSaida.model_validate(Resultado(disponivel=False, motivo=ERRO_INTERNO)),
        "fonte": None,
        "ano": None,
        "moeda": None,
        "base_preco": None,
        "conversoes": [],
        "populacao": None,
    }


def _faixa(valor: float, pais: Pais) -> Resultado:
    """Faixa entre as médias de bin nacionais vizinhas do valor: (0, 10) abaixo da de P10, (99, 100) acima
    da de P99."""
    piso, teto = 0.0, 100.0
    for p, metrica in _LIMITES_PAIS:
        if valor < pais.metricas[metrica]:
            teto = p
            break
        piso = p
    if piso == 0.0:
        rotulo = f"abaixo da média do bin de {_p(teto)}"
    elif teto == 100.0:
        rotulo = f"acima da média do bin de {_p(piso)}"
    else:
        rotulo = f"entre as médias dos bins de {_p(piso)} e {_p(teto)}"
    return Resultado(disponivel=True, faixa=(piso, teto), rotulo=rotulo)


def _paises_usuario(release: Release, camada: Camada, perfil: Perfil, filtros: Filtros) -> MapaUsuario:
    """O valor diário em US$ PPC 2021 vem da camada (mesmas conversões de /posicao); a faixa, de cada país."""
    rc = camada.calcular(perfil, filtros, release)
    avisos = [_AVISO_FAIXA]
    ano, paises = _ano_do_mundo(filtros.ano, release, avisos)
    base = next((i for i in rc.resultados if i.valor_usado is not None), None)
    itens = []
    conversoes: tuple[str, ...] = ()
    for pais in paises:
        rotulo = pais.nome or pais.codigo  # sem geometria na malha não há nome: o rótulo é o código
        local = {
            "rotulo": rotulo,
            "codigo": pais.codigo,
            "sigla": None,
            "nome": pais.nome,
            "tem_geometria": pais.tem_geometria,
        }
        if base is None or base.valor_usado is None:  # a conversão falhou (ex. IPCA da data de referência)
            resultado = Resultado(disponivel=False, motivo=rc.motivo or "sem dados")
            valor = None
        else:
            try:
                resultado = _faixa(base.valor_usado, pais)
            except Exception as e:
                _log.error("camada %s falhou no país %s com %s", camada.id, pais.codigo, type(e).__name__)
                itens.append(ItemMapaUsuario.model_validate(_item_com_erro() | local))
                continue
            valor, conversoes = base.valor_usado, base.conversoes
        itens.append(
            ItemMapaUsuario(
                codigo=pais.codigo,
                sigla=None,
                nome=pais.nome,
                tem_geometria=pais.tem_geometria,
                rotulo=rotulo,
                valor_usado=valor,
                resultado=ResultadoSaida.model_validate(resultado),
                fonte=Fonte.model_validate(pais.fonte),
                populacao=None,
                ano=ano,
                moeda=pais.moeda,
                base_preco=pais.base_preco,
                conversoes=list(conversoes),
            )
        )
    return MapaUsuario(
        camada=camada.id,
        nivel="pais",
        titulo=camada.titulo,
        universo=_UNIVERSO_PAISES,
        unidade=camada.unidade,
        ano=ano,
        itens=itens,
        avisos=avisos,
    )
