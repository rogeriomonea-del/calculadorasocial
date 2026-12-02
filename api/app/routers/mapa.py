from typing import Annotated, Any

from fastapi import APIRouter, Query

from app.dependencias import ReleaseCarregado
from app.erros import rejeitar
from app.schemas.erro import RESPOSTAS_ERRO, Erro
from app.schemas.mapa import Mapa, MapaUsuario, ParametrosMapa, PedidoMapa
from app.services import mapas
from app.validacao import erro_de_ano, erro_de_uf, erros_de_entradas, exigir_camada

router = APIRouter(tags=["mapa"])

_SO_RB4 = "a Receita só publica centis por UF no conceito RB4"
_404: dict[int | str, dict[str, Any]] = {
    404: {"model": Erro, "description": "camada inexistente, sem mapa ou sem dados no ano"}
}


@router.get("/mapa/{camada}", response_model=Mapa, responses={**_404, **RESPOSTAS_ERRO})
def mapa(camada: str, params: Annotated[ParametrosMapa, Query()], release: ReleaseCarregado) -> Mapa:
    """Valor de uma métrica (pN, ou a média do bin nacional no mundo) em cada UF ou país."""
    exigir_camada(camada)
    mapas.exigir_mapa(camada)
    metrica = params.metrica or mapas.metrica_padrao(camada)
    invalidos = [e for e in (erro_de_ano(params.ano, release, "query.ano"),) if e is not None]
    incompativeis = [e for e in (mapas.erro_de_metrica(camada, metrica),) if e is not None]
    if params.conceito is not None and camada != "br_irpf":
        incompativeis.append({"campo": "query.conceito", "mensagem": "não se aplica a esta camada"})
    elif params.conceito not in (None, "RB4"):
        incompativeis.append({"campo": "query.conceito", "mensagem": _SO_RB4})
    rejeitar(camada, invalidos, incompativeis)
    return mapas.mapa(release, camada, metrica, params.ano)


@router.post("/mapa/{camada}", response_model=MapaUsuario, responses={**_404, **RESPOSTAS_ERRO})
def mapa_usuario(camada: str, pedido: PedidoMapa, release: ReleaseCarregado) -> MapaUsuario:
    """Posição do perfil em cada UF (ou a faixa entre médias de bin em cada país, no mundo)."""
    registrada = exigir_camada(camada)
    mapas.exigir_mapa(camada)
    incompativeis = erros_de_entradas(registrada, pedido.perfil)
    invalidos = [
        e
        for e in (
            erro_de_uf(pedido.perfil.uf, release, "perfil.uf"),
            erro_de_ano(pedido.filtros.ano, release, "filtros.ano"),
        )
        if e is not None
    ]
    if camada == "br_irpf" and pedido.filtros.conceito_ir != "RB4":
        incompativeis.append({"campo": "filtros.conceito_ir", "mensagem": _SO_RB4})
    rejeitar(camada, invalidos, incompativeis)
    return mapas.mapa_usuario(release, registrada, pedido.perfil, pedido.filtros)
