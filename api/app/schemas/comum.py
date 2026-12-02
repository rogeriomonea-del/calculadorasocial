"""Saída dos tipos do motor (Fonte, Resultado, ItemResultado, ResultadoCamada) com cada campo descrito."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.engine import tipos as motor

ANO_MINIMO = 1960

ConceitoIR = Literal["RTB", "RB1", "RB2", "RB3", "RB4", "RB5", "RB6", "RB7", "RB8", "RB9", "RB10"]


class _Saida(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Fonte(_Saida):
    dataset_id: str = Field(description="identificador do dataset no release")
    ano_ref: int = Field(description="ano de referência do dado")
    fonte: str = Field(description="órgão ou publicação de origem")
    url: str = Field(description="endereço do documento de origem")
    localizacao: str = Field(description="onde o número está no documento (aba, célula, tabela)")


class Resultado(_Saida):
    disponivel: bool = Field(description="false quando não há como calcular; ver motivo")
    percentil: float | None = Field(description="percentil (0 a 100); null em cauda aberta ou indisponível")
    faixa: tuple[float, float] | None = Field(description="(mínimo, máximo) de percentis compatíveis")
    cauda_aberta: bool = Field(description="valor acima do último limiar publicado")
    cauda_inferior: bool = Field(description="valor abaixo do primeiro limiar, sem âncora em zero")
    rotulo: str | None = Field(description='texto da posição, ex. "acima de P99,99"')
    motivo: str | None = Field(description="por que não está disponível")
    avisos: list[str] = Field(description="ressalvas sobre o resultado")


class ItemResultado(_Saida):
    rotulo: str = Field(description='recorte do item, ex. "Brasil", "São Paulo"')
    valor_usado: float | None = Field(
        description="valor do perfil já convertido para a moeda e a base de preço"
    )
    resultado: Resultado
    fonte: Fonte | None = Field(description="origem da distribuição; null quando indisponível")
    ano: int | None = Field(description="ano da distribuição usada")
    moeda: str | None = Field(description="moeda do valor usado")
    base_preco: str | None = Field(description="base de preço do valor usado")
    conversoes: list[str] = Field(description="cada conversão aplicada, em português")


class ResultadoCamada(_Saida):
    camada: str = Field(description="id da camada")
    titulo: str
    universo: str = Field(description="população com que o perfil é comparado")
    unidade: str = Field(description="unidade dos valores")
    resultados: list[ItemResultado]
    disponivel: bool
    motivo: str | None = Field(description="por que a camada não está disponível")
    avisos: list[str]

    @classmethod
    def do_motor(cls, rc: motor.ResultadoCamada) -> "ResultadoCamada":
        return cls.model_validate(rc)
