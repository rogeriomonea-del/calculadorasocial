from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.services.release import Release


@pytest.fixture(scope="session")
def release() -> Release:
    """Release real apontado por data/release/ACTIVE (diretório padrão, sem depender do ambiente)."""
    return Release(Release.DIRETORIO_PADRAO)


@pytest.fixture(scope="session")
def cliente(release: Release) -> Iterator[TestClient]:
    """API em processo sobre o release real; exceções viram 500 em vez de subir para o teste.

    Rate limit desligado: a sessão inteira faz centenas de requisições do mesmo IP.
    """
    from app.config import Config
    from app.main import create_app

    with TestClient(create_app(release, Config(rate_limit=0)), raise_server_exceptions=False) as c:
        yield c
