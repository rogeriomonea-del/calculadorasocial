"""GET /distribuicoes/{camada}: as curvas (percentil, valor) que a camada usa, subamostradas."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.comum import ANO_MINIMO, PADRAO_UF, ConceitoIR, Fonte, uf_maiuscula

PONTOS_PADRAO = 200


class ParametrosDistribuicao(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    ano: int | None = Field(
        default=None, ge=ANO_MINIMO, description="ano das séries; null = mais recente de cada uma"
    )
    uf: str | None = Field(
        default=None, pattern=PADRAO_UF, description="sigla da UF (séries brasileiras por UF)"
    )
    sexo: Literal["masculino", "feminino", "total"] | None = Field(default=None, description="br_condicional")
    faixa_etaria: str | None = Field(
        default=None, max_length=8, description="br_condicional (PNADC) ou eua_patrimonio (SCF), ex. 35-44"
    )
    conceito: ConceitoIR | None = Field(default=None, description="conceito da RFB em br_irpf (padrão RB4)")
    pais: Literal["BRA", "USA"] | None = Field(
        default=None, description="mundo_bem_estar: só a curva nacional deste país (padrão: as duas)"
    )
    moeda: Literal["brl", "usd"] | None = Field(
        default=None,
        description="converte os limiares para R$ ou US$ (camadas em R$ ou US$); null = moeda da fonte",
    )
    conversao: Literal["ppc", "cambio"] | None = Field(
        default=None, description="fator da conversão de moeda: PPC de consumo privado (padrão) ou PTAX média"
    )
    pontos: int = Field(default=PONTOS_PADRAO, ge=5, le=1000, description="máximo de pontos por série")

    @field_validator("uf", mode="before")
    @classmethod
    def _uf_maiuscula(cls, v: object) -> object:
        return uf_maiuscula(v)


class Ponto(BaseModel):
    percentil: float
    valor: float


class Serie(BaseModel):
    rotulo: str
    universo: str
    unidade: str
    moeda: str
    base_preco: str
    ano: int
    fonte: Fonte
    pontos: list[Ponto] = Field(
        description="subamostra que mantém o primeiro e o último ponto e os mais próximos de P50, P90 e P99"
    )
    ultimo_percentil: float = Field(description="último limiar publicado; acima dele a cauda é aberta")
    anos_disponiveis: list[int]
    avisos: list[str] = Field(description="ressalvas sobre a série")
    conversao: str | None = Field(
        default=None,
        description="como os valores foram levados a outra moeda (fator e ano); null = moeda da fonte",
    )
    fonte_conversao: Fonte | None = Field(
        default=None, description="tabela do fator de conversão (PPC ou PTAX)"
    )


class SerieIndisponivel(BaseModel):
    rotulo: str
    motivo: str


class Distribuicoes(BaseModel):
    camada: str
    series: list[Serie]
    indisponiveis: list[SerieIndisponivel] = Field(
        description="séries pedidas que não existem nesta combinação, com o motivo"
    )
