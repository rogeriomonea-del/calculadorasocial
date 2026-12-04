"""Aplicação FastAPI: create_app(release) para testes; `app` para o uvicorn (carrega o release no startup)."""

import logging
import sys
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.routing import APIRoute

from app.config import Config
from app.erros import instalar_handlers, mapa_de_metodos
from app.middleware import CacheHTTP, CapturaDeErros, LimiteDeCorpo, LimiteDeRequisicoes, LogDeAcesso
from app.routers import (
    concentracao,
    distribuicoes,
    grandes_fortunas,
    irpf,
    liquidez,
    mapa,
    metadados,
    posicao,
    referencias,
    saude,
    serie,
)
from app.services.release import ErroRelease, Release
from app.validacao import ano_corrente

_log = logging.getLogger("app.api")
_log_acesso = logging.getLogger("app.acesso")
PREFIXO = "/api/v1"
SAUDE = f"{PREFIXO}/saude"


class _SaidaPadrao(logging.StreamHandler):  # type: ignore[type-arg]
    """Escreve no sys.stdout do momento (não no da criação), para conviver com a captura dos testes."""

    def emit(self, record: logging.LogRecord) -> None:
        self.stream = sys.stdout  # sem setStream: ele dá flush no stream antigo, que pode estar fechado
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

    app = FastAPI(title="Calculadora social", version="5", lifespan=ciclo)
    app.state.release = release
    app.state.carregado_em = datetime.now(UTC) if release is not None else None
    instalar_handlers(app)
    # o último adicionado é o mais externo:
    # log ⟶ CORS ⟶ rate limit ⟶ limite do corpo ⟶ cache ⟶ captura de erros ⟶ rotas
    app.add_middleware(CapturaDeErros, logger=_log, prefixo=PREFIXO)
    app.add_middleware(CacheHTTP, prefixo=PREFIXO, versao_api=app.version, sem_cache=(SAUDE,))
    app.add_middleware(LimiteDeCorpo)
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
    routers = (
        saude.router,
        metadados.router,
        posicao.router,
        distribuicoes.router,
        concentracao.router,
        mapa.router,
        serie.router,
        referencias.router,
        irpf.router,
        grandes_fortunas.router,
        liquidez.router,
    )
    for router in routers:
        app.include_router(router, prefix=PREFIXO)
    app.state.metodos_por_rota = mapa_de_metodos(
        [
            (PREFIXO + r.path, r.methods or set())
            for router in routers
            for r in router.routes
            if isinstance(r, APIRoute)
        ]
    )
    _publicar_teto_do_ano(app)
    return app


def _publicar_teto_do_ano(app: FastAPI) -> None:
    """Põe no OpenAPI o teto de `ano` (ano corrente do release), que só se conhece com o release carregado.

    Sem ele, o schema prometeria aceitar anos que a API recusa com 422. Vale para filtros.ano (Filtros), para
    o ano de filtros.data_referencia (Filtros e FiltrosSerie) e para os parâmetros de query `ano`; sem
    release, o OpenAPI sai sem teto (e a API responde 503).
    """
    gerar = app.openapi

    def openapi() -> dict[str, Any]:
        if app.openapi_schema is not None:
            return app.openapi_schema
        doc = gerar()
        release: Release | None = app.state.release
        if release is not None:
            teto = ano_corrente(release)
            componentes = doc["components"]["schemas"]
            esquemas = [componentes["Filtros"]["properties"]["ano"]]
            esquemas += [
                alternativa["prefixItems"][0]
                for nome in ("Filtros", "FiltrosSerie")
                for alternativa in componentes[nome]["properties"]["data_referencia"]["anyOf"]
                if alternativa.get("type") == "array"
            ]
            esquemas += [
                p["schema"]
                for ops in doc["paths"].values()
                for op in ops.values()
                for p in op.get("parameters", [])
                if p["name"] == "ano" and p["in"] == "query"
            ]
            for esquema in esquemas:
                for alternativa in esquema.get("anyOf", [esquema]):
                    if alternativa.get("type") == "integer":
                        alternativa["maximum"] = teto
        return doc

    app.openapi = openapi  # type: ignore[method-assign]


app = create_app()
