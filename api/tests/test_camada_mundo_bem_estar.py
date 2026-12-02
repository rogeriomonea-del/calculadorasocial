"""Camada mundo_bem_estar: renda per capita em US$ PPC 2021 por dia no mundo, no Brasil e nos EUA."""

import pyarrow.parquet as pq
import pytest

from app.engine.camadas.mundo_bem_estar import CAMADA
from app.engine.percentil import percentil
from app.engine.tipos import Filtros, Perfil
from app.services.release import Release
from tests.fakes import FakeDados

MUNDO = "WB_PIP_1000BIN_2021PPP"
PIP = "WB_PIP_PERCENTILES_2021PPP"
# 3.000 / 3 pessoas = 1.000/mês; out/2026 para a média de 2021 = 0,48; * 12 / 365 / 2,5 (PPC 2021)
DIARIO = 1000.0 * 0.48 * 12 / 365 / 2.5
BIN = (
    "limiares mundiais em passos de 0,1 ponto percentual; cada limiar é a média de um bin nacional de "
    "0,1% (resolução da fonte)"
)
PERFIL = Perfil(renda_familiar_mensal=3000.0, pessoas_na_familia=3)


def _dados() -> FakeDados:
    dados = FakeDados()
    dados.adicionar(MUNDO, 2024, [(10.0, 1.0), (50.0, DIARIO), (99.9, 300.0)], recorte_geo="Mundo")
    dados.adicionar(MUNDO, 2025, [(10.0, 1.0), (60.0, DIARIO), (99.9, 300.0)], recorte_geo="Mundo")
    dados.projetados.add((MUNDO, 2025))
    dados.adicionar(PIP, 2024, [(10.0, 1.0), (70.0, DIARIO)], recorte_geo="national", pais="BRA")
    dados.adicionar(PIP, 2024, [(10.0, DIARIO), (99.0, 400.0)], recorte_geo="national", pais="USA")
    return dados


def test_metadados() -> None:
    assert CAMADA.id == "mundo_bem_estar"
    assert CAMADA.entradas == ("renda_familiar_mensal", "pessoas_na_familia")
    assert CAMADA.datasets == (MUNDO, PIP)


def test_mundo_no_ano_observado_mais_recente_e_curvas_nacionais() -> None:
    rc = CAMADA.calcular(PERFIL, Filtros(), _dados())
    assert rc.disponivel
    assert rc.avisos == (BIN,)
    mundo, brasil, eua = rc.resultados
    assert (mundo.rotulo, brasil.rotulo, eua.rotulo) == ("mundo", "Brasil", "Estados Unidos")
    assert mundo.ano == 2024  # 2025 é projeção
    assert mundo.valor_usado == pytest.approx(DIARIO)
    assert mundo.resultado.percentil == pytest.approx(50.0)
    assert brasil.resultado.percentil == pytest.approx(70.0)
    assert eua.resultado.percentil == pytest.approx(10.0)
    assert mundo.conversoes == (
        "renda familiar dividida por 3 pessoas",
        "deflacionado de 10/2026 para a média de 2021 pelo IPCA (fator 0,4800)",
        "convertido em US$ PPC de 2021 por dia: vezes 12, dividido por 365 e pela PPC de 2021 do Brasil "
        "(2,5000 R$ por US$ PPC)",
    )
    assert brasil.conversoes == mundo.conversoes == eua.conversoes
    assert all(i.fonte is not None for i in rc.resultados)


def test_ano_projetado_escolhido_no_filtro_gera_aviso() -> None:
    rc = CAMADA.calcular(PERFIL, Filtros(ano=2025), _dados())
    assert rc.avisos == (BIN, "o mundo em 2025 é projeção do Banco Mundial, não observação")
    mundo, brasil, eua = rc.resultados
    assert mundo.ano == 2025 and mundo.resultado.percentil == pytest.approx(60.0)
    assert brasil.resultado.motivo == eua.resultado.motivo == "sem dados de 2025 para este recorte"


def test_ano_observado_no_filtro_nao_gera_aviso() -> None:
    rc = CAMADA.calcular(PERFIL, Filtros(ano=2024), _dados())
    assert rc.avisos == (BIN,)
    assert rc.resultados[0].ano == 2024


def test_sem_ano_observado_do_mundo() -> None:
    dados = _dados()
    dados.projetados.add((MUNDO, 2024))
    mundo, brasil, _ = CAMADA.calcular(PERFIL, Filtros(), dados).resultados
    assert mundo.resultado.motivo == "sem ano observado do mundo"
    assert brasil.resultado.disponivel


def test_ano_sem_dados_do_mundo() -> None:
    rc = CAMADA.calcular(PERFIL, Filtros(ano=1990), _dados())
    assert not rc.disponivel
    assert rc.motivo == "sem dados de 1990 para este recorte"


def test_sem_ppc_de_2021() -> None:
    dados = _dados()
    del dados.ppcs[("BRA", 2021)]
    rc = CAMADA.calcular(PERFIL, Filtros(), dados)
    assert not rc.disponivel
    assert rc.motivo == "PPC de 2021 do Brasil indisponível"
    assert len(rc.resultados) == 3


# --- release real: R$ 10.000/mês de renda familiar com 3 pessoas em 10/2026 -----------------


def test_release_real(release: Release) -> None:
    perfil = Perfil(renda_familiar_mensal=10000.0, pessoas_na_familia=3)
    rc = CAMADA.calcular(perfil, Filtros(data_referencia=(2026, 10)), release)
    assert rc.avisos == (BIN,)
    mundo, brasil, eua = rc.resultados
    # 3.333,33 * 5827,731/7706,515 (IPCA médio de 2021 / out/2026) * 12 / 365 / 2,4499 (PPC de 2021)
    assert mundo.valor_usado == pytest.approx(33.82725107224548, rel=1e-12)
    assert mundo.ano == 2024  # 2025 e 2026 são nowcast
    # cada valor de mundo_cdf é o limiar em p (ver docs/verificacoes/mundo_1000bin.md)
    assert mundo.resultado.percentil == pytest.approx(82.75647700919428, rel=1e-12)
    assert brasil.ano == 2024 and brasil.resultado.percentil == pytest.approx(79.50698148926014, rel=1e-12)
    assert eua.ano == 2024 and eua.resultado.percentil == pytest.approx(16.88310987863939, rel=1e-12)


# --- portão: cada valor de mundo_cdf é o limiar exato do seu percentil (sem deslocamento) -------------


@pytest.mark.parametrize("k", [500, 900, 990])
def test_limiar_do_parquet_volta_exatamente_ao_seu_percentil(release: Release, k: int) -> None:
    """No ano observado mais recente, percentil(v_k) == k/10 exatamente, com v_k lido do parquet."""
    ano = max(a for a in release.anos(MUNDO, recorte_geo="Mundo") if not release.projecao(MUNDO, a))
    linhas = pq.read_table(
        release.pasta / "mundo_cdf.parquet", filters=[("ano", "=", ano)], columns=["percentil", "valor"]
    ).to_pylist()
    (v_k,) = [linha["valor"] for linha in linhas if round(linha["percentil"] * 10) == k]
    d = release.distribuicao(MUNDO, ano=ano, recorte_geo="Mundo")
    assert d is not None
    resultado = percentil(v_k, d)
    assert resultado.percentil == k / 10
    assert resultado.faixa == (k / 10, k / 10)
