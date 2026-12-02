"""Dependências das rotas: o release carregado no startup (app.state)."""

from typing import Annotated

from fastapi import Depends, Request

from app.erros import ErroAPI
from app.services.release import Release


def obter_release(request: Request) -> Release:
    release: Release | None = getattr(request.app.state, "release", None)
    if release is None:
        raise ErroAPI(
            "release_indisponivel", "os dados ainda não estão disponíveis; tente de novo mais tarde", 503
        )
    return release


ReleaseCarregado = Annotated[Release, Depends(obter_release)]
