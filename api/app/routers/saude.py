from fastapi import APIRouter, Request

from app.dependencias import ReleaseCarregado
from app.engine.registro import camadas
from app.schemas.erro import Erro
from app.schemas.saude import Saude

router = APIRouter(tags=["saude"])


@router.get(
    "/saude", response_model=Saude, responses={503: {"model": Erro, "description": "release não carregado"}}
)
def saude(release: ReleaseCarregado, request: Request) -> Saude:
    return Saude(
        status="ok",
        release=release.versao,
        camadas=[c.id for c in camadas()],
        carregado_em=request.app.state.carregado_em,
    )
