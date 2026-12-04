from typing import Any

from pydantic import BaseModel, Field


class ErroDeCampo(BaseModel):
    campo: str = Field(
        description='caminho do campo, ex. "perfil.idade" ou "query.ano"; o do objeto pai '
        "quando a chave é desconhecida (o nome enviado não é repetido)"
    )
    mensagem: str = Field(description="o problema, em português, sem o valor enviado")


class DetalheErro(BaseModel):
    erros: list[ErroDeCampo] = Field(description="um item por problema encontrado na entrada")


class Erro(BaseModel):
    """Formato único de erro para todo 4xx e 5xx.

    Sem exemplo no OpenAPI: o FastAPI tira os null dos exemplos, e todo exemplo de erro tem detalhe ou
    camada null, o que o deixaria fora do próprio schema (os dois campos são obrigatórios).
    """

    codigo: str = Field(description="identificador estável do erro, ex. entrada_invalida")
    mensagem: str = Field(description="mensagem em português, sem os valores enviados")
    detalhe: DetalheErro | None = Field(
        description="em entrada_invalida e entrada_incompativel (422): {erros: [{campo, mensagem}]}; "
        "null nos demais"
    )
    camada: str | None = Field(description="camada a que o erro se refere, quando houver")


Respostas = dict[int | str, dict[str, Any]]

# /saude: fora do rate limit e sem entrada
RESPOSTAS_BASE: Respostas = {
    500: {"model": Erro, "description": "erro interno"},
    503: {"model": Erro, "description": "release não carregado"},
}
_429: Respostas = {
    429: {
        "model": Erro,
        "description": "limite de requisições por minuto excedido; ver Retry-After",
        "headers": {
            "Retry-After": {
                "description": "segundos até a próxima requisição caber",
                "schema": {"type": "integer"},
            }
        },
    }
}
# rotas sem parâmetros nem corpo (metadados)
RESPOSTAS_SEM_ENTRADA: Respostas = {**_429, **RESPOSTAS_BASE}
# rotas com parâmetros ou corpo
RESPOSTAS_ERRO: Respostas = {422: {"model": Erro, "description": "entrada inválida"}, **RESPOSTAS_SEM_ENTRADA}
# rotas com corpo (POST)
RESPOSTAS_CORPO: Respostas = {
    413: {"model": Erro, "description": "corpo da requisição acima de 16 KiB"},
    **RESPOSTAS_ERRO,
}
