# syntax=docker/dockerfile:1
# Imagem da API. Contexto de build: a RAIZ do repositório (a imagem leva api/ e data/release/):
#   docker build -f api/Dockerfile .

FROM python:3.12-slim AS deps
COPY --from=ghcr.io/astral-sh/uv:0.11 /uv /bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /srv/api
COPY api/pyproject.toml api/uv.lock ./
# só as dependências de produção, nas versões do lockfile; o projeto roda do diretório, sem instalar
RUN uv sync --locked --no-dev --no-install-project

FROM python:3.12-slim
RUN useradd --system --uid 10001 --no-create-home --shell /usr/sbin/nologin calc
WORKDIR /srv/api
COPY --from=deps /srv/api/.venv ./.venv
COPY api/app ./app
# release de dados embutido na imagem, de root e sem escrita: dado novo = imagem nova
COPY data/release /srv/data/release
RUN chmod -R a-w /srv/api/app /srv/data/release
ENV PATH="/srv/api/.venv/bin:$PATH" \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    CALC_RELEASE_DIR=/srv/data/release \
    WEB_CONCURRENCY=2
USER calc
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/saude', timeout=4)"]
# --no-access-log é obrigatório: o log de acesso do uvicorn grava a query string. O da API não grava.
# Número de workers: WEB_CONCURRENCY (lida pelo uvicorn).
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
