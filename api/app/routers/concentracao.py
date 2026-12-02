from typing import Annotated

from fastapi import APIRouter, Query

from app.dependencias import ReleaseCarregado
from app.erros import entrada_invalida
from app.schemas.concentracao import Concentracao, ParametrosConcentracao
from app.schemas.erro import RESPOSTAS_ERRO, Erro
from app.services import concentracao as servico
from app.validacao import erro_de_ano, exigir_camada

router = APIRouter(tags=["concentracao"])


@router.get(
    "/concentracao/{camada}",
    response_model=Concentracao,
    responses={
        404: {"model": Erro, "description": "camada inexistente ou sem dados no ano"},
        **RESPOSTAS_ERRO,
    },
)
def concentracao(
    camada: str, params: Annotated[ParametrosConcentracao, Query()], release: ReleaseCarregado
) -> Concentracao:
    """Curva de Lorenz, participações do topo e da base e Gini aproximado; só fontes com somas por faixa."""
    exigir_camada(camada)
    erros = [e for e in (erro_de_ano(params.ano, release, "query.ano"),) if e is not None]
    if params.conceito is not None and camada != "br_irpf":
        erros.append({"campo": "query.conceito", "mensagem": "não se aplica a esta camada"})
    if erros:
        raise entrada_invalida(erros)
    return servico.concentracao(release, camada, params.ano, params.conceito)
