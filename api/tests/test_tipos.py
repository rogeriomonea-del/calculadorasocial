import math

import pytest

from app.engine.tipos import Resultado
from tests.apoio import FONTE, dist


def test_distribuicao_valida_guarda_campos_e_padroes() -> None:
    d = dist([(10.0, 0.0), (50.0, 100.0), (100.0, 1000.0)])
    assert d.fonte == FONTE
    assert d.limiares == ((10.0, 0.0), (50.0, 100.0), (100.0, 1000.0))
    assert d.ancora_zero == 0.0
    assert (d.recorte_geo, d.faixa_idade, d.sexo) == ("Brasil", "total", "total")


def test_distribuicao_sem_limiares_e_invalida() -> None:
    with pytest.raises(ValueError, match="ao menos um limiar"):
        dist([])


@pytest.mark.parametrize(
    "limiares",
    [
        [(50.0, 1.0), (50.0, 2.0)],  # repetido
        [(60.0, 1.0), (50.0, 2.0)],  # decrescente
        [(0.0, 1.0), (50.0, 2.0)],  # zero fora de (0, 100]
        [(-1.0, 1.0)],
        [(50.0, 1.0), (100.5, 2.0)],  # acima de 100
        [(math.nan, 1.0)],
    ],
)
def test_percentis_devem_ser_estritamente_crescentes_em_0_100(limiares: list[tuple[float, float]]) -> None:
    with pytest.raises(ValueError, match="percentis"):
        dist(limiares)


@pytest.mark.parametrize(
    "limiares",
    [
        [(10.0, 5.0), (20.0, 4.0)],  # decrescente
        [(10.0, math.nan)],
        [(10.0, 1.0), (20.0, math.inf)],
        [(10.0, -math.inf), (20.0, 1.0)],
    ],
)
def test_valores_devem_ser_finitos_e_nao_decrescentes(limiares: list[tuple[float, float]]) -> None:
    with pytest.raises(ValueError, match="valores"):
        dist(limiares)


def test_valores_iguais_sao_aceitos_como_plato() -> None:
    d = dist([(10.0, 0.0), (20.0, 0.0), (30.0, 5.0)])
    assert len(d.limiares) == 3


@pytest.mark.parametrize("ancora", [-0.1, 10.5, math.nan])
def test_ancora_fora_de_0_p1_e_invalida(ancora: float) -> None:
    with pytest.raises(ValueError, match="ancora_zero"):
        dist([(10.0, 1.0), (20.0, 2.0)], ancora_zero=ancora)


@pytest.mark.parametrize("ancora", [0.0, 10.0, None])
def test_ancora_nos_extremos_ou_ausente_e_aceita(ancora: float | None) -> None:
    assert dist([(10.0, 1.0)], ancora_zero=ancora).ancora_zero == ancora


def test_resultado_padroes() -> None:
    r = Resultado(disponivel=False, motivo="sem dados")
    assert r.percentil is None and r.faixa is None and r.rotulo is None
    assert not r.cauda_aberta and not r.cauda_inferior
    assert r.avisos == ()


def test_referencia_guarda_campos_e_e_congelada() -> None:
    from dataclasses import FrozenInstanceError

    from app.engine.tipos import Referencia

    r = Referencia(rotulo="referência", valor=10.5, unidade="R$/ano por declarante", fonte=FONTE, notas=None)
    assert (r.rotulo, r.valor, r.unidade, r.fonte, r.notas) == (
        "referência",
        10.5,
        "R$/ano por declarante",
        FONTE,
        None,
    )
    with pytest.raises(FrozenInstanceError):
        r.valor = 1.0  # type: ignore[misc]


def test_protocolo_dados_declara_os_metodos_do_plano() -> None:
    from app.engine.dados import Dados

    metodos = {
        "distribuicao",
        "anos",
        "indice_ipca_anual",
        "indice_ipca_mensal",
        "ipca_mais_recente",
        "ppc",
        "cambio_anual",
        "contagem",
        "celula_disponivel",
        "benchmark",
        "uf",
    }
    assert metodos <= set(vars(Dados))
