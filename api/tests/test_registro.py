"""Registro de camadas: registrar, camadas, calcular_todas (entradas ausentes e exceções)."""

import dataclasses
import logging

import pytest

from app.engine import registro
from app.engine.dados import Dados
from app.engine.registro import calcular_todas, camadas, registrar
from app.engine.tipos import Camada, Filtros, Perfil, Recorte, ResultadoCamada
from app.services.release import Release
from tests.fakes import FakeDados

CAMADAS = (
    "benchmarks",
    "br_condicional",
    "br_irpf",
    "br_patrimonio_fiscal",
    "br_populacao_pc",
    "br_populacao_pessoal",
    "eua_patrimonio",
    "eua_renda",
    "mundo_bem_estar",
)


@pytest.fixture
def registro_vazio(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(registro, "_REGISTRO", {})


def _camada(id_: str, entradas: tuple[str, ...] = (), erro: Exception | None = None) -> Camada:
    def calcular(perfil: Perfil, filtros: Filtros, dados: Dados) -> ResultadoCamada:
        if erro is not None:
            raise erro
        return ResultadoCamada(id_, "T", "u", "un", (), True, None, ())

    return Camada(id_, "T", "u", "un", entradas, ("D",), calcular)


@pytest.mark.usefixtures("registro_vazio")
def test_registrar_devolve_a_camada_e_camadas_saem_ordenadas_por_id() -> None:
    a, b = _camada("a"), _camada("b")
    assert registrar(b) is b
    registrar(a)
    assert camadas() == (a, b)  # ordem estável, independente da ordem de importação dos módulos


@pytest.mark.usefixtures("registro_vazio")
def test_registrar_id_repetido_falha() -> None:
    registrar(_camada("a"))
    with pytest.raises(ValueError, match="camada já registrada: a"):
        registrar(_camada("a"))


@pytest.mark.usefixtures("registro_vazio")
def test_entrada_ausente_vira_indisponivel_com_campo_legivel() -> None:
    registrar(_camada("a", ("renda_familiar_mensal", "pessoas_na_familia", "uf")))
    (r,) = calcular_todas(Perfil(pessoas_na_familia=2), Filtros(), FakeDados())
    assert not r.disponivel
    assert r.motivo == "preencha renda familiar mensal e UF para ver isto"
    assert (r.camada, r.titulo, r.universo, r.unidade, r.resultados) == ("a", "T", "u", "un", ())


@pytest.mark.usefixtures("registro_vazio")
def test_uma_entrada_ausente() -> None:
    registrar(_camada("a", ("bens",)))
    (r,) = calcular_todas(Perfil(), Filtros(), FakeDados())
    assert r.motivo == "preencha bens e direitos para ver isto"


@pytest.mark.usefixtures("registro_vazio")
def test_excecao_vira_indisponivel_sem_vazar_valores_e_nao_derruba_as_outras() -> None:
    registrar(_camada("quebra", ("renda_pessoal_mensal",), ValueError("valor 98765.43 inválido")))
    registrar(_camada("ok", ("renda_pessoal_mensal",)))
    ok, quebra = calcular_todas(Perfil(renda_pessoal_mensal=98765.43), Filtros(), FakeDados())  # por id
    assert not quebra.disponivel
    assert quebra.motivo == "erro interno na camada"
    assert "98765" not in repr(quebra)
    assert ok.disponivel


@pytest.mark.usefixtures("registro_vazio")
def test_excecao_e_registrada_no_log_so_com_id_e_tipo(caplog: pytest.LogCaptureFixture) -> None:
    registrar(_camada("quebra", ("renda_pessoal_mensal",), ValueError("valor 98765.43 inválido")))
    with caplog.at_level(logging.DEBUG, logger="app.engine"):
        calcular_todas(Perfil(renda_pessoal_mensal=98765.43), Filtros(), FakeDados())
    (log,) = caplog.records
    assert log.name == "app.engine"
    assert log.levelno == logging.ERROR
    assert "quebra" in log.getMessage() and "ValueError" in log.getMessage()
    assert log.exc_info is None  # sem traceback: ele traria a mensagem da exceção
    assert "98765" not in caplog.text
    assert "inválido" not in caplog.text


@pytest.mark.usefixtures("registro_vazio")
def test_campo_inexistente_no_perfil_e_erro_de_programacao() -> None:
    with pytest.raises(ValueError, match="entrada desconhecida em x: renda"):
        registrar(_camada("x", ("renda",)))


def test_camadas_iniciais_registradas_por_descoberta() -> None:
    assert tuple(c.id for c in camadas()) == CAMADAS


@pytest.mark.parametrize("real", [False, True])
def test_perfil_vazio_deixa_todas_indisponiveis_com_motivo_sem_excecao(real: bool, release: Release) -> None:
    resultados = calcular_todas(Perfil(), Filtros(), release if real else FakeDados())
    assert tuple(r.camada for r in resultados) == CAMADAS
    assert len(resultados) == 9
    for r in resultados:
        assert not r.disponivel
        assert r.motivo is not None
        assert r.motivo.startswith("preencha ")
        assert r.motivo.endswith(" para ver isto")


def test_perfil_completo_no_release_real(release: Release) -> None:
    perfil = Perfil(
        renda_pessoal_mensal=3000.0,
        renda_familiar_mensal=6000.0,
        pessoas_na_familia=3,
        idade=40,
        sexo="masculino",
        uf="PE",
        bens=250000.0,
        dividas=0.0,
    )
    resultados = calcular_todas(perfil, Filtros(), release)
    assert tuple(r.camada for r in resultados) == CAMADAS
    assert len(resultados) == 9
    for r in resultados:
        assert r.disponivel, (r.camada, r.motivo)
        for item in r.resultados:
            assert item.resultado.disponivel, (r.camada, item.rotulo, item.resultado.motivo)
            assert item.fonte is not None
            assert item.fonte.url.startswith("https://")
            assert item.conversoes


@pytest.mark.usefixtures("registro_vazio")
def test_recorte_dispensa_idade_e_sexo_so_nas_camadas_que_o_aceitam() -> None:
    aceita = dataclasses.replace(_camada("a", ("idade", "sexo", "uf")), recortaveis=("idade", "sexo"))
    registrar(aceita)
    registrar(_camada("b", ("idade", "sexo", "uf")))
    perfil = Perfil(uf="BA")
    a, b = calcular_todas(perfil, Filtros(recorte=Recorte(faixa_etaria="25-34", sexo="total")), FakeDados())
    assert a.disponivel
    assert b.motivo == "preencha idade e sexo para ver isto"
    # só a faixa no recorte: o sexo continua exigido do perfil
    (a, _) = calcular_todas(perfil, Filtros(recorte=Recorte(faixa_etaria="25-34")), FakeDados())
    assert a.motivo == "preencha sexo para ver isto"
