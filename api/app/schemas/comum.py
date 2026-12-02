"""Saída dos tipos do motor (Fonte, Resultado, ItemResultado, ResultadoCamada) com cada campo descrito."""

import math
from collections.abc import Sequence
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.engine import tipos as motor

ANO_MINIMO = 1960
ANO_MINIMO_REFERENCIA = 1980  # data_referencia: o IPCA do release começa em 01/1980

# as 27 UFs em ordem de código IBGE; um teste confere com a tabela ufs do release
UFS = (
    "RO", "AC", "AM", "RR", "PA", "AP", "TO", "MA", "PI", "CE", "RN", "PB", "PE", "AL", "SE", "BA",
    "MG", "ES", "RJ", "SP", "PR", "SC", "RS", "MS", "MT", "GO", "DF",
)  # fmt: skip
# sigla em qualquer caixa (a API normaliza para maiúsculas); JSON Schema não tem flag de caixa
PADRAO_UF = "^(" + "|".join("".join(f"[{c}{c.lower()}]" for c in uf) for uf in UFS) + ")$"


# pN com 0 ≤ N ≤ 100, até três dígitos e duas casas (o mesmo que validacao.percentil_da_metrica aceita)
PADRAO_PERCENTIL = r"p((\d{1,2}|0\d{2})(\.\d{1,2})?|100(\.0{1,2})?)"
PADRAO_METRICA_SERIE = f"^{PADRAO_PERCENTIL}$"
# mapa: pN nas camadas brasileiras; media ou media_bin_pN no mundo (qual vale depende da camada)
PADRAO_METRICA_MAPA = f"^({PADRAO_PERCENTIL}|media|media_bin_p(10|25|50|75|90|99))$"


def _finito(v: object) -> None:
    # o JSON do FastAPI aceita NaN, Infinity e -Infinity, que nenhum limite (ge/le) recusa com clareza
    if isinstance(v, float) and not math.isfinite(v):
        raise ValueError("deve ser um número finito")


def so_numero(v: object) -> object:
    # validadores "before": número e inteiro como no JSON Schema (3.0 é inteiro; true e "3" não são números),
    # que o modo lax do Pydantic aceitaria. Ficam fora do tipo: um BeforeValidator no Annotated faz o
    # Pydantic publicar ge/le crus no schema em vez de minimum/maximum
    if isinstance(v, bool | str):
        raise ValueError("deve ser um número")
    _finito(v)
    return v


def so_inteiro(v: object) -> object:
    if isinstance(v, bool | str):
        raise ValueError("deve ser um número inteiro")
    _finito(v)
    return v


def uf_maiuscula(v: object) -> object:
    """Validador "before" da sigla de UF: maiúsculas, sem tirar espaços (o padrão do schema os recusa)."""
    return v.upper() if isinstance(v, str) else v


ConceitoIR = Literal["RTB", "RB1", "RB2", "RB3", "RB4", "RB5", "RB6", "RB7", "RB8", "RB9", "RB10"]


class _Saida(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Fonte(_Saida):
    dataset_id: str = Field(description="identificador do dataset no release")
    ano_ref: int = Field(description="ano de referência do dado")
    fonte: str = Field(description="órgão ou publicação de origem")
    url: str = Field(description="endereço do documento de origem")
    localizacao: str = Field(description="onde o número está no documento (aba, célula, tabela)")


def fonte_comum(fontes: Sequence[motor.Fonte]) -> Fonte:
    """A fonte da primeira, com a localização da primeira à última (itens de um mapa, anos de uma série)."""
    primeira, ultima = fontes[0], fontes[-1]
    local = primeira.localizacao
    if ultima.localizacao != local:
        local = f"{local} … {ultima.localizacao}"
    return Fonte(
        dataset_id=primeira.dataset_id,
        ano_ref=primeira.ano_ref,
        fonte=primeira.fonte,
        url=primeira.url,
        localizacao=local,
    )


class Resultado(_Saida):
    disponivel: bool = Field(description="false quando não há como calcular; ver motivo")
    percentil: float | None = Field(description="percentil (0 a 100); null em cauda aberta ou indisponível")
    faixa: tuple[float, float] | None = Field(description="(mínimo, máximo) de percentis compatíveis")
    cauda_aberta: bool = Field(description="valor acima do último limiar publicado")
    cauda_inferior: bool = Field(description="valor abaixo do primeiro limiar, sem âncora em zero")
    rotulo: str | None = Field(description='texto da posição, ex. "acima de P99,99"')
    motivo: str | None = Field(description="por que não está disponível")
    avisos: list[str] = Field(description="ressalvas sobre o resultado")


class Populacao(_Saida):
    total: float = Field(description="tamanho do universo da distribuição (pessoas, declarantes ou famílias)")
    unidade: str = Field(description='"pessoas", "declarantes" ou "famílias"')
    fonte: Fonte = Field(description="de onde vem a contagem")
    n_amostra: int | None = Field(description="entrevistas na célula, quando a fonte é uma pesquisa amostral")
    nota: str | None = Field(description="quando a contagem vem de outro dataset da mesma pesquisa")
    abaixo: float | None = Field(
        description="quantos do universo ficam abaixo do perfil (total vezes percentil, sobre 100); null "
        "sem percentil pontual (cauda aberta, faixa ou indisponível)"
    )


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
    populacao: Populacao | None = Field(
        description="tamanho do universo e quantos ficam abaixo do perfil; null quando o release não o tem"
    )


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
