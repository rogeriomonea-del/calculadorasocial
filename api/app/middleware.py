"""Middlewares: cache HTTP (ETag), rate limit por IP, log de acesso e captura de exceções.

Cache HTTP: ETag forte e Cache-Control público nos GET de dados; no-store em POST e em /saude.

O ETag deriva da versão do release, da versão da API, da rota e dos parâmetros já validados e normalizados
pela rota (dependencias.registrar_etag), em ordem canônica: as respostas são função só disso, então o
mesmo ETag sempre corresponde ao mesmo corpo, e pedidos equivalentes (uf=sp e uf=SP) dividem o ETag.
"""

import hashlib
import json
import logging
import math
import time
import uuid
from collections import deque
from collections.abc import Callable

from fastapi.routing import APIRoute
from starlette.datastructures import MutableHeaders
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.dependencias import ESTADO_ETAG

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
        parametros = _parametros_do_etag(request)
        if parametros is None:
            return resposta
        tag = etag(release.versao, self.versao_api, caminho, parametros)
        cabecalhos = {"ETag": tag, "Cache-Control": PUBLICO}
        if _casa(request.headers.get("if-none-match", ""), tag):
            return Response(status_code=304, headers=cabecalhos)
        resposta.headers.update(cabecalhos)
        return resposta


def _parametros_do_etag(request: Request) -> list[tuple[str, str]] | None:
    """Os parâmetros que a rota registrou; [] numa rota sem parâmetros de query; None (sem ETag) numa rota
    com parâmetros que não os registrou, para nunca dar o mesmo ETag a respostas diferentes."""
    registrados: list[tuple[str, str]] | None = request.scope.get("state", {}).get(ESTADO_ETAG)
    if registrados is not None:
        return registrados
    rota = request.scope.get("route")
    if isinstance(rota, APIRoute) and not rota.dependant.query_params:
        return []
    return None


class JanelaDeslizante:
    """Limite de pedidos por chave numa janela deslizante (registro dos instantes, em memória).

    Pedido recusado não ocupa a janela. Chaves sem pedido na janela são esquecidas a cada varredura.
    """

    def __init__(
        self, limite: int, janela: float = 60.0, relogio: Callable[[], float] = time.monotonic
    ) -> None:
        self.limite = limite
        self.janela = janela
        self.relogio = relogio
        self._pedidos: dict[str, deque[float]] = {}
        self._ultima_varredura = relogio()

    def registrar(self, chave: str) -> float | None:
        """Registra um pedido; devolve None se cabe, ou os segundos até caber."""
        agora = self.relogio()
        if agora - self._ultima_varredura >= self.janela:
            self._varrer(agora)
        pedidos = self._pedidos.setdefault(chave, deque())
        while pedidos and pedidos[0] <= agora - self.janela:
            pedidos.popleft()
        if len(pedidos) >= self.limite:
            return pedidos[0] + self.janela - agora
        pedidos.append(agora)
        return None

    def chaves(self) -> int:
        return len(self._pedidos)

    def _varrer(self, agora: float) -> None:
        limite = agora - self.janela
        self._pedidos = {k: p for k, p in self._pedidos.items() if p and p[-1] > limite}
        self._ultima_varredura = agora


def _ip(scope: Scope, trust_proxy: bool) -> str:
    """IP do cliente; com trust_proxy, o último salto do X-Forwarded-For (o que o nosso proxy acrescentou).

    O cliente pode mandar as próprias linhas de X-Forwarded-For; o proxy acrescenta a dele no fim (numa
    linha nova ou na mesma). Por isso as linhas são juntadas, em ordem, antes de tomar o último salto.
    """
    if trust_proxy:
        linhas = [valor.decode("latin-1") for nome, valor in scope["headers"] if nome == b"x-forwarded-for"]
        ultimo = ",".join(linhas).rsplit(",", 1)[-1].strip()
        if ultimo:
            return ultimo
    cliente = scope.get("client")
    return str(cliente[0]) if cliente else "desconhecido"


class LimiteDeRequisicoes:
    """Rate limit por IP (ASGI puro): excedeu → 429 no formato único, com Retry-After em segundos."""

    def __init__(
        self, app: ASGIApp, *, por_minuto: int, trust_proxy: bool, isentos: tuple[str, ...] = ()
    ) -> None:
        self.app = app
        self.janela = JanelaDeslizante(por_minuto) if por_minuto > 0 else None
        self.trust_proxy = trust_proxy
        self.isentos = isentos

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if self.janela is None or scope["type"] != "http" or scope["path"] in self.isentos:
            await self.app(scope, receive, send)
            return
        espera = self.janela.registrar(_ip(scope, self.trust_proxy))
        if espera is None:
            await self.app(scope, receive, send)
            return
        resposta = JSONResponse(
            {
                "codigo": "limite_de_requisicoes",
                "mensagem": "muitas requisições; tente de novo em instantes",
                "detalhe": None,
                "camada": None,
            },
            status_code=429,
            headers={"Retry-After": str(max(1, math.ceil(espera))), "Cache-Control": SEM_CACHE},
        )
        await resposta(scope, receive, send)


def rota_modelo(scope: Scope, prefixo: str) -> str | None:
    """O modelo da rota que casou (/api/v1/mapa/{camada}); None fora das rotas da API.

    O FastAPI põe em scope["route"] a rota do APIRouter, com o caminho relativo a ele; todos os routers
    entram com o mesmo prefixo, que é recomposto aqui.
    """
    rota = scope.get("route")
    return f"{prefixo}{rota.path}" if isinstance(rota, APIRoute) else None


class CapturaDeErros:
    """Exceção não tratada → 500 no formato único, sem relançar (ASGI puro, logo acima das rotas).

    Fica dentro do log de acesso e do CORS, então o 500 sai com X-Request-ID e com os cabeçalhos de CORS.
    O handler de Exception do Starlette mora no ServerErrorMiddleware, por fora de tudo, e relança a
    exceção depois de responder: o servidor (uvicorn) registraria o traceback com a mensagem, que pode
    conter valores do perfil. Aqui o log leva só o tipo da exceção e a rota-modelo.
    """

    def __init__(self, app: ASGIApp, *, logger: logging.Logger, prefixo: str) -> None:
        self.app = app
        self.logger = logger
        self.prefixo = prefixo

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        iniciada = False

        async def enviar(mensagem: Message) -> None:
            nonlocal iniciada
            if mensagem["type"] == "http.response.start":
                iniciada = True
            await send(mensagem)

        try:
            await self.app(scope, receive, enviar)
        except Exception as e:
            rota = rota_modelo(scope, self.prefixo)
            self.logger.error("erro interno em %s %s: %s", scope["method"], rota, type(e).__name__)
            if iniciada:  # a resposta já começou: não há como trocar o status; a conexão fecha incompleta
                return
            resposta = JSONResponse(
                {
                    "codigo": "erro_interno",
                    "mensagem": "erro interno no servidor",
                    "detalhe": None,
                    "camada": None,
                },
                status_code=500,
                headers={"Cache-Control": SEM_CACHE},
            )
            await resposta(scope, receive, send)


LIMITE_CORPO = 16 * 1024  # bytes; o maior pedido legítimo (perfil completo e filtros) tem menos de 1 KiB


def _erro_corpo_grande() -> JSONResponse:
    return JSONResponse(
        {
            "codigo": "corpo_grande",
            "mensagem": "corpo da requisição acima de 16 KiB",
            "detalhe": None,
            "camada": None,
        },
        status_code=413,
        headers={"Cache-Control": SEM_CACHE},
    )


class LimiteDeCorpo:
    """Corpo acima do limite → 413 no formato único, antes de a rota ler qualquer coisa (ASGI puro).

    Recusa pelo Content-Length declarado e, como ele pode faltar (chunked) ou mentir, também pelo que é
    lido: o corpo é lido aqui por inteiro (no máximo o limite) e entregue à app de uma vez.
    """

    def __init__(self, app: ASGIApp, *, limite: int = LIMITE_CORPO) -> None:
        self.app = app
        self.limite = limite

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        for nome, valor in scope["headers"]:
            if nome == b"content-length" and valor.isdigit() and int(valor) > self.limite:
                await _erro_corpo_grande()(scope, receive, send)
                return
        partes: list[bytes] = []
        lidos = 0
        pendente: Message | None
        while True:
            mensagem = await receive()
            if mensagem["type"] != "http.request":  # o cliente desconectou: a app vê o mesmo
                pendente = mensagem
                break
            pedaco: bytes = mensagem.get("body", b"")
            lidos += len(pedaco)
            if lidos > self.limite:
                await _erro_corpo_grande()(scope, receive, send)
                return
            partes.append(pedaco)
            if not mensagem.get("more_body", False):
                pendente = {"type": "http.request", "body": b"".join(partes), "more_body": False}
                break

        async def reler() -> Message:
            nonlocal pendente
            if pendente is not None:
                mensagem, pendente = pendente, None
                return mensagem
            return await receive()

        await self.app(scope, reler, send)


class LogDeAcesso:
    """Uma linha JSON por requisição: método, rota-modelo, status, duração e id (também em X-Request-ID).

    Nunca registra a query string, o corpo nem o caminho concreto: só o modelo da rota (/mapa/{camada}).
    """

    def __init__(self, app: ASGIApp, *, logger: logging.Logger, prefixo: str) -> None:
        self.app = app
        self.logger = logger
        self.prefixo = prefixo

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        inicio = time.perf_counter()
        id_requisicao = uuid.uuid4().hex
        status = 500

        async def enviar(mensagem: Message) -> None:
            nonlocal status
            if mensagem["type"] == "http.response.start":
                status = mensagem["status"]
                MutableHeaders(scope=mensagem)["X-Request-ID"] = id_requisicao
            await send(mensagem)

        try:
            await self.app(scope, receive, enviar)
        finally:
            registro = {
                "metodo": scope["method"],
                "rota": rota_modelo(scope, self.prefixo),
                "status": status,
                "duracao_ms": round((time.perf_counter() - inicio) * 1000, 3),
                "id_requisicao": id_requisicao,
            }
            self.logger.info(json.dumps(registro, ensure_ascii=False))
