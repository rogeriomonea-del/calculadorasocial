"""Dependências das rotas: o release carregado no startup (app.state), a recusa de parâmetros de query
repetidos e o registro dos parâmetros canônicos que entram no ETag."""

import json
from collections import Counter
from collections.abc import Callable
from typing import Annotated, Any

from fastapi import Depends, Request
from pydantic import BaseModel

from app.erros import ErroAPI, entrada_invalida
from app.services.release import Release

ESTADO_ETAG = "parametros_etag"


def obter_release(request: Request) -> Release:
    release: Release | None = getattr(request.app.state, "release", None)
    if release is None:
        raise ErroAPI(
            "release_indisponivel", "os dados ainda não estão disponíveis; tente de novo mais tarde", 503
        )
    return release


ReleaseCarregado = Annotated[Release, Depends(obter_release)]


def sem_repetidos(modelo: type[BaseModel]) -> Callable[[Request], None]:
    """Dependência que recusa (422) parâmetro de query do modelo repetido, ex. ?ano=2015&ano=2024.

    Sem ela, o FastAPI fica com um dos valores em silêncio. Nomes fora do modelo não são citados: o
    extra="forbid" do modelo já os recusa, sem repetir o nome enviado.
    """
    nomes = frozenset(modelo.model_fields)

    def verificar(request: Request) -> None:
        contagem = Counter(k for k, _ in request.query_params.multi_items() if k in nomes)
        repetidos = sorted(k for k, n in contagem.items() if n > 1)
        if repetidos:
            raise entrada_invalida(
                [{"campo": f"query.{k}", "mensagem": "parâmetro repetido"} for k in repetidos]
            )

    return verificar


def registrar_etag(request: Request, **parametros: Any) -> None:
    """Guarda os parâmetros já validados e normalizados (padrões aplicados, uf em maiúsculas, métrica
    canônica) de que a resposta depende; middleware.CacheHTTP deriva o ETag deles, não da query crua."""
    setattr(request.state, ESTADO_ETAG, [(k, json.dumps(v)) for k, v in parametros.items()])
