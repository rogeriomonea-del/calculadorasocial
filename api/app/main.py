"""Aplicação FastAPI: create_app(release) para testes; `app` para o uvicorn (carrega o release no startup)."""

import logging
import sys
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import Config
from app.erros import instalar_handlers
from app.middleware import CacheHTTP, LimiteDeRequisicoes, LogDeAcesso
from app.routers import concentracao, distribuicoes, mapa, metadados, posicao, saude, serie
from app.services.release import ErroRelease, Release

_log = logging.getLogger("app.api")
_log_acesso = logging.getLogger("app.acesso")
PREFIXO = "/api/v1"
SAUDE = f"{PREFIXO}/saude"


class _SaidaPadrao(logging.StreamHandler):  # type: ignore[type-arg]
    """Escreve no sys.stdout do momento (não no da criação), para conviver com a captura dos testes."""

    def emit(self, record: logging.LogRecord) -> None:
        self.setStream(sys.stdout)
        super().emit(record)


def _configurar_log_de_acesso() -> None:
    # o uvicorn roda com --no-access-log (o dele inclui a query string); este é o único log de acesso
    if not _log_acesso.handlers:
        _log_acesso.addHandler(_SaidaPadrao())
        _log_acesso.setLevel(logging.INFO)


def create_app(release: Release | None = None, config: Config | None = None) -> FastAPI:
    """Com release, usa-o; sem, carrega o de CALC_RELEASE_DIR (ou o padrão) no startup.

    Sem config, lê CALC_* do ambiente.
    """
    config = config or Config.do_ambiente()
    _configurar_log_de_acesso()

    @asynccontextmanager
    async def ciclo(app: FastAPI) -> AsyncIterator[None]:
        if app.state.release is None:
            try:
                app.state.release = Release(config.release_dir)
                app.state.carregado_em = datetime.now(UTC)
            except ErroRelease as e:
                # a API sobe e responde 503 até um novo deploy com o release correto
                _log.error("release não carregado: %s", e)
        yield

    app = FastAPI(title="Calculadora social", version="1", lifespan=ciclo)
    app.state.release = release
    app.state.carregado_em = datetime.now(UTC) if release is not None else None
    instalar_handlers(app)
    # o último adicionado é o mais externo: log ⟶ CORS ⟶ rate limit ⟶ cache ⟶ rotas
    app.add_middleware(CacheHTTP, prefixo=PREFIXO, versao_api=app.version, sem_cache=(SAUDE,))
    app.add_middleware(
        LimiteDeRequisicoes, por_minuto=config.rate_limit, trust_proxy=config.trust_proxy, isentos=(SAUDE,)
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(config.cors_origins),
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", "If-None-Match"],
        expose_headers=["ETag", "Retry-After", "X-Request-ID"],
        max_age=600,
    )
    app.add_middleware(LogDeAcesso, logger=_log_acesso, prefixo=PREFIXO)
    for router in (
        saude.router,
        metadados.router,
        posicao.router,
        distribuicoes.router,
        concentracao.router,
        mapa.router,
        serie.router,
    ):
        app.include_router(router, prefix=PREFIXO)
    return app


app = create_app()
