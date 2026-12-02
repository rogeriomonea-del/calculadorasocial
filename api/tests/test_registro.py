"""Registro de camadas: registrar, camadas, calcular_todas (entradas ausentes e exceções)."""

import pytest

from app.engine import registro
from app.engine.dados import Dados
from app.engine.registro import calcular_todas, camadas, registrar
from app.engine.tipos import Camada, Filtros, Perfil, ResultadoCamada
from tests.fakes import FakeDados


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
def test_registrar_devolve_a_camada_e_preserva_a_ordem() -> None:
    a, b = _camada("a"), _camada("b")
    assert registrar(a) is a
    registrar(b)
    assert camadas() == (a, b)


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
    quebra, ok = calcular_todas(Perfil(renda_pessoal_mensal=98765.43), Filtros(), FakeDados())
    assert not quebra.disponivel
    assert quebra.motivo == "erro interno na camada"
    assert "98765" not in repr(quebra)
    assert ok.disponivel


@pytest.mark.usefixtures("registro_vazio")
def test_campo_inexistente_no_perfil_e_erro_de_programacao() -> None:
    with pytest.raises(ValueError, match="entrada desconhecida em x: renda"):
        registrar(_camada("x", ("renda",)))
