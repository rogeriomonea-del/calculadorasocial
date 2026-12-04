"""Regras de entrada que dependem do release carregado (por isso fora dos schemas)."""

import re

from app.engine.registro import camadas
from app.engine.tipos import Camada, Perfil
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


def erro_de_data(data: tuple[int, int] | None, release: Release, campo: str) -> dict[str, str] | None:
    """O ano de data_referencia ([ano, mês]) até o ano corrente do release; o piso (1980) está no schema."""
    return None if data is None else erro_de_ano(data[0], release, f"{campo}.0")


def erro_de_uf(uf: str | None, release: Release, campo: str) -> dict[str, str] | None:
    if uf is not None and release.uf(uf) is None:
        return {"campo": campo, "mensagem": "UF inexistente"}
    return None


def exigir_camada(camada: str) -> Camada:
    """A camada registrada; 404 no formato único quando não está."""
    registrada = next((c for c in camadas() if c.id == camada), None)
    if registrada is None:
        raise ErroAPI("camada_inexistente", "camada inexistente", 404, camada=camada)
    return registrada


def erros_de_entradas(camada: Camada, perfil: Perfil) -> list[dict[str, str]]:
    """Um erro por entrada que a camada exige e o perfil não trouxe (rotas de uma camada só)."""
    return [
        {"campo": f"perfil.{e}", "mensagem": "obrigatório nesta camada"}
        for e in camada.entradas
        if getattr(perfil, e) is None
    ]


_PERCENTIL = re.compile(r"p(\d{1,3}(?:\.\d{1,2})?)")


def percentil_da_metrica(metrica: str) -> float | None:
    """N de "pN" (0 ≤ N ≤ 100, até duas casas); None se a métrica não tem esse formato."""
    m = _PERCENTIL.fullmatch(metrica)
    if m is None or float(m[1]) > 100.0:
        return None
    return float(m[1])
