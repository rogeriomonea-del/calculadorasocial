"""Erro em formato único {codigo, mensagem, detalhe, camada} para todo 4xx e 5xx.

Nenhum handler ecoa valores enviados pelo usuário nem a mensagem de uma exceção: o perfil é dado privado.
"""

import re
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.routing import compile_path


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


def entrada_incompativel(erros: list[dict[str, str]], camada: str) -> ErroAPI:
    """422 para entradas válidas no schema mas não nesta camada (parâmetro que não se aplica ou que a
    camada exige). O OpenAPI não exprime regras que dependem do valor de {camada}; o código distinto
    deixa o cliente (e o teste de contrato) separar isso de uma violação do schema."""
    return ErroAPI(
        "entrada_incompativel",
        "entrada válida, mas não aplicável a esta camada",
        422,
        {"erros": erros},
        camada,
    )


def rejeitar(camada: str, invalidos: list[dict[str, str]], incompativeis: list[dict[str, str]]) -> None:
    """Violação do schema prevalece (entrada_invalida com todos os erros); senão, entrada_incompativel."""
    if invalidos:
        raise entrada_invalida(invalidos + incompativeis)
    if incompativeis:
        raise entrada_incompativel(incompativeis, camada)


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
    "string_too_long": "deve ter no máximo {max_length} caracteres",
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
        **{k: _numero(v) for k, v in ctx.items() if k in ("ge", "le", "gt", "lt", "expected", "max_length")}
    )


def _campo(loc: tuple[int | str, ...]) -> str:
    """Caminho do campo sem o "body" inicial; "corpo" para o próprio corpo (ex. chave desconhecida nele)."""
    partes = [str(p) for p in loc]
    if partes and partes[0] == "body":
        partes = partes[1:]
    return ".".join(partes) or "corpo"


async def _erro_api(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, ErroAPI)
    return _resposta(exc.status, exc.codigo, exc.mensagem, exc.detalhe, exc.camada)


def _erro_de_campo(erro: dict[str, Any]) -> dict[str, str]:
    loc = tuple(erro["loc"])
    if erro["type"] == "extra_forbidden":
        # o nome da chave desconhecida é texto do usuário: só o caminho do objeto em que ela veio
        loc = loc[:-1]
    return {"campo": _campo(loc), "mensagem": _mensagem(erro)}


async def _validacao(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, RequestValidationError)
    erros = [_erro_de_campo(e) for e in exc.errors()]
    erros = [dict(t) for t in dict.fromkeys(tuple(e.items()) for e in erros)]  # sem repetidos, em ordem
    e = entrada_invalida(erros)
    return _resposta(e.status, e.codigo, e.mensagem, e.detalhe)


_HTTP = {
    404: ("nao_encontrado", "rota inexistente"),
    405: ("metodo_nao_permitido", "método não permitido nesta rota"),
}


async def _http(request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, StarletteHTTPException)
    if exc.status_code == 400:
        # o FastAPI responde 400 quando o corpo nem chega a ser lido como JSON (ex.: bytes que não são
        # UTF-8/16/32); para o cliente é o mesmo caso do JSON malformado, que já é 422
        e = entrada_invalida([{"campo": "corpo", "mensagem": _MENSAGENS["json_invalid"]}])
        return _resposta(e.status, e.codigo, e.mensagem, e.detalhe)
    codigo, mensagem = _HTTP.get(exc.status_code, ("erro_http", "requisição não atendida"))
    resposta = _resposta(exc.status_code, codigo, mensagem)
    if exc.headers:
        resposta.headers.update(exc.headers)
    if exc.status_code == 405:
        # o Starlette só lista os métodos da primeira rota que casou; GET e POST /mapa são duas rotas
        metodos = metodos_da_rota(request.app.state, request.url.path)
        if metodos:
            resposta.headers["Allow"] = ", ".join(metodos)
    return resposta


def mapa_de_metodos(rotas: list[tuple[str, set[str]]]) -> list[tuple[re.Pattern[str], list[str]]]:
    """(regex do caminho, métodos ordenados) por modelo de rota, juntando as rotas do mesmo caminho."""
    por_caminho: dict[str, set[str]] = {}
    for caminho, metodos in rotas:
        por_caminho.setdefault(caminho, set()).update(metodos)
    return [(compile_path(c)[0], sorted(m)) for c, m in por_caminho.items()]


def metodos_da_rota(estado: Any, caminho: str) -> list[str]:
    for regex, metodos in getattr(estado, "metodos_por_rota", []):
        if regex.match(caminho):
            return list(metodos)
    return []


def instalar_handlers(app: FastAPI) -> None:
    app.add_exception_handler(ErroAPI, _erro_api)
    app.add_exception_handler(RequestValidationError, _validacao)
    app.add_exception_handler(StarletteHTTPException, _http)
    # Exception (500) fica com middleware.CapturaDeErros, dentro do log e do CORS
