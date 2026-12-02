"""Cache HTTP: ETag forte e Cache-Control público nos GET de dados; no-store em POST e em /saude.

O ETag deriva da versão do release, da versão da API, da rota e dos parâmetros em ordem canônica: as
respostas são função só disso, então o mesmo ETag sempre corresponde ao mesmo corpo.
"""

import hashlib

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import Response
from starlette.types import ASGIApp

PUBLICO = "public, max-age=3600"
SEM_CACHE = "no-store"


def etag(versao_release: str, versao_api: str, caminho: str, parametros: list[tuple[str, str]]) -> str:
    chave = "\n".join([versao_release, versao_api, caminho, *(f"{k}={v}" for k, v in sorted(parametros))])
    return f'"{hashlib.sha256(chave.encode()).hexdigest()[:32]}"'


def _casa(if_none_match: str, tag: str) -> bool:
    """Comparação fraca do If-None-Match (RFC 9110): W/"x" casa com "x"; * casa com qualquer um."""
    candidatos = [c.strip().removeprefix("W/") for c in if_none_match.split(",")]
    return "*" in candidatos or tag in candidatos


class CacheHTTP(BaseHTTPMiddleware):
    def __init__(self, app: ASGIApp, *, prefixo: str, versao_api: str, sem_cache: tuple[str, ...]) -> None:
        super().__init__(app)
        self.prefixo = prefixo
        self.versao_api = versao_api
        self.sem_cache = sem_cache

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        resposta = await call_next(request)
        caminho = request.url.path
        if request.method != "GET" or caminho in self.sem_cache:
            resposta.headers["Cache-Control"] = SEM_CACHE
            return resposta
        release = getattr(request.app.state, "release", None)
        if resposta.status_code != 200 or not caminho.startswith(self.prefixo) or release is None:
            return resposta
        tag = etag(release.versao, self.versao_api, caminho, request.query_params.multi_items())
        cabecalhos = {"ETag": tag, "Cache-Control": PUBLICO}
        if _casa(request.headers.get("if-none-match", ""), tag):
            return Response(status_code=304, headers=cabecalhos)
        resposta.headers.update(cabecalhos)
        return resposta
