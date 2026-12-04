"""Contrato: schemathesis gera pedidos a partir do OpenAPI e aplica todas as checagens a todas as rotas.

Roda sobre a aplicação em processo, com o release real e o rate limit desligado. Qualquer 5xx, resposta
fora do schema, status não declarado, content-type ou cabeçalho divergente, entrada inválida aceita ou
entrada válida recusada falha o teste (a única exceção, entrada_incompativel, está em
tests/hooks_contrato.py).
"""

import pytest
import schemathesis
from hypothesis import HealthCheck, settings
from schemathesis.checks import CHECKS, load_all_checks
from schemathesis.specs.openapi.checks import positive_data_acceptance

from app.config import Config
from app.main import create_app
from app.services.release import Release
from tests.hooks_contrato import dados_validos_aceitos

load_all_checks()
# todas as embutidas, com positive_data_acceptance trocada pela variante que entende entrada_incompativel
TODAS_AS_CHECAGENS = [c for c in CHECKS.get_all() if c is not positive_data_acceptance]
assert dados_validos_aceitos in TODAS_AS_CHECAGENS


@pytest.fixture(scope="session")
def esquema(release: Release) -> schemathesis.BaseSchema:
    app = create_app(release, Config(rate_limit=0))
    return schemathesis.openapi.from_asgi("/openapi.json", app)


contrato = schemathesis.pytest.from_fixture("esquema")


@contrato.parametrize()
@settings(max_examples=60, deadline=None, suppress_health_check=list(HealthCheck))
def test_contrato(case: schemathesis.Case) -> None:
    case.call_and_validate(checks=TODAS_AS_CHECAGENS, excluded_checks=[positive_data_acceptance])
