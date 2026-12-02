from typing import Any

from pydantic import BaseModel, Field


class Erro(BaseModel):
    """Formato único de erro para todo 4xx e 5xx."""

    codigo: str = Field(description="identificador estável do erro, ex. entrada_invalida")
    mensagem: str = Field(description="mensagem em português, sem os valores enviados")
    detalhe: dict[str, Any] | None = Field(
        description="em entrada_invalida: {erros: [{campo, mensagem}]}; null nos demais"
    )
    camada: str | None = Field(description="camada a que o erro se refere, quando houver")


RESPOSTAS_ERRO: dict[int | str, dict[str, Any]] = {
    422: {"model": Erro, "description": "entrada inválida"},
    500: {"model": Erro, "description": "erro interno"},
    503: {"model": Erro, "description": "release não carregado"},
}
