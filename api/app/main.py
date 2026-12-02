"""Aplicação FastAPI: create_app(release) para testes; `app` para o uvicorn (carrega o release no startup)."""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime

from fastapi import FastAPI

from app.config import Config
from app.erros import instalar_handlers
from app.middleware import CacheHTTP
from app.routers import concentracao, distribuicoes, mapa, metadados, posicao, saude, serie
from app.services.release import ErroRelease, Release

_log = logging.getLogger("app.api")
PREFIXO = "/api/v1"


def create_app(release: Release | None = None) -> FastAPI:
    """Com release, usa-o; sem, carrega o de CALC_RELEASE_DIR (ou o padrão) no startup."""
    config = Config.do_ambiente()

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
    app.add_middleware(CacheHTTP, prefixo=PREFIXO, versao_api=app.version, sem_cache=(f"{PREFIXO}/saude",))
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
