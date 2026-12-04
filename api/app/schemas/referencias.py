"""GET /referencias/{camada}: médias e medianas publicadas por faixa etária, todas numa chamada."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.comum import ANO_MINIMO, PADRAO_UF, Fonte, uf_maiuscula


class ParametrosReferencias(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    ano: int | None = Field(default=None, ge=ANO_MINIMO, description="ano da fonte; null = mais recente")
    uf: str | None = Field(
        default=None, pattern=PADRAO_UF, description="benchmarks: acrescenta as séries da UF às do Brasil"
    )
    sexo: Literal["masculino", "feminino"] | None = Field(
        default=None,
        description="benchmarks: só as séries deste sexo (padrão: as duas; a RFB não publica ambos os sexos "
        "por faixa etária)",
    )

    @field_validator("uf", mode="before")
    @classmethod
    def _uf_maiuscula(cls, v: object) -> object:
        return uf_maiuscula(v)


class PontoReferencia(BaseModel):
    faixa_idade: str = Field(description="faixa etária como a fonte a publica, ex. 31-40 ou <35")
    valor: float | None = Field(description="valor publicado; null quando a fonte o suprime")
    notas: str | None = Field(description="ressalva da fonte sobre este valor")
    fonte: Fonte


class SerieReferencia(BaseModel):
    rotulo: str = Field(description='ex. "média de rendimento total, Brasil, masculino"')
    universo: str
    recorte_geo: str
    variavel: str = Field(description="ex. rendimento_total, bens_e_direitos, net_worth")
    estatistica: Literal["media", "mediana"]
    sexo: str = Field(description='"masculino" ou "feminino"; "total" no SCF (famílias)')
    unidade: str
    moeda: str
    base_preco: str
    ano: int
    pontos: list[PontoReferencia] = Field(description="uma faixa etária por ponto, da mais nova à mais velha")


class Referencias(BaseModel):
    camada: str
    disponivel: bool
    motivo: str | None = Field(description="por que a camada não tem referências por faixa etária")
    series: list[SerieReferencia]
    avisos: list[str] = Field(description="ressalvas: referência não é percentil, moeda e base de preço")
