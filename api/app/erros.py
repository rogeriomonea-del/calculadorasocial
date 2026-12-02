"""Erro em formato único {codigo, mensagem, detalhe, camada} para todo 4xx e 5xx.

Nenhum handler ecoa valores enviados pelo usuário nem a mensagem de uma exceção: o perfil é dado privado.
"""

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

_log = logging.getLogger("app.api")


class ErroAPI(Exception):
    def __init__(
        self,
        codigo: str,
        mensagem: str,
        status: int = 400,
        detalhe: dict[str, Any] | None = None,
        camada: str | None = None,
    ) -> None:
        super().__init__(codigo)
        self.codigo = codigo
        self.mensagem = mensagem
        self.status = status
        self.detalhe = detalhe
        self.camada = camada


def entrada_invalida(erros: list[dict[str, str]]) -> ErroAPI:
    """422 com a lista de {campo, mensagem}; usado também nas validações que dependem do release."""
    return ErroAPI("entrada_invalida", "dados de entrada inválidos", 422, {"erros": erros})


def _resposta(
    status: int, codigo: str, mensagem: str, detalhe: dict[str, Any] | None = None, camada: str | None = None
) -> JSONResponse:
    corpo = {"codigo": codigo, "mensagem": mensagem, "detalhe": detalhe, "camada": camada}
    return JSONResponse(corpo, status_code=status)


# mensagens por tipo de erro do Pydantic; o ctx só entra quando traz limites ou opções, nunca o valor
_MENSAGENS: dict[str, str] = {
    "missing": "campo obrigatório",
    "extra_forbidden": "campo desconhecido",
    "json_invalid": "JSON malformado",
    "greater_than_equal": "deve ser maior ou igual a {ge}",
    "less_than_equal": "deve ser menor ou igual a {le}",
    "greater_than": "deve ser maior que {gt}",
    "less_than": "deve ser menor que {lt}",
    "finite_number": "deve ser um número finito",
    "float_type": "deve ser um número",
    "float_parsing": "deve ser um número",
    "int_type": "deve ser um número inteiro",
    "int_parsing": "deve ser um número inteiro",
    "int_from_float": "deve ser um número inteiro",
    "string_type": "deve ser um texto",
    "literal_error": "deve ser um de: {expected}",
    "model_type": "deve ser um objeto",
    "model_attributes_type": "deve ser um objeto",
    "dict_type": "deve ser um objeto",
    "tuple_type": "deve ser uma lista",
    "list_type": "deve ser uma lista",
    "too_short": "itens a menos",
    "too_long": "itens a mais",
}


def _numero(v: Any) -> Any:
    return int(v) if isinstance(v, float) and v.is_integer() else v


def _mensagem(erro: dict[str, Any]) -> str:
    ctx = erro.get("ctx") or {}
    if erro["type"] == "value_error":
        # validadores próprios (engine/tipos.py, schemas/): mensagens em português sem o valor
        return str(ctx.get("error", "valor inválido"))
    modelo = _MENSAGENS.get(erro["type"])
    if modelo is None:
        return "valor inválido"
    return modelo.format(
        **{k: _numero(v) for k, v in ctx.items() if k in ("ge", "le", "gt", "lt", "expected")}
    )


def _campo(loc: tuple[int | str, ...]) -> str:
    partes = [str(p) for p in loc]
    if partes and partes[0] == "body":
        partes = partes[1:]
    return ".".join(partes) or "corpo"


async def _erro_api(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, ErroAPI)
    return _resposta(exc.status, exc.codigo, exc.mensagem, exc.detalhe, exc.camada)


async def _validacao(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, RequestValidationError)
    erros = [{"campo": _campo(tuple(e["loc"])), "mensagem": _mensagem(e)} for e in exc.errors()]
    e = entrada_invalida(erros)
    return _resposta(e.status, e.codigo, e.mensagem, e.detalhe)


_HTTP = {
    404: ("nao_encontrado", "rota inexistente"),
    405: ("metodo_nao_permitido", "método não permitido nesta rota"),
}


async def _http(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, StarletteHTTPException)
    codigo, mensagem = _HTTP.get(exc.status_code, ("erro_http", "requisição não atendida"))
    resposta = _resposta(exc.status_code, codigo, mensagem)
    if exc.headers:
        resposta.headers.update(exc.headers)
    return resposta


async def _generico(request: Request, exc: Exception) -> JSONResponse:
    # só o tipo: a mensagem e o traceback podem conter valores do perfil
    _log.error("erro interno em %s %s: %s", request.method, request.url.path, type(exc).__name__)
    return _resposta(500, "erro_interno", "erro interno no servidor")


def instalar_handlers(app: FastAPI) -> None:
    app.add_exception_handler(ErroAPI, _erro_api)
    app.add_exception_handler(RequestValidationError, _validacao)
    app.add_exception_handler(StarletteHTTPException, _http)
    app.add_exception_handler(Exception, _generico)
