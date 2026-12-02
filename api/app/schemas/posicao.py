"""POST /posicao: perfil e filtros do motor com os limites da API, e a resposta com todas as camadas."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.engine import tipos as motor
from app.schemas.comum import ResultadoCamada

ANO_MINIMO = 1960


class Perfil(motor.Perfil):
    """Valores do usuário em R$ correntes da data de referência; campo omitido ou null = não informado."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    renda_pessoal_mensal: float | None = Field(default=None, ge=0, le=1e10)
    renda_familiar_mensal: float | None = Field(default=None, ge=0, le=1e10)
    pessoas_na_familia: int | None = Field(default=None, ge=1, le=30)
    idade: int | None = Field(default=None, ge=0, le=120)
    uf: str | None = Field(default=None, description="sigla da UF; existe na tabela de UFs do release")
    bens: float | None = Field(default=None, ge=0, le=1e13, description="bens e direitos brutos")
    dividas: float | None = Field(default=None, ge=0, le=1e13)

    @field_validator("uf", mode="before")
    @classmethod
    def _uf_maiuscula(cls, v: object) -> object:
        return v.strip().upper() if isinstance(v, str) else v


class Filtros(motor.Filtros):
    model_config = ConfigDict(frozen=True, extra="forbid")

    ano: int | None = Field(
        default=None,
        ge=ANO_MINIMO,
        description="ano da distribuição; null = mais recente; até o ano corrente do release",
    )
    conceito_ir: Literal["RTB", "RB1", "RB2", "RB3", "RB4", "RB5", "RB6", "RB7", "RB8", "RB9", "RB10"] = "RB4"


class PedidoPosicao(BaseModel):
    model_config = ConfigDict(extra="forbid")

    perfil: Perfil
    filtros: Filtros = Filtros()


class RespostaPosicao(BaseModel):
    release: str = Field(description="versão do release usado")
    camadas: list[ResultadoCamada] = Field(description="todas as camadas registradas, em ordem de id")

    @classmethod
    def do_motor(cls, versao: str, camadas: tuple[motor.ResultadoCamada, ...]) -> "RespostaPosicao":
        return cls(release=versao, camadas=[ResultadoCamada.do_motor(c) for c in camadas])
