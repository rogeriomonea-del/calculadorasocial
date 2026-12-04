"""Perfil e Filtros (pydantic v2): validação com mensagens em português; tipos de resultado de camada."""

import math

import pytest
from pydantic import ValidationError

from app.engine.tipos import Camada, Filtros, ItemResultado, Perfil, Resultado, ResultadoCamada
from tests.apoio import FONTE


def test_perfil_vazio_tem_todos_os_campos_none() -> None:
    p = Perfil()
    assert all(getattr(p, campo) is None for campo in Perfil.model_fields)
    assert set(Perfil.model_fields) == {
        "renda_pessoal_mensal",
        "renda_familiar_mensal",
        "pessoas_na_familia",
        "idade",
        "sexo",
        "uf",
        "escolaridade",
        "bens",
        "dividas",
        "investimentos",
    }


def test_perfil_completo_e_imutavel() -> None:
    p = Perfil(
        renda_pessoal_mensal=3000,
        renda_familiar_mensal=6000.5,
        pessoas_na_familia=3,
        idade=30,
        sexo="feminino",
        uf="BA",
        escolaridade="superior completo",
        bens=0,
        dividas=0,
    )
    assert p.renda_pessoal_mensal == 3000.0
    with pytest.raises(ValidationError):
        p.idade = 31  # type: ignore[misc]


@pytest.mark.parametrize("campo", ["renda_pessoal_mensal", "renda_familiar_mensal", "bens", "dividas"])
def test_valores_monetarios_negativos_sao_recusados_em_portugues(campo: str) -> None:
    with pytest.raises(ValidationError, match="não pode ser negativo"):
        Perfil(**{campo: -0.01})


@pytest.mark.parametrize("valor", [math.inf, math.nan])
def test_valores_monetarios_nao_finitos_sao_recusados(valor: float) -> None:
    with pytest.raises(ValidationError, match="deve ser um número finito"):
        Perfil(bens=valor)


def test_pessoas_na_familia_minimo_um() -> None:
    assert Perfil(pessoas_na_familia=1).pessoas_na_familia == 1
    with pytest.raises(ValidationError, match="pelo menos 1"):
        Perfil(pessoas_na_familia=0)


@pytest.mark.parametrize("idade", [-1, 121])
def test_idade_fora_de_0_a_120(idade: int) -> None:
    with pytest.raises(ValidationError, match="idade deve estar entre 0 e 120"):
        Perfil(idade=idade)


def test_idade_nos_extremos_aceita() -> None:
    assert Perfil(idade=0).idade == 0
    assert Perfil(idade=120).idade == 120


def test_sexo_invalido_em_portugues() -> None:
    with pytest.raises(ValidationError, match="sexo deve ser 'masculino' ou 'feminino'"):
        Perfil(sexo="outro")  # type: ignore[arg-type]


def test_filtros_padrao() -> None:
    f = Filtros()
    assert (f.ano, f.conceito_ir, f.conversao_eua, f.data_referencia) == (None, "RB4", "ppc", None)


@pytest.mark.parametrize("conceito", ["RTB", "RB1", "RB4", "RB10"])
def test_conceitos_ir_validos(conceito: str) -> None:
    assert Filtros(conceito_ir=conceito).conceito_ir == conceito


@pytest.mark.parametrize("conceito", ["RB0", "RB11", "rb4", "X"])
def test_conceito_ir_invalido_em_portugues(conceito: str) -> None:
    with pytest.raises(ValidationError, match="conceito_ir deve ser RTB ou RB1 a RB10"):
        Filtros(conceito_ir=conceito)


def test_conversao_eua_invalida_em_portugues() -> None:
    assert Filtros(conversao_eua="cambio").conversao_eua == "cambio"
    with pytest.raises(ValidationError, match="conversao_eua deve ser 'ppc' ou 'cambio'"):
        Filtros(conversao_eua="ouro")  # type: ignore[arg-type]


@pytest.mark.parametrize("mes", [0, 13])
def test_data_referencia_com_mes_invalido(mes: int) -> None:
    with pytest.raises(ValidationError, match="mês de data_referencia deve estar entre 1 e 12"):
        Filtros(data_referencia=(2025, mes))


def test_data_referencia_valida() -> None:
    assert Filtros(data_referencia=(2021, 12)).data_referencia == (2021, 12)


def test_tipos_de_resultado_de_camada() -> None:
    item = ItemResultado(
        rotulo="Brasil",
        valor_usado=100.0,
        resultado=Resultado(disponivel=True, percentil=50.0, faixa=(50.0, 50.0)),
        fonte=FONTE,
        ano=2024,
        moeda="BRL",
        base_preco="2024",
        conversoes=("deflacionado",),
    )
    rc = ResultadoCamada(
        camada="x",
        titulo="X",
        universo="u",
        unidade="un",
        resultados=(item,),
        disponivel=True,
        motivo=None,
        avisos=(),
    )
    c = Camada(
        id="x", titulo="X", universo="u", unidade="un", entradas=("idade",), datasets=("D",),
        calcular=lambda perfil, filtros, dados: rc,
    )  # fmt: skip
    assert c.calcular(Perfil(), Filtros(), None) is rc  # type: ignore[arg-type]
    vazio = ItemResultado("UF", None, Resultado(disponivel=False, motivo="m"), None, None, None, None)
    assert vazio.conversoes == ()
