from typing import Annotated, Any

from fastapi import APIRouter, Query

from app.dependencias import ReleaseCarregado
from app.erros import entrada_invalida
from app.schemas.erro import RESPOSTAS_ERRO, Erro
from app.schemas.serie import Limiares, ParametrosSerie, PedidoSerie, SerieUsuario
from app.services import series
from app.validacao import erro_de_uf, erros_de_entradas, exigir_camada, percentil_da_metrica

router = APIRouter(tags=["serie"])

_404: dict[int | str, dict[str, Any]] = {
    404: {"model": Erro, "description": "camada inexistente ou sem série histórica"}
}


@router.get("/serie/{camada}", response_model=Limiares, responses={**_404, **RESPOSTAS_ERRO})
def serie(camada: str, params: Annotated[ParametrosSerie, Query()], release: ReleaseCarregado) -> Limiares:
    """O limiar de um percentil ano a ano, como publicado e a preços do último ano (IPCA)."""
    exigir_camada(camada)
    series.exigir_serie(camada)
    p = percentil_da_metrica(params.metrica or "p50")
    erros = []
    if p is None:
        erros.append({"campo": "query.metrica", "mensagem": "use pN, com N entre 0 e 100 (ex. p50, p99.9)"})
    if params.uf is not None and camada != "br_populacao_pc":
        erros.append({"campo": "query.uf", "mensagem": "não se aplica a esta camada"})
    elif (e := erro_de_uf(params.uf, release, "query.uf")) is not None:
        erros.append(e)
    if erros or p is None:
        raise entrada_invalida(erros)
    return series.limiares(release, camada, p, params.uf)


@router.post("/serie/{camada}", response_model=SerieUsuario, responses={**_404, **RESPOSTAS_ERRO})
def serie_usuario(camada: str, pedido: PedidoSerie, release: ReleaseCarregado) -> SerieUsuario:
    """Posição do perfil em cada ano da camada, com o valor deflacionado usado em cada um."""
    registrada = exigir_camada(camada)
    series.exigir_serie(camada)
    erros = erros_de_entradas(registrada, pedido.perfil)
    if (e := erro_de_uf(pedido.perfil.uf, release, "perfil.uf")) is not None:
        erros.append(e)
    if pedido.filtros.ano is not None:
        erros.append({"campo": "filtros.ano", "mensagem": "não se aplica: a série percorre todos os anos"})
    if erros:
        raise entrada_invalida(erros)
    return series.serie_usuario(release, registrada, pedido.perfil, pedido.filtros)
