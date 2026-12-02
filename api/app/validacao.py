"""Regras de entrada que dependem do release carregado (por isso fora dos schemas)."""

from app.engine.registro import camadas
from app.erros import ErroAPI
from app.services.release import Release


def ano_corrente(release: Release) -> int:
    """Ano do último IPCA publicado: o maior ano aceito em filtros."""
    return release.ipca_mais_recente()[0]


def erro_de_ano(ano: int | None, release: Release, campo: str) -> dict[str, str] | None:
    limite = ano_corrente(release)
    if ano is not None and ano > limite:
        return {"campo": campo, "mensagem": f"deve ser menor ou igual a {limite}"}
    return None


def erro_de_uf(uf: str | None, release: Release, campo: str) -> dict[str, str] | None:
    if uf is not None and release.uf(uf) is None:
        return {"campo": campo, "mensagem": "UF inexistente"}
    return None


def exigir_camada(camada: str) -> None:
    """404 no formato único quando a camada não está registrada."""
    if camada not in {c.id for c in camadas()}:
        raise ErroAPI("camada_inexistente", "camada inexistente", 404, camada=camada)
