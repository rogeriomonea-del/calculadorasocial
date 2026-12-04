from dataclasses import asdict, replace
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request

from app.dependencias import ReleaseCarregado, registrar_etag, sem_repetidos
from app.erros import rejeitar
from app.schemas.distribuicoes import Distribuicoes, ParametrosDistribuicao
from app.schemas.erro import RESPOSTAS_CORPO, RESPOSTAS_ERRO, Erro, Respostas
from app.services import curvas
from app.validacao import erro_de_ano, erro_de_uf, exigir_camada

router = APIRouter(tags=["distribuicoes"])
_OPCIONAIS = ("uf", "sexo", "faixa_etaria", "conceito", "pais", "moeda")


_RESPOSTAS: Respostas = {404: {"model": Erro, "description": "camada inexistente ou combinação sem dados"}}


@router.get(
    "/distribuicoes/{camada}",
    response_model=Distribuicoes,
    responses={**_RESPOSTAS, **RESPOSTAS_ERRO},
    dependencies=[Depends(sem_repetidos(ParametrosDistribuicao))],
)
def distribuicoes(
    camada: str,
    params: Annotated[ParametrosDistribuicao, Query()],
    release: ReleaseCarregado,
    request: Request,
) -> Distribuicoes:
    """Séries (percentil, valor) que a camada usa; nunca as linhas-máximo da RFB."""
    consulta = _consulta(camada, params, release, "query")
    registrar_etag(request, **asdict(consulta))
    return curvas.distribuicoes(release, camada, consulta)


@router.post(
    "/distribuicoes/{camada}", response_model=Distribuicoes, responses={**_RESPOSTAS, **RESPOSTAS_CORPO}
)
def distribuicoes_do_perfil(
    camada: str, params: ParametrosDistribuicao, release: ReleaseCarregado
) -> Distribuicoes:
    """O mesmo que o GET, com os parâmetros no corpo: para o recorte que vem do perfil (UF, sexo, faixa
    etária), que não deve ir na query (logs de acesso e proxies a gravam). Sem cache HTTP."""
    return curvas.distribuicoes(release, camada, _consulta(camada, params, release, "corpo"))


def _consulta(
    camada: str, params: ParametrosDistribuicao, release: ReleaseCarregado, origem: str
) -> curvas.Consulta:
    exigir_camada(camada)
    aceitos = curvas.PARAMETROS[camada]
    incompativeis = [
        {"campo": f"{origem}.{p}", "mensagem": "não se aplica a esta camada"}
        for p in _OPCIONAIS
        if getattr(params, p) is not None and p not in aceitos
    ]
    if params.conversao is not None and params.moeda is None and "moeda" in aceitos:
        incompativeis.append({"campo": f"{origem}.conversao", "mensagem": "só com moeda"})
    elif params.conversao is not None and "moeda" not in aceitos:
        incompativeis.append({"campo": f"{origem}.conversao", "mensagem": "não se aplica a esta camada"})
    incompativeis += [
        {"campo": f"{origem}.{p}", "mensagem": "obrigatório nesta camada"}
        for p in curvas.OBRIGATORIOS.get(camada, ())
        if getattr(params, p) is None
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
    consulta = curvas.Consulta(**params.model_dump())
    if camada == "br_irpf" and consulta.conceito is None:
        consulta = replace(consulta, conceito="RB4")  # o padrão explícito: o mesmo pedido, o mesmo ETag
    return consulta
