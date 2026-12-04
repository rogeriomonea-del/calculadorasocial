from fastapi import APIRouter, Request

from app.dependencias import ReleaseCarregado, registrar_etag
from app.erros import ErroAPI
from app.schemas.erro import RESPOSTAS_CORPO, RESPOSTAS_SEM_ENTRADA, Erro, Respostas
from app.schemas.liquidez import Liquidez, PedidoComparacaoLiquidez, RespostaComparacaoLiquidez
from app.services.liquidez import comparar

router = APIRouter(prefix="/liquidez", tags=["liquidez"])

_404: Respostas = {404: {"model": Erro, "description": "release sem as tabelas de liquidez"}}
_RESPOSTAS: Respostas = {**_404, **RESPOSTAS_SEM_ENTRADA}
_RESPOSTAS_POST: Respostas = {**_404, **RESPOSTAS_CORPO}


def _tabelas(release: ReleaseCarregado) -> Liquidez:
    resultado = release.liquidez()
    if resultado is None:
        raise ErroAPI("sem_dados", "este release não tem as tabelas de liquidez", 404)
    return resultado


@router.get("", response_model=Liquidez, responses=_RESPOSTAS)
def liquidez(release: ReleaseCarregado, request: Request) -> Liquidez:
    """Régua de patrimônio em investimentos. No Brasil não há distribuição pública de pessoas por saldo
    investido: a régua são marcos e referências (ANBIMA, Receita). Nos EUA há percentil de verdade (SCF)."""
    registrar_etag(request)
    return _tabelas(release)


@router.post("/comparacao", response_model=RespostaComparacaoLiquidez, responses=_RESPOSTAS_POST)
def comparacao(pedido: PedidoComparacaoLiquidez, release: ReleaseCarregado) -> RespostaComparacaoLiquidez:
    """Compara os investimentos do perfil com os marcos e referências; item sem o dado necessário volta
    disponivel=false com motivo. Sem cache: o corpo tem dados pessoais."""
    return comparar(pedido.perfil, _tabelas(release), release.pasta, release, release.versao)
