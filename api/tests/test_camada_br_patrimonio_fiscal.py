"""Camada br_patrimonio_fiscal: bens e direitos (RFB), entre declarantes com bens e entre todos."""

import pytest

from app.engine.camadas.br_patrimonio_fiscal import CAMADA
from app.engine.percentil import inverso
from app.engine.tipos import Filtros, Perfil
from app.services.release import Release
from tests.fakes import FakeDados

DS = "RFB_BENS_CENTIS_T3"
DEFLACAO = "deflacionado de 10/2026 para 12/2021 pelo IPCA (fator 0,5000)"


def _dados(contagens: bool = True) -> FakeDados:
    dados = FakeDados()
    dados.adicionar(DS, 2021, [(50.0, 100.0), (99.0, 1000.0)], base_preco="corrente_2021")
    if contagens:
        dados.contagens[(DS, 2021, "centil_0_bens_zerados")] = 50.0
        for k in range(1, 101):
            dados.contagens[(DS, 2021, f"centil_rfb_{k}")] = 1.0
        dados.contagens[(DS, 2021, "centil_rfb_101")] = 1000.0  # subdivisões do topo não entram na soma
    return dados


def test_metadados() -> None:
    assert CAMADA.id == "br_patrimonio_fiscal"
    assert CAMADA.entradas == ("bens",)
    assert CAMADA.datasets == (DS,)


def test_bens_positivos_entre_os_com_bens_e_entre_todos() -> None:
    rc = CAMADA.calcular(Perfil(bens=200.0), Filtros(), _dados())
    assert rc.disponivel
    assert rc.avisos == ("dado de 2021, valor fiscal declarado",)
    com_bens, todos = rc.resultados
    assert com_bens.rotulo == "entre declarantes com bens"
    assert com_bens.valor_usado == pytest.approx(100.0)
    assert com_bens.resultado.percentil == pytest.approx(50.0)
    assert com_bens.conversoes == (DEFLACAO,)
    assert (com_bens.ano, com_bens.moeda, com_bens.base_preco) == (2021, "BRL", "corrente_2021")
    assert todos.rotulo == "entre todos os declarantes"
    # (n0 + p/100 · n_pos) / (n0 + n_pos) · 100 = (50 + 50) / 150 · 100
    assert todos.resultado.percentil == pytest.approx(200.0 / 3.0)
    assert todos.resultado.faixa == pytest.approx((200.0 / 3.0, 200.0 / 3.0))
    assert todos.valor_usado == com_bens.valor_usado
    assert todos.fonte == com_bens.fonte
    assert todos.conversoes == com_bens.conversoes


def test_plato_entre_os_com_bens_reescala_a_faixa_e_mantem_o_aviso_entre_todos() -> None:
    dados = _dados()
    dados.adicionar(DS, 2021, [(40.0, 50.0), (50.0, 100.0), (60.0, 100.0), (99.0, 1000.0)])
    com_bens, todos = CAMADA.calcular(Perfil(bens=200.0), Filtros(), dados).resultados
    assert com_bens.resultado.faixa == (40.0, 60.0)
    assert len(com_bens.resultado.avisos) == 1
    r = todos.resultado
    # (50 + p/100 · 100) / 150 · 100 nos dois extremos do platô
    assert r.percentil == pytest.approx(110.0 / 1.5)
    assert r.faixa == pytest.approx((60.0, 110.0 / 1.5))
    assert r.avisos == com_bens.resultado.avisos
    assert r.rotulo == "entre P60 e P73,34"  # arredondado para fora: o intervalo continua verdadeiro


def test_bens_zero() -> None:
    rc = CAMADA.calcular(Perfil(bens=0.0), Filtros(), _dados())
    assert rc.disponivel
    com_bens, todos = rc.resultados
    assert not com_bens.resultado.disponivel
    assert com_bens.resultado.motivo == "este universo só inclui declarantes com bens maiores que zero"
    r = todos.resultado
    assert r.disponivel
    assert r.faixa == pytest.approx((0.0, 100.0 / 3.0))
    assert r.percentil == pytest.approx(100.0 / 3.0)
    assert r.avisos == ("o valor empata com todos os declarantes sem bens; o percentil informado é o maior",)
    assert todos.valor_usado == 0.0
    assert todos.fonte is not None


def test_cauda_aberta_nos_dois_itens() -> None:
    com_bens, todos = CAMADA.calcular(Perfil(bens=1e9), Filtros(), _dados()).resultados
    assert com_bens.resultado.cauda_aberta
    r = todos.resultado
    assert r.cauda_aberta
    assert r.percentil is None
    assert r.faixa == pytest.approx(((50.0 + 99.0) / 150.0 * 100.0, 100.0))
    assert r.rotulo == "acima de P99,33"  # truncado: 99,333... ainda é verdade


def test_sem_contagens_item_todos_indisponivel() -> None:
    rc = CAMADA.calcular(Perfil(bens=200.0), Filtros(), _dados(contagens=False))
    assert rc.disponivel
    _, todos = rc.resultados
    assert todos.resultado.motivo == "contagens de declarantes de 2021 indisponíveis"


def test_contagem_de_um_centil_ausente() -> None:
    dados = _dados()
    del dados.contagens[(DS, 2021, "centil_rfb_37")]
    _, todos = CAMADA.calcular(Perfil(bens=0.0), Filtros(), dados).resultados
    assert todos.resultado.motivo == "contagens de declarantes de 2021 indisponíveis"


def test_ano_sem_dados() -> None:
    rc = CAMADA.calcular(Perfil(bens=200.0), Filtros(ano=2022), _dados())
    assert not rc.disponivel
    assert rc.motivo == "sem dados de 2022 para este recorte"
    assert rc.avisos == ()


# --- release real (2021) -------------------------------------------------------------------

N0 = 12571298.0
N_POS = 23421763.0
P50_ENTRE_TODOS = 67.46350220116038  # (N0 + 0,5 · N_POS) / (N0 + N_POS) · 100
ZERO_ENTRE_TODOS = 34.92700440232077  # N0 / (N0 + N_POS) · 100


def test_release_real_contagens_de_2021(release: Release) -> None:
    assert release.contagem(DS, 2021, "centil_0_bens_zerados") == N0
    assert sum(release.contagem(DS, 2021, f"centil_rfb_{k}") or 0.0 for k in range(1, 101)) == N_POS


def test_release_real_p50_reescalado(release: Release) -> None:
    d = release.distribuicao(DS, ano=2021)
    assert d is not None
    mediana = inverso(50.0, d)
    assert mediana == 120101.19
    # data de referência dez/2021: fator 1, o valor cai exatamente no limiar P50
    rc = CAMADA.calcular(Perfil(bens=mediana), Filtros(data_referencia=(2021, 12)), release)
    com_bens, todos = rc.resultados
    assert com_bens.resultado.percentil == 50.0
    assert todos.resultado.percentil == pytest.approx(P50_ENTRE_TODOS, abs=1e-12)
    assert com_bens.fonte is not None
    assert com_bens.fonte.dataset_id == DS
    assert (com_bens.ano, com_bens.moeda, com_bens.base_preco) == (2021, "BRL", "corrente_2021")
    assert com_bens.conversoes == ("deflacionado de 12/2021 para 12/2021 pelo IPCA (fator 1,0000)",)
    assert rc.avisos == ("dado de 2021, valor fiscal declarado",)


def test_release_real_bens_zero(release: Release) -> None:
    com_bens, todos = CAMADA.calcular(Perfil(bens=0.0), Filtros(), release).resultados
    assert not com_bens.resultado.disponivel
    assert todos.resultado.faixa == pytest.approx((0.0, ZERO_ENTRE_TODOS), abs=1e-12)


def test_release_real_bens_altos(release: Release) -> None:
    com_bens, todos = CAMADA.calcular(Perfil(bens=1e10), Filtros(), release).resultados
    assert com_bens.resultado.cauda_aberta
    assert com_bens.resultado.rotulo == "acima de P99,99"
    assert todos.resultado.cauda_aberta
    assert todos.resultado.percentil is None
    assert todos.resultado.rotulo == "acima de P99,99"
    assert "de 10/2026 para 12/2021 pelo IPCA" in com_bens.conversoes[0]
