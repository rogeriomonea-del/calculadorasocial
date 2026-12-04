"""POST /posicao: perfil e filtros do motor com os limites da API, e a resposta com todas as camadas."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.engine import tipos as motor
from app.schemas.comum import (
    ANO_MINIMO,
    ANO_MINIMO_REFERENCIA,
    PADRAO_UF,
    ConceitoIR,
    ResultadoCamada,
    so_inteiro,
    so_numero,
    uf_maiuscula,
)


class Perfil(motor.Perfil):
    """Valores do usuário em R$ correntes da data de referência; campo omitido ou null = não informado."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    renda_pessoal_mensal: float | None = Field(default=None, ge=0, le=1e10)
    renda_familiar_mensal: float | None = Field(default=None, ge=0, le=1e10)
    pessoas_na_familia: int | None = Field(default=None, ge=1, le=30)
    idade: int | None = Field(default=None, ge=0, le=120)
    uf: str | None = Field(
        default=None,
        pattern=PADRAO_UF,
        description="sigla da UF, em qualquer caixa; normalizada para maiúsculas",
    )
    escolaridade: str | None = Field(default=None, max_length=40)
    bens: float | None = Field(default=None, ge=0, le=1e13, description="bens e direitos brutos")
    dividas: float | None = Field(default=None, ge=0, le=1e13)
    investimentos: float | None = Field(
        default=None,
        ge=0,
        le=1e13,
        description="patrimônio em aplicações financeiras e saldo em conta — sem imóveis, veículos nem "
        "participação em empresa fechada; só /liquidez/comparacao o usa",
    )

    @field_validator("uf", mode="before")
    @classmethod
    def _uf_maiuscula(cls, v: object) -> object:
        return uf_maiuscula(v)

    _numeros = field_validator(
        "renda_pessoal_mensal", "renda_familiar_mensal", "bens", "dividas", "investimentos", mode="before"
    )(so_numero)
    _inteiros = field_validator("pessoas_na_familia", "idade", mode="before")(so_inteiro)


class Recorte(motor.Recorte):
    """Faixa etária e sexo pedidos direto, no lugar dos derivados do perfil (idade e sexo)."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    faixa_etaria: str | None = Field(
        default=None,
        max_length=8,
        pattern=r"^(\d{1,3}-\d{1,3}|<\d{1,3}|\d{1,3}\+)$",
        description="faixa como a fonte a nomeia (ex. 35-44 na PNADC e no SCF, <35 no SCF); vale em "
        "br_condicional e eua_patrimonio, no lugar da faixa da idade; faixa que a fonte não tem deixa o item "
        "indisponível",
    )
    sexo: Literal["masculino", "feminino", "total"] | None = Field(
        default=None,
        description="br_condicional: no lugar do sexo do perfil; total = célula de ambos os sexos",
    )


class Filtros(motor.Filtros):
    model_config = ConfigDict(frozen=True, extra="forbid")

    data_referencia: (
        tuple[Annotated[int, Field(ge=ANO_MINIMO_REFERENCIA)], Annotated[int, Field(ge=1, le=12)]] | None
    ) = Field(
        default=None,
        description="[ano, mês] em que os valores do perfil estão; null = mais recente; ano de 1980 até o "
        "ano corrente do release",
    )
    ano: int | None = Field(
        default=None,
        ge=ANO_MINIMO,
        description="ano da distribuição; null = mais recente; até o ano corrente do release",
    )
    conceito_ir: ConceitoIR = "RB4"
    recorte: Recorte | None = Field(
        default=None, description="faixa etária e sexo pedidos direto; null = os do perfil"
    )

    _ano = field_validator("ano", mode="before")(so_inteiro)

    @field_validator("data_referencia", mode="before")
    @classmethod
    def _data_inteira(cls, v: object) -> object:
        if isinstance(v, list | tuple):
            for x in v:
                so_inteiro(x)
        return v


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
