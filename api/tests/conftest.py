import pytest

from app.services.release import Release


@pytest.fixture(scope="session")
def release() -> Release:
    """Release real apontado por data/release/ACTIVE (diretório padrão, sem depender do ambiente)."""
    return Release(Release.DIRETORIO_PADRAO)
