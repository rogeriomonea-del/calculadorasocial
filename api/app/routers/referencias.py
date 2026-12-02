from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request

from app.dependencias import ReleaseCarregado, registrar_etag, sem_repetidos
from app.erros import rejeitar
from app.schemas.erro import RESPOSTAS_ERRO, Erro
from app.schemas.referencias import ParametrosReferencias, Referencias
from app.services import referencias as servico
from app.validacao import erro_de_ano, erro_de_uf, exigir_camada

router = APIRouter(tags=["referencias"])
_OPCIONAIS = ("uf", "sexo")


@router.get(
    "/referencias/{camada}",
    response_model=Referencias,
    responses={
        404: {"model": Erro, "description": "camada inexistente ou sem referências no ano"},
        **RESPOSTAS_ERRO,
    },
    dependencies=[Depends(sem_repetidos(ParametrosReferencias))],
)
def referencias(
    camada: str,
    params: Annotated[ParametrosReferencias, Query()],
    release: ReleaseCarregado,
    request: Request,
) -> Referencias:
    """Médias e medianas publicadas em todas as faixas etárias (Grandes Números do IRPF, SCF), nunca
    percentis. Camadas sem referência por idade respondem disponivel=false com o motivo."""
    exigir_camada(camada)
    aceitos = servico.PARAMETROS.get(camada, frozenset())
    incompativeis = [
        {"campo": f"query.{p}", "mensagem": "não se aplica a esta camada"}
        for p in _OPCIONAIS
        if getattr(params, p) is not None and p not in aceitos
    ]
    invalidos = [
        e
        for e in (erro_de_ano(params.ano, release, "query.ano"), erro_de_uf(params.uf, release, "query.uf"))
        if e is not None
    ]
    rejeitar(camada, invalidos, incompativeis)
    registrar_etag(request, ano=params.ano, uf=params.uf, sexo=params.sexo)
    return servico.referencias(release, camada, params.ano, params.uf, params.sexo)
