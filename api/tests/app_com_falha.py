"""App de teste para o uvicorn real: POST /posicao levanta uma exceção cuja mensagem tem um valor do perfil.

Uso: uv run uvicorn tests.app_com_falha:app --no-access-log (tests/test_privacidade_servidor.py). Nunca
importe este módulo nos testes em processo: a troca de calcular_todas vale para o processo inteiro.
"""

from app.config import Config
from app.main import create_app
from app.routers import posicao
from app.services.release import Release

VALOR = "55555.5"  # tests/test_privacidade_servidor.py procura este valor na saída do servidor


def _explode(*_: object) -> None:
    raise RuntimeError(f"renda {VALOR} vazou")


posicao.calcular_todas = _explode  # type: ignore[assignment]
app = create_app(Release(Release.DIRETORIO_PADRAO), Config(rate_limit=0))
