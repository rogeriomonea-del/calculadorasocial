from typing import Annotated

from fastapi import APIRouter, Query

from app.dependencias import ReleaseCarregado
from app.erros import rejeitar
from app.schemas.distribuicoes import Distribuicoes, ParametrosDistribuicao
from app.schemas.erro import RESPOSTAS_ERRO, Erro
from app.services import curvas
from app.validacao import erro_de_ano, erro_de_uf, exigir_camada

router = APIRouter(tags=["distribuicoes"])
_OPCIONAIS = ("uf", "sexo", "faixa_etaria", "conceito", "pais")


@router.get(
    "/distribuicoes/{camada}",
    response_model=Distribuicoes,
    responses={
        404: {"model": Erro, "description": "camada inexistente ou combinação sem dados"},
        **RESPOSTAS_ERRO,
    },
)
def distribuicoes(
    camada: str, params: Annotated[ParametrosDistribuicao, Query()], release: ReleaseCarregado
) -> Distribuicoes:
    """Séries (percentil, valor) que a camada usa; nunca as linhas-máximo da RFB."""
    exigir_camada(camada)
    aceitos = curvas.PARAMETROS[camada]
    incompativeis = [
        {"campo": f"query.{p}", "mensagem": "não se aplica a esta camada"}
        for p in _OPCIONAIS
        if getattr(params, p) is not None and p not in aceitos
    ]
    incompativeis += [
        {"campo": f"query.{p}", "mensagem": "obrigatório nesta camada"}
        for p in curvas.OBRIGATORIOS.get(camada, ())
        if getattr(params, p) is None
    ]
    invalidos = [
        e
        for e in (erro_de_ano(params.ano, release, "query.ano"), erro_de_uf(params.uf, release, "query.uf"))
        if e is not None
    ]
    rejeitar(camada, invalidos, incompativeis)
    return curvas.distribuicoes(release, camada, curvas.Consulta(**params.model_dump()))
