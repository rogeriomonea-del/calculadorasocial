from fastapi import APIRouter, Request

from app.dependencias import ReleaseCarregado, registrar_etag
from app.erros import ErroAPI
from app.schemas.erro import RESPOSTAS_CORPO, RESPOSTAS_SEM_ENTRADA, Erro, Respostas
from app.schemas.grandes_fortunas import GrandesFortunas, PedidoComparacao, RespostaComparacao
from app.services.grandes_fortunas import comparar

router = APIRouter(prefix="/grandes-fortunas", tags=["grandes-fortunas"])

_404: Respostas = {404: {"model": Erro, "description": "release sem a lista de grandes fortunas"}}
_RESPOSTAS: Respostas = {**_404, **RESPOSTAS_SEM_ENTRADA}
_RESPOSTAS_POST: Respostas = {**_404, **RESPOSTAS_CORPO}


def _lista(release: ReleaseCarregado) -> GrandesFortunas:
    resultado = release.grandes_fortunas()
    if resultado is None:
        raise ErroAPI("sem_dados", "este release não tem a lista de grandes fortunas", 404)
    return resultado


@router.get("", response_model=GrandesFortunas, responses=_RESPOSTAS)
def grandes_fortunas(release: ReleaseCarregado, request: Request) -> GrandesFortunas:
    """Lista "World's Billionaires 2026" da Forbes: totais do mundo e do Brasil, os 10 maiores do mundo e
    todos os brasileiros da lista. Patrimônio estimado pela revista, em US$, na data de corte."""
    registrar_etag(request)
    return _lista(release)


@router.post("/comparacao", response_model=RespostaComparacao, responses=_RESPOSTAS_POST)
def comparacao(pedido: PedidoComparacao, release: ReleaseCarregado) -> RespostaComparacao:
    """Comparações diretas do perfil com a lista da Forbes (sem percentil nem posição na lista); item sem o
    dado necessário volta disponivel=false com motivo. Sem cache: o corpo tem dados pessoais."""
    return comparar(pedido.perfil, _lista(release), release, release.versao)
