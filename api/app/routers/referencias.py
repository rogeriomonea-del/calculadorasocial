from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request

from app.dependencias import ReleaseCarregado, registrar_etag, sem_repetidos
from app.erros import rejeitar
from app.schemas.erro import RESPOSTAS_CORPO, RESPOSTAS_ERRO, Erro, Respostas
from app.schemas.referencias import ParametrosReferencias, Referencias
from app.services import referencias as servico
from app.validacao import erro_de_ano, erro_de_uf, exigir_camada

router = APIRouter(tags=["referencias"])
_OPCIONAIS = ("uf", "sexo")


_RESPOSTAS: Respostas = {404: {"model": Erro, "description": "camada inexistente ou sem referências no ano"}}


@router.get(
    "/referencias/{camada}",
    response_model=Referencias,
    responses={**_RESPOSTAS, **RESPOSTAS_ERRO},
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
    _validar(camada, params, release, "query")
    registrar_etag(request, ano=params.ano, uf=params.uf, sexo=params.sexo)
    return servico.referencias(release, camada, params.ano, params.uf, params.sexo)


@router.post(
    "/referencias/{camada}", response_model=Referencias, responses={**_RESPOSTAS, **RESPOSTAS_CORPO}
)
def referencias_do_perfil(
    camada: str, params: ParametrosReferencias, release: ReleaseCarregado
) -> Referencias:
    """O mesmo que o GET, com os parâmetros no corpo: para a UF e o sexo que vêm do perfil, que não devem
    ir na query (logs de acesso e proxies a gravam). Sem cache HTTP."""
    _validar(camada, params, release, "corpo")
    return servico.referencias(release, camada, params.ano, params.uf, params.sexo)


def _validar(camada: str, params: ParametrosReferencias, release: ReleaseCarregado, origem: str) -> None:
    exigir_camada(camada)
    aceitos = servico.PARAMETROS.get(camada, frozenset())
    incompativeis = [
        {"campo": f"{origem}.{p}", "mensagem": "não se aplica a esta camada"}
        for p in _OPCIONAIS
        if getattr(params, p) is not None and p not in aceitos
    ]
    invalidos = [
        e
        for e in (
            erro_de_ano(params.ano, release, f"{origem}.ano"),
            erro_de_uf(params.uf, release, f"{origem}.uf"),
        )
        if e is not None
    ]
    rejeitar(camada, invalidos, incompativeis)
