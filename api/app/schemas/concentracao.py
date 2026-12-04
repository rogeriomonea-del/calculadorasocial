"""GET /concentracao/{camada}: curva de Lorenz e participações a partir das somas por faixa publicadas."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.comum import ANO_MINIMO, ConceitoIR, Fonte


class ParametrosConcentracao(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    ano: int | None = Field(
        default=None, ge=ANO_MINIMO, description="ano da fonte; null = mais recente; até o ano corrente"
    )
    conceito: ConceitoIR | None = Field(
        default=None, description="conceito de renda da RFB; só em br_irpf (padrão RB4)"
    )


class PontoLorenz(BaseModel):
    pop_acum: float = Field(description="população acumulada, em % do universo (0 a 100)")
    renda_acum: float = Field(description="valor acumulado, em % do total (0 a 100)")


class Participacoes(BaseModel):
    top_1: float = Field(description="parcela do total com o 1% do topo, em %")
    top_10: float = Field(description="parcela do total com os 10% do topo, em %")
    metade_inferior: float = Field(description="parcela do total com os 50% de baixo, em %")


class Concentracao(BaseModel):
    camada: str
    disponivel: bool = Field(description="false quando a fonte da camada não publica somas por faixa")
    motivo: str | None = Field(description="por que não está disponível")
    universo: str | None = Field(description="população da curva (em bens: só declarantes com bens > 0)")
    moeda: str | None = Field(description="moeda do valor somado")
    base_preco: str | None = Field(description="base de preço do valor somado")
    unidade_valores: str | None = Field(description="unidade do valor somado (monetário)")
    unidade_participacoes: Literal["%"] = Field(
        description="unidade de lorenz e participacoes: % da população e % do total"
    )
    ano: int | None = Field(description="ano da fonte")
    lorenz: list[PontoLorenz] = Field(description="de (0, 0) a (100, 100), uma faixa publicada por ponto")
    participacoes: Participacoes | None
    gini_aproximado: float | None = Field(description="1 - 2 * área sob a curva (regra do trapézio), 0 a 1")
    fonte: Fonte | None
