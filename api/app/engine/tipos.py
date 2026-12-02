"""Tipos do motor de cálculo: dataclasses congeladas, sem I/O."""

import math
from dataclasses import dataclass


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
