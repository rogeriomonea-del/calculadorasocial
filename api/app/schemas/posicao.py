"""POST /posicao: perfil e filtros do motor com os limites da API, e a resposta com todas as camadas."""

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.engine import tipos as motor
from app.schemas.comum import ANO_MINIMO, ConceitoIR, ResultadoCamada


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
    conceito_ir: ConceitoIR = "RB4"


class PedidoPosicao(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "examples": [
                {
                    "perfil": {
                        "renda_familiar_mensal": 10000,
                        "renda_pessoal_mensal": 6000,
                        "pessoas_na_familia": 3,
                        "idade": 35,
                        "sexo": "masculino",
                        "uf": "SP",
                        "bens": 800000,
                        "dividas": 100000,
                    },
                    "filtros": {"data_referencia": [2026, 10]},
                }
            ]
        },
    )

    perfil: Perfil
    filtros: Filtros = Filtros()


class RespostaPosicao(BaseModel):
    release: str = Field(description="versão do release usado")
    camadas: list[ResultadoCamada] = Field(description="todas as camadas registradas, em ordem de id")

    @classmethod
    def do_motor(cls, versao: str, camadas: tuple[motor.ResultadoCamada, ...]) -> "RespostaPosicao":
        return cls(release=versao, camadas=[ResultadoCamada.do_motor(c) for c in camadas])
