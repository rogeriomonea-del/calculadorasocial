from fastapi import APIRouter

from app.dependencias import ReleaseCarregado
from app.engine.registro import calcular_todas
from app.erros import entrada_invalida
from app.schemas.erro import RESPOSTAS_CORPO
from app.schemas.posicao import PedidoPosicao, RespostaPosicao
from app.services.release import Release
from app.validacao import erro_de_ano, erro_de_data, erro_de_uf

router = APIRouter(tags=["posicao"])


def _validar_contra_o_release(pedido: PedidoPosicao, release: Release) -> None:
    """Regras que dependem dos dados: UF existente e ano até o ano corrente do release."""
    erros = [
        e
        for e in (
            erro_de_uf(pedido.perfil.uf, release, "perfil.uf"),
            erro_de_ano(pedido.filtros.ano, release, "filtros.ano"),
            erro_de_data(pedido.filtros.data_referencia, release, "filtros.data_referencia"),
        )
        if e is not None
    ]
    if erros:
        raise entrada_invalida(erros)


@router.post("/posicao", response_model=RespostaPosicao, responses=RESPOSTAS_CORPO)
def posicao(pedido: PedidoPosicao, release: ReleaseCarregado) -> RespostaPosicao:
    """Posição do perfil em todas as camadas registradas; camada sem dados volta disponivel=false."""
    _validar_contra_o_release(pedido, release)
    return RespostaPosicao.do_motor(release.versao, calcular_todas(pedido.perfil, pedido.filtros, release))
