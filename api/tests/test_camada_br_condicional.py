"""Camada br_condicional: PNADC 2025 por faixa etária, sexo e UF, só com a célula conjunta publicada."""

import pytest

from app.engine.camadas.br_condicional import CAMADA
from app.engine.tipos import Filtros, Perfil, Recorte
from app.services.release import Release
from tests.fakes import FakeDados

RDPC = "IBGE_PNADC_2025_RDPC"
PESSOAL = "IBGE_PNADC_2025_PESSOAL"
CELULAS = "pnadc_celulas"


def _dados(celulas: bool = True) -> FakeDados:
    dados = FakeDados()
    for ds, faixa in ((RDPC, "25-34"), (PESSOAL, "25-34"), (RDPC, "0-17")):
        dados.adicionar(ds, 2025, [(50.0, 800.0), (90.0, 2000.0)], recorte_geo="Bahia", faixa_idade=faixa,
                        sexo="feminino")  # fmt: skip
        if celulas:
            dados.celula(
                CELULAS, True, dataset_id=ds, recorte_geo="Bahia", faixa_idade=faixa, sexo="feminino"
            )
    # marginais que nunca podem ser combinadas
    for ds in (RDPC, PESSOAL):
        dados.adicionar(ds, 2025, [(50.0, 1.0)], recorte_geo="Bahia")
        dados.adicionar(ds, 2025, [(50.0, 1.0)], faixa_idade="25-34", sexo="feminino")
    return dados


def _perfil(**kw: object) -> Perfil:
    base: dict[str, object] = {
        "idade": 30, "sexo": "feminino", "uf": "BA", "renda_pessoal_mensal": 1000.0,
        "renda_familiar_mensal": 2000.0, "pessoas_na_familia": 2,
    }  # fmt: skip
    return Perfil.model_validate(base | kw)


def test_metadados() -> None:
    assert CAMADA.id == "br_condicional"
    assert CAMADA.entradas == ("idade", "sexo", "uf")
    assert CAMADA.recortaveis == ("idade", "sexo")  # o recorte dos filtros pode trazer faixa e sexo
    assert CAMADA.datasets == (RDPC, PESSOAL)


def test_celula_conjunta_disponivel() -> None:
    rc = CAMADA.calcular(_perfil(), Filtros(), _dados())
    assert rc.disponivel
    rdpc, pessoal = rc.resultados
    assert rdpc.rotulo == "renda domiciliar per capita — 25-34 anos, feminino, Bahia"
    assert rdpc.valor_usado == pytest.approx(800.0)
    assert rdpc.resultado.percentil == pytest.approx(50.0)
    assert rdpc.conversoes[0] == "renda familiar dividida por 2 pessoas"
    assert rdpc.fonte is not None
    assert rdpc.fonte.dataset_id == RDPC
    assert pessoal.rotulo == "renda pessoal — 25-34 anos, feminino, Bahia"
    assert pessoal.valor_usado == pytest.approx(800.0)
    assert pessoal.fonte is not None
    assert pessoal.fonte.dataset_id == PESSOAL


def test_sem_celula_indisponivel_com_o_motivo_da_celula_e_sem_marginais() -> None:
    dados = _dados(celulas=False)
    for ds in (RDPC, PESSOAL):
        dados.celula(CELULAS, False, "amostra insuficiente", dataset_id=ds, recorte_geo="Bahia",
                     faixa_idade="25-34", sexo="feminino")  # fmt: skip
    rc = CAMADA.calcular(_perfil(), Filtros(), dados)
    assert not rc.disponivel
    assert rc.motivo == "amostra insuficiente"
    for item in rc.resultados:
        assert not item.resultado.disponivel
        assert item.resultado.percentil is None
        assert item.resultado.motivo == "amostra insuficiente"
    assert dados.chamadas == []  # nenhuma distribuição (marginal ou não) foi sequer pedida


def test_celula_ausente_usa_o_motivo_padrao_da_tabela() -> None:
    rc = CAMADA.calcular(_perfil(), Filtros(), _dados(celulas=False))
    assert rc.motivo == "combinação sem dados na fonte"


def test_celula_indisponivel_sem_motivo_publicado() -> None:
    dados = _dados(celulas=False)
    dados.celula(
        CELULAS, False, None, dataset_id=RDPC, recorte_geo="Bahia", faixa_idade="25-34", sexo="feminino"
    )
    rdpc, _ = CAMADA.calcular(_perfil(), Filtros(), dados).resultados
    assert rdpc.resultado.motivo == "combinação sem dados na fonte"


def test_celula_disponivel_mas_sem_distribuicao() -> None:
    dados = _dados()
    dados.celula(CELULAS, True, dataset_id=RDPC, recorte_geo="Bahia", faixa_idade="35-44", sexo="feminino")
    rdpc, _ = CAMADA.calcular(_perfil(idade=40), Filtros(), dados).resultados
    assert rdpc.resultado.motivo == "sem dados para este recorte"


def test_menor_de_14_renda_pessoal_indisponivel() -> None:
    rc = CAMADA.calcular(_perfil(idade=10), Filtros(), _dados())
    rdpc, pessoal = rc.resultados
    assert rdpc.resultado.disponivel  # faixa 0-17 existe para a renda domiciliar
    assert rdpc.rotulo.startswith("renda domiciliar per capita — 0-17 anos")
    assert not pessoal.resultado.disponivel
    assert pessoal.resultado.motivo == "renda pessoal só é medida a partir de 14 anos"


def test_uf_inexistente() -> None:
    rc = CAMADA.calcular(_perfil(uf="XX"), Filtros(), _dados())
    assert not rc.disponivel
    assert rc.motivo == "UF informada não existe"


def test_rendas_ausentes() -> None:
    perfil = _perfil(renda_pessoal_mensal=None, renda_familiar_mensal=None, pessoas_na_familia=None)
    rc = CAMADA.calcular(perfil, Filtros(), _dados())
    assert not rc.disponivel
    assert rc.motivo == (
        "preencha renda familiar mensal e pessoas na família para ver isto; "
        "preencha renda pessoal mensal para ver isto"
    )


def test_release_real(release: Release) -> None:
    rc = CAMADA.calcular(
        _perfil(renda_pessoal_mensal=3000.0, renda_familiar_mensal=6000.0), Filtros(), release
    )
    assert rc.disponivel
    for item, ds in zip(rc.resultados, (RDPC, PESSOAL), strict=True):
        assert item.resultado.percentil is not None
        assert 50.0 < item.resultado.percentil < 99.0
        assert item.fonte is not None
        assert item.fonte.dataset_id == ds
        assert (item.ano, item.moeda, item.base_preco) == (2025, "BRL", "precos_medios_2025")


def test_release_real_menor_de_14(release: Release) -> None:
    _, pessoal = CAMADA.calcular(_perfil(idade=13), Filtros(), release).resultados
    assert not pessoal.resultado.disponivel
    assert pessoal.resultado.motivo == "renda pessoal só é medida a partir de 14 anos"


def _com_celula(dados: FakeDados, faixa: str, sexo: str) -> FakeDados:
    for ds in (RDPC, PESSOAL):
        dados.adicionar(ds, 2025, [(50.0, 800.0), (90.0, 2000.0)], recorte_geo="Bahia", faixa_idade=faixa,
                        sexo=sexo)  # fmt: skip
        dados.celula(CELULAS, True, dataset_id=ds, recorte_geo="Bahia", faixa_idade=faixa, sexo=sexo)
    return dados


def test_recorte_ambos_os_sexos_usa_a_celula_total() -> None:
    dados = _com_celula(_dados(), "25-34", "total")
    filtros = Filtros(recorte=Recorte(sexo="total"))
    rdpc, pessoal = CAMADA.calcular(_perfil(), filtros, dados).resultados
    assert rdpc.rotulo == "renda domiciliar per capita — 25-34 anos, ambos os sexos, Bahia"
    assert pessoal.rotulo == "renda pessoal — 25-34 anos, ambos os sexos, Bahia"
    assert rdpc.resultado.percentil == pytest.approx(50.0)
    assert all(c["sexo"] == "total" for c in dados.chamadas)


def test_recorte_de_sexo_dispensa_o_sexo_do_perfil() -> None:
    dados = _com_celula(_dados(), "25-34", "total")
    rc = CAMADA.calcular(_perfil(sexo=None), Filtros(recorte=Recorte(sexo="total")), dados)
    assert rc.disponivel


def test_recorte_de_sexo_troca_o_do_perfil() -> None:
    dados = _com_celula(_dados(), "25-34", "masculino")
    rdpc, _ = CAMADA.calcular(_perfil(), Filtros(recorte=Recorte(sexo="masculino")), dados).resultados
    assert rdpc.rotulo == "renda domiciliar per capita — 25-34 anos, masculino, Bahia"


def test_sem_sexo_no_perfil_nem_no_recorte() -> None:
    rc = CAMADA.calcular(_perfil(sexo=None), Filtros(), _dados())
    assert not rc.disponivel
    assert rc.motivo == "preencha sexo para ver isto"


def test_recorte_de_faixa_etaria_direto() -> None:
    dados = _com_celula(_dados(), "45-54", "feminino")
    filtros = Filtros(recorte=Recorte(faixa_etaria="45-54"))
    rdpc, pessoal = CAMADA.calcular(_perfil(idade=30), filtros, dados).resultados
    assert rdpc.rotulo == "renda domiciliar per capita — 45-54 anos, feminino, Bahia"
    assert pessoal.rotulo == "renda pessoal — 45-54 anos, feminino, Bahia"


def test_recorte_de_faixa_dispensa_a_idade() -> None:
    dados = _com_celula(_dados(), "45-54", "feminino")
    rc = CAMADA.calcular(_perfil(idade=None), Filtros(recorte=Recorte(faixa_etaria="45-54")), dados)
    assert rc.disponivel


def test_sem_idade_no_perfil_nem_no_recorte() -> None:
    rc = CAMADA.calcular(_perfil(idade=None), Filtros(), _dados())
    assert not rc.disponivel
    assert rc.motivo == "preencha idade para ver isto"


def test_recorte_de_faixa_que_a_fonte_nao_tem_fica_indisponivel() -> None:
    # 0-17 só existe na renda domiciliar per capita; a renda pessoal começa em 14-17
    rc = CAMADA.calcular(_perfil(), Filtros(recorte=Recorte(faixa_etaria="0-17")), _dados())
    rdpc, pessoal = rc.resultados
    assert rdpc.resultado.disponivel
    assert not pessoal.resultado.disponivel
    assert pessoal.resultado.motivo == "combinação sem dados na fonte"


def test_release_real_ambos_os_sexos(release: Release) -> None:
    filtros = Filtros(recorte=Recorte(sexo="total", faixa_etaria="35-44"))
    rc = CAMADA.calcular(_perfil(uf="SP", sexo=None, idade=None), filtros, release)
    rdpc, pessoal = rc.resultados
    assert rdpc.rotulo == "renda domiciliar per capita — 35-44 anos, ambos os sexos, São Paulo"
    for item in (rdpc, pessoal):
        assert item.resultado.percentil is not None
        assert item.populacao is not None and item.populacao.n_amostra is not None
