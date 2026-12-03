from fastapi import APIRouter, Request

from app.dependencias import ReleaseCarregado, registrar_etag
from app.erros import ErroAPI
from app.schemas.erro import RESPOSTAS_SEM_ENTRADA, Erro, Respostas
from app.schemas.faixas_irpf import FaixasTopo

router = APIRouter(prefix="/irpf", tags=["irpf"])

_RESPOSTAS: Respostas = {
    404: {"model": Erro, "description": "release sem as faixas de rendimento do IRPF"},
    **RESPOSTAS_SEM_ENTRADA,
}


@router.get("/faixas-topo", response_model=FaixasTopo, responses=_RESPOSTAS)
def faixas_topo(release: ReleaseCarregado, request: Request) -> FaixasTopo:
    """As 8 faixas mais altas de rendimento total do IRPF no Brasil (Grandes Números da Receita Federal),
    com declarantes, participação e as lacunas que a fonte deixa: faixa aberta, células suprimidas."""
    registrar_etag(request)
    resultado = release.faixas_irpf()
    if resultado is None:
        raise ErroAPI("sem_dados", "este release não tem as faixas de rendimento do IRPF", 404)
    return resultado
