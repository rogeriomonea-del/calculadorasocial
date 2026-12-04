"""Tipos do motor de cálculo: dataclasses congeladas, sem I/O."""

import math
from collections.abc import Callable
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any, Literal

from pydantic import BaseModel, ConfigDict, ValidationInfo, field_validator

if TYPE_CHECKING:
    from app.engine.dados import Dados


@dataclass(frozen=True)
class Fonte:
    dataset_id: str
    ano_ref: int
    fonte: str
    url: str
    localizacao: str


@dataclass(frozen=True)
class Distribuicao:
    fonte: Fonte
    universo: str  # ex. "entre residentes no Brasil"
    unidade: str  # ex. "R$/mês por pessoa"
    moeda: str
    base_preco: str
    # (percentil, valor): percentil estritamente crescente em (0, 100], valor finito e não decrescente
    limiares: tuple[tuple[float, float], ...]
    # percentil atribuído ao valor 0; None = sem âncora (patrimônio líquido)
    ancora_zero: float | None = 0.0
    recorte_geo: str = "Brasil"
    faixa_idade: str = "total"
    sexo: str = "total"

    def __post_init__(self) -> None:
        if not self.limiares:
            raise ValueError("a distribuição precisa de ao menos um limiar")
        p_anterior = 0.0
        v_anterior = -math.inf
        for p, v in self.limiares:
            if not (p_anterior < p <= 100.0):
                raise ValueError("percentis devem ser estritamente crescentes e estar em (0, 100]")
            if not math.isfinite(v) or v < v_anterior:
                raise ValueError("valores dos limiares devem ser finitos e não decrescentes")
            p_anterior, v_anterior = p, v
        a = self.ancora_zero
        if a is not None and not (0.0 <= a <= self.limiares[0][0]):
            raise ValueError("ancora_zero deve estar entre 0 e o primeiro percentil")


@dataclass(frozen=True)
class Resultado:
    disponivel: bool
    percentil: float | None = None  # None quando cauda aberta ou indisponível
    faixa: tuple[float, float] | None = None  # (min, max) de percentis compatíveis com o valor
    cauda_aberta: bool = False  # acima do último limiar
    cauda_inferior: bool = False  # abaixo do primeiro limiar sem âncora
    rotulo: str | None = None  # "acima de P99,99", "abaixo de P5", "entre P5 e P84"
    motivo: str | None = None  # obrigatório quando disponivel=False
    avisos: tuple[str, ...] = ()


@dataclass(frozen=True)
class Referencia:
    """Valor de referência (média, mediana): mostrado ao lado do resultado, nunca como percentil."""

    rotulo: str
    valor: float | None  # None quando a fonte suprime o dado
    unidade: str
    fonte: Fonte
    notas: str | None
    moeda: str | None = None  # BRL, USD; None quando a linha não diz
    base_preco: str | None = None  # ex. corrente_2024, constante_2025


_CONCEITOS_IR = frozenset({"RTB", *(f"RB{i}" for i in range(1, 11))})


class Perfil(BaseModel):
    """Valores digitados pelo usuário, em R$ correntes da data de referência; campo vazio = None."""

    model_config = ConfigDict(frozen=True)

    renda_pessoal_mensal: float | None = None
    renda_familiar_mensal: float | None = None
    pessoas_na_familia: int | None = None
    idade: int | None = None
    sexo: Literal["masculino", "feminino"] | None = None
    uf: str | None = None  # sigla
    escolaridade: str | None = None
    bens: float | None = None  # bens e direitos brutos
    dividas: float | None = None
    investimentos: float | None = None  # aplicações financeiras e saldo em conta

    @field_validator("renda_pessoal_mensal", "renda_familiar_mensal", "bens", "dividas", "investimentos")
    @classmethod
    def _monetario(cls, v: float | None, info: ValidationInfo) -> float | None:
        if v is not None:
            if not math.isfinite(v):
                raise ValueError(f"{info.field_name} deve ser um número finito")
            if v < 0:
                raise ValueError(f"{info.field_name} não pode ser negativo")
        return v

    @field_validator("pessoas_na_familia")
    @classmethod
    def _pessoas(cls, v: int | None) -> int | None:
        if v is not None and v < 1:
            raise ValueError("pessoas_na_familia deve ser pelo menos 1")
        return v

    @field_validator("idade")
    @classmethod
    def _idade(cls, v: int | None) -> int | None:
        if v is not None and not 0 <= v <= 120:
            raise ValueError("idade deve estar entre 0 e 120")
        return v

    @field_validator("sexo", mode="before")
    @classmethod
    def _sexo(cls, v: Any) -> Any:
        if v is not None and v not in ("masculino", "feminino"):
            raise ValueError("sexo deve ser 'masculino' ou 'feminino'")
        return v


class Recorte(BaseModel):
    """Recorte pedido direto, no lugar do derivado do perfil: faixa etária como a fonte a nomeia (PNADC ou
    SCF) e sexo, com "total" para ambos os sexos. Vale nas camadas com células por esses recortes
    (br_condicional, e a faixa em eua_patrimonio); faixa que a fonte não tem deixa o item indisponível."""

    model_config = ConfigDict(frozen=True)

    faixa_etaria: str | None = None
    sexo: Literal["masculino", "feminino", "total"] | None = None


class Filtros(BaseModel):
    model_config = ConfigDict(frozen=True)

    ano: int | None = None  # None = mais recente da camada
    conceito_ir: str = "RB4"  # RTB, RB1..RB10
    conversao_eua: Literal["ppc", "cambio"] = "ppc"
    # (ano, mês) a que se referem os valores do perfil; None = mês mais recente do IPCA
    data_referencia: tuple[int, int] | None = None
    recorte: Recorte | None = None

    @field_validator("conceito_ir")
    @classmethod
    def _conceito(cls, v: str) -> str:
        if v not in _CONCEITOS_IR:
            raise ValueError("conceito_ir deve ser RTB ou RB1 a RB10")
        return v

    @field_validator("conversao_eua", mode="before")
    @classmethod
    def _conversao(cls, v: Any) -> Any:
        if v not in ("ppc", "cambio"):
            raise ValueError("conversao_eua deve ser 'ppc' ou 'cambio'")
        return v

    @field_validator("data_referencia")
    @classmethod
    def _data(cls, v: tuple[int, int] | None) -> tuple[int, int] | None:
        if v is not None and not 1 <= v[1] <= 12:
            raise ValueError("mês de data_referencia deve estar entre 1 e 12")
        return v


@dataclass(frozen=True)
class Populacao:
    """Tamanho do universo de uma distribuição, como a fonte o publica ou o expande."""

    total: float  # pessoas, declarantes ou famílias no universo
    unidade: str  # "pessoas", "declarantes", "famílias"
    fonte: Fonte
    n_amostra: int | None = None  # entrevistas na célula, quando a fonte é uma pesquisa amostral
    nota: str | None = None  # quando a contagem vem de outro dataset da mesma pesquisa
    abaixo: float | None = None  # quantos ficam abaixo do perfil; None sem percentil pontual


@dataclass(frozen=True)
class ItemResultado:
    rotulo: str  # ex. "Brasil", "Bahia", "entre todos os declarantes"
    valor_usado: float | None  # valor já convertido para a moeda e a base de preço da distribuição
    resultado: Resultado
    fonte: Fonte | None
    ano: int | None
    moeda: str | None
    base_preco: str | None
    conversoes: tuple[str, ...] = ()  # frases legíveis de cada conversão aplicada
    populacao: Populacao | None = None  # tamanho do universo; None quando a fonte não o publica


@dataclass(frozen=True)
class ResultadoCamada:
    camada: str
    titulo: str
    universo: str
    unidade: str
    resultados: tuple[ItemResultado, ...]
    disponivel: bool
    motivo: str | None
    avisos: tuple[str, ...]


@dataclass(frozen=True)
class Camada:
    id: str
    titulo: str
    universo: str
    unidade: str
    entradas: tuple[str, ...]  # campos do Perfil exigidos
    datasets: tuple[str, ...]
    calcular: Callable[[Perfil, Filtros, "Dados"], ResultadoCamada]
    # entradas que filtros.recorte pode trazer no lugar do perfil: "idade" (pela faixa_etaria) e "sexo"
    recortaveis: tuple[str, ...] = ()
