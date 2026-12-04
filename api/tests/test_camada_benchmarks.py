"""Camada benchmarks: médias e medianas de referência, nunca percentil."""

import pytest

from app.engine.camadas.benchmarks import CAMADA
from app.engine.tipos import Filtros, Perfil
from app.services.release import Release
from tests.fakes import FakeDados

GN = "RFB_GN_AC2024_TAB3"
SPE = "SPE_2025_COMB_2023"
VARIAVEIS = ("rendimento_total", "bens_e_direitos", "dividas_e_onus")
PERFIL = Perfil(idade=35, sexo="feminino", uf="BA")
PUBLICADO_2024 = ("valor publicado pela fonte, em R$ correntes de 2024, sem deflação",)


def _dados(faixa: str = "31-40") -> FakeDados:
    dados = FakeDados()
    for i, geo in enumerate(("Brasil", "Bahia")):
        for j, variavel in enumerate(VARIAVEIS):
            dados.referencia(
                1000.0 * (i + 1) + j, dataset_id=GN, ano_ref="2024", recorte_geo=geo, faixa_idade=faixa,
                sexo="feminino", variavel=variavel, estatistica="media",
            )  # fmt: skip
    dados.referencia(
        17100.0, dataset_id=SPE, ano_ref="2023", recorte_geo="Brasil", faixa_idade="adultos", sexo="feminino",
        variavel="rendimento_anual", estatistica="mediana",
    )  # fmt: skip
    return dados


def test_metadados() -> None:
    assert CAMADA.id == "benchmarks"
    assert CAMADA.entradas == ("idade", "sexo")
    assert CAMADA.datasets == (GN, SPE)


def test_referencias_do_brasil_da_uf_e_da_spe_sem_percentil() -> None:
    rc = CAMADA.calcular(PERFIL, Filtros(), _dados())
    assert rc.disponivel
    assert [i.rotulo for i in rc.resultados] == [
        "média de rendimento total, Brasil, 31-40 anos, feminino (R$/ano)",
        "média de bens e direitos, Brasil, 31-40 anos, feminino (R$/ano)",
        "média de dívidas e ônus, Brasil, 31-40 anos, feminino (R$/ano)",
        "média de rendimento total, Bahia, 31-40 anos, feminino (R$/ano)",
        "média de bens e direitos, Bahia, 31-40 anos, feminino (R$/ano)",
        "média de dívidas e ônus, Bahia, 31-40 anos, feminino (R$/ano)",
        "mediana do rendimento anual dos adultos, Brasil, feminino (R$/ano)",
    ]
    assert [i.valor_usado for i in rc.resultados] == [1000.0, 1001.0, 1002.0, 2000.0, 2001.0, 2002.0, 17100.0]
    for item in rc.resultados:
        r = item.resultado
        assert r.disponivel and r.percentil is None and r.faixa is None and r.rotulo == "referência"
        assert item.fonte is not None and item.moeda == "BRL"
    primeiro, spe = rc.resultados[0], rc.resultados[-1]
    assert (primeiro.ano, primeiro.base_preco, primeiro.conversoes) == (2024, "corrente_2024", PUBLICADO_2024)
    assert (spe.ano, spe.base_preco) == (2023, "corrente_2023")
    assert spe.fonte is not None and spe.fonte.dataset_id == SPE


@pytest.mark.parametrize(
    ("idade", "faixa", "texto"),
    [(0, "0-18", "0-18 anos"), (18, "0-18", "0-18 anos"), (19, "19-30", "19-30 anos"),
     (30, "19-30", "19-30 anos"), (31, "31-40", "31-40 anos"), (80, "71-80", "71-80 anos"),
     (81, "81+", "81 anos ou mais")],
)  # fmt: skip
def test_faixa_dos_grandes_numeros(idade: int, faixa: str, texto: str) -> None:
    perfil = Perfil(idade=idade, sexo="feminino", uf="BA")
    item = CAMADA.calcular(perfil, Filtros(), _dados(faixa)).resultados[0]
    assert item.resultado.disponivel
    assert item.rotulo == f"média de rendimento total, Brasil, {texto}, feminino (R$/ano)"


def test_celula_suprimida_vira_indisponivel_com_motivo() -> None:
    dados = FakeDados()
    chave = {"ano_ref": "2024", "recorte_geo": "Brasil", "faixa_idade": "31-40", "sexo": "feminino"}
    dados.referencia(None, "contagem suprimida na fonte ('x')", dataset_id=GN, variavel="rendimento_total",
                     estatistica="media", **chave)  # fmt: skip
    dados.referencia(None, dataset_id=GN, variavel="bens_e_direitos", estatistica="media", **chave)
    total, bens, dividas, *_ = CAMADA.calcular(PERFIL, Filtros(), dados).resultados
    assert not total.resultado.disponivel and total.resultado.motivo == "contagem suprimida na fonte ('x')"
    assert total.rotulo == "média de rendimento total, Brasil, 31-40 anos, feminino"
    assert bens.resultado.motivo == "valor suprimido na fonte"
    assert dividas.resultado.motivo == "combinação sem dados na fonte"


def test_notas_da_fonte_viram_aviso_do_item() -> None:
    dados = FakeDados()
    chave = {"ano_ref": "2024", "recorte_geo": "Brasil", "faixa_idade": "31-40", "sexo": "feminino"}
    dados.referencia(
        5.0, "Brasil = soma das UFs", dataset_id=GN, variavel="rendimento_total", estatistica="media", **chave
    )
    item = CAMADA.calcular(PERFIL, Filtros(), dados).resultados[0]
    assert item.resultado.avisos == ("Brasil = soma das UFs",)


def test_mais_de_uma_referencia_casando_deixa_so_o_item_indisponivel() -> None:
    dados = _dados()
    # sem ano filtrado, 2023 e 2024 casam com a mesma chave (dados de dois anos no mesmo release)
    dados.referencia(
        9.0, dataset_id=GN, ano_ref="2023", recorte_geo="Brasil", faixa_idade="31-40", sexo="feminino",
        variavel="rendimento_total", estatistica="media",
    )  # fmt: skip
    rc = CAMADA.calcular(PERFIL, Filtros(), dados)
    assert rc.disponivel
    total, bens, *_ = rc.resultados
    assert not total.resultado.disponivel
    assert total.resultado.motivo == "referência ambígua"
    assert bens.resultado.disponivel


def test_sem_uf_ou_uf_inexistente() -> None:
    sem_uf = CAMADA.calcular(Perfil(idade=35, sexo="feminino"), Filtros(), _dados()).resultados
    assert len(sem_uf) == 5
    assert sem_uf[3].rotulo == "UF" and sem_uf[3].resultado.motivo == "preencha UF para ver isto"
    inexistente = CAMADA.calcular(Perfil(idade=35, sexo="feminino", uf="XX"), Filtros(), _dados()).resultados
    assert inexistente[3].resultado.motivo == "UF informada não existe"


def test_ano_filtrado() -> None:
    rc = CAMADA.calcular(PERFIL, Filtros(ano=2023), _dados())
    assert rc.disponivel
    assert rc.resultados[0].resultado.motivo == "sem dados de 2023 para este recorte"
    assert rc.resultados[-1].resultado.disponivel  # a SPE é de 2023


def test_nada_encontrado() -> None:
    rc = CAMADA.calcular(PERFIL, Filtros(), FakeDados())
    assert not rc.disponivel
    assert rc.motivo == "combinação sem dados na fonte"


# --- release real ---------------------------------------------------------------------------


def test_release_real(release: Release) -> None:
    rc = CAMADA.calcular(Perfil(idade=35, sexo="feminino", uf="SP"), Filtros(), release)
    assert len(rc.resultados) == 7
    assert all(i.resultado.disponivel and i.resultado.percentil is None for i in rc.resultados)
    brasil = rc.resultados[0]
    assert brasil.rotulo == "média de rendimento total, Brasil, 31-40 anos, feminino (R$/ano por declarante)"
    assert brasil.valor_usado == 104843.96188728928
    assert brasil.fonte is not None and brasil.fonte.localizacao.startswith("Tab3!")
    assert rc.resultados[3].rotulo.startswith("média de rendimento total, São Paulo, 31-40 anos")
    spe = rc.resultados[-1]
    assert spe.valor_usado == 17100.0
    assert spe.rotulo == "mediana do rendimento anual dos adultos, Brasil, feminino (R$/ano por adulto)"
