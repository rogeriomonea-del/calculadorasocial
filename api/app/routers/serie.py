from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Request

from app.dependencias import ReleaseCarregado, registrar_etag, sem_repetidos
from app.erros import rejeitar
from app.schemas.erro import RESPOSTAS_CORPO, RESPOSTAS_ERRO, Erro
from app.schemas.serie import Limiares, ParametrosSerie, PedidoSerie, SerieUsuario
from app.services import series
from app.validacao import erro_de_data, erro_de_uf, erros_de_entradas, exigir_camada, percentil_da_metrica

router = APIRouter(tags=["serie"])

_404: dict[int | str, dict[str, Any]] = {
    404: {"model": Erro, "description": "camada inexistente ou sem série histórica"}
}


@router.get(
    "/serie/{camada}",
    response_model=Limiares,
    responses={**_404, **RESPOSTAS_ERRO},
    dependencies=[Depends(sem_repetidos(ParametrosSerie))],
)
def serie(
    camada: str, params: Annotated[ParametrosSerie, Query()], release: ReleaseCarregado, request: Request
) -> Limiares:
    """O limiar de um percentil ano a ano, como publicado e a preços do último ano (IPCA)."""
    exigir_camada(camada)
    series.exigir_serie(camada)
    p = percentil_da_metrica(params.metrica or "p50")
    invalidos, incompativeis = [], []
    if p is None:
        invalidos.append(
            {"campo": "query.metrica", "mensagem": "use pN, com N entre 0 e 100 (ex. p50, p99.9)"}
        )
    if params.uf is not None and camada != "br_populacao_pc":
        incompativeis.append({"campo": "query.uf", "mensagem": "não se aplica a esta camada"})
    elif (e := erro_de_uf(params.uf, release, "query.uf")) is not None:
        invalidos.append(e)
    rejeitar(camada, invalidos, incompativeis)
    assert p is not None  # rejeitar levantou se não
    registrar_etag(request, metrica=f"p{p:g}", uf=params.uf)
    return series.limiares(release, camada, p, params.uf)


@router.post("/serie/{camada}", response_model=SerieUsuario, responses={**_404, **RESPOSTAS_CORPO})
def serie_usuario(camada: str, pedido: PedidoSerie, release: ReleaseCarregado) -> SerieUsuario:
    """Posição do perfil em cada ano da camada, com o valor deflacionado usado em cada um."""
    registrada = exigir_camada(camada)
    series.exigir_serie(camada)
    invalidos = [
        e
        for e in (
            erro_de_uf(pedido.perfil.uf, release, "perfil.uf"),
            erro_de_data(pedido.filtros.data_referencia, release, "filtros.data_referencia"),
        )
        if e is not None
    ]
    rejeitar(camada, invalidos, erros_de_entradas(registrada, pedido.perfil))
    return series.serie_usuario(release, registrada, pedido.perfil, pedido.filtros)
