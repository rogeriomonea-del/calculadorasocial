"""Fábrica de distribuições sintéticas pequenas para os testes do motor."""

from app.engine.tipos import Distribuicao, Fonte

FONTE = Fonte(
    dataset_id="SINTETICO",
    ano_ref=2024,
    fonte="teste",
    url="https://exemplo.invalido/",
    localizacao="tabela 1",
)


def dist(limiares: list[tuple[float, float]], ancora_zero: float | None = 0.0) -> Distribuicao:
    return Distribuicao(
        fonte=FONTE,
        universo="entre pessoas sintéticas",
        unidade="R$/mês por pessoa",
        moeda="BRL",
        base_preco="2024",
        limiares=tuple(limiares),
        ancora_zero=ancora_zero,
    )
