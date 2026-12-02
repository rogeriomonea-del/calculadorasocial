from fastapi import APIRouter, Response

from app.dependencias import ReleaseCarregado
from app.engine.registro import calcular_todas
from app.erros import entrada_invalida
from app.schemas.erro import RESPOSTAS_ERRO
from app.schemas.posicao import PedidoPosicao, RespostaPosicao
from app.services.release import Release

router = APIRouter(tags=["posicao"])


def _validar_contra_o_release(pedido: PedidoPosicao, release: Release) -> None:
    """Regras que dependem dos dados: UF existente e ano até o ano corrente do release."""
    erros = []
    if pedido.perfil.uf is not None and release.uf(pedido.perfil.uf) is None:
        erros.append({"campo": "perfil.uf", "mensagem": "UF inexistente"})
    ano_corrente = release.ipca_mais_recente()[0]
    if pedido.filtros.ano is not None and pedido.filtros.ano > ano_corrente:
        erros.append({"campo": "filtros.ano", "mensagem": f"deve ser menor ou igual a {ano_corrente}"})
    if erros:
        raise entrada_invalida(erros)


@router.post("/posicao", response_model=RespostaPosicao, responses=RESPOSTAS_ERRO)
def posicao(pedido: PedidoPosicao, release: ReleaseCarregado, response: Response) -> RespostaPosicao:
    """Posição do perfil em todas as camadas registradas; camada sem dados volta disponivel=false."""
    _validar_contra_o_release(pedido, release)
    response.headers["Cache-Control"] = "no-store"
    return RespostaPosicao.do_motor(release.versao, calcular_todas(pedido.perfil, pedido.filtros, release))
