"""Checagem do schemathesis para o contrato da API (pytest e CLI: SCHEMATHESIS_HOOKS=tests.hooks_contrato).

`dados_validos_aceitos` substitui a `positive_data_acceptance` embutida em um único caso: o 422
`entrada_incompativel`, dado a entradas válidas no schema mas não na camada pedida (parâmetro que não se
aplica a ela, ou que ela exige). Essas regras dependem do valor do parâmetro de caminho {camada}, o que o
OpenAPI não tem como exprimir. Qualquer outra recusa de pedido válido, inclusive um 422 `entrada_invalida`,
continua falhando.
"""

import json

import schemathesis
from schemathesis.specs.openapi.checks import positive_data_acceptance

CODIGO_INCOMPATIVEL = "entrada_incompativel"


def _incompativel(response: schemathesis.Response) -> bool:
    if response.status_code != 422:
        return False
    try:
        corpo = json.loads(response.content)
    except ValueError:
        return False
    return isinstance(corpo, dict) and corpo.get("codigo") == CODIGO_INCOMPATIVEL


@schemathesis.check
def dados_validos_aceitos(
    ctx: schemathesis.CheckContext, response: schemathesis.Response, case: schemathesis.Case
) -> bool | None:
    if _incompativel(response):
        return None
    return positive_data_acceptance(ctx, response, case)
