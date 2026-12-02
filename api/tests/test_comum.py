"""Helpers puros comuns às camadas: deflação, UF, faixa etária, montagem de itens e do resultado."""

import pytest

from app.engine.camadas._comum import (
    Indisponivel,
    buscar,
    concluir,
    faixa_pnadc,
    para_dezembro,
    para_media_anual,
    posicionar,
    referencia,
    resolver_uf,
    tentar,
)
from app.engine.tipos import Camada, Filtros, ItemResultado, Resultado
from tests.fakes import FakeDados, fonte


def test_referencia_padrao_e_o_ipca_mais_recente() -> None:
    assert referencia(Filtros(), FakeDados()) == (2026, 10, 1000.0)


def test_referencia_informada() -> None:
    assert referencia(Filtros(data_referencia=(2021, 12)), FakeDados()) == (2021, 12, 500.0)


def test_referencia_sem_ipca_no_mes() -> None:
    with pytest.raises(Indisponivel, match=r"IPCA de 03/2020 indisponível"):
        referencia(Filtros(data_referencia=(2020, 3)), FakeDados())


def test_para_media_anual() -> None:
    valor, frase = para_media_anual(100.0, 2025, Filtros(), FakeDados())
    assert valor == pytest.approx(80.0)
    assert frase == "deflacionado de 10/2026 para a média de 2025 pelo IPCA (fator 0,8000)"


def test_para_media_anual_a_partir_de_data_informada() -> None:
    valor, frase = para_media_anual(100.0, 2025, Filtros(data_referencia=(2025, 6)), FakeDados())
    assert valor == 100.0
    assert frase == "deflacionado de 06/2025 para a média de 2025 pelo IPCA (fator 1,0000)"


def test_para_media_anual_sem_indice_do_ano() -> None:
    with pytest.raises(Indisponivel, match="IPCA médio de 2019 indisponível"):
        para_media_anual(100.0, 2019, Filtros(), FakeDados())


def test_para_dezembro() -> None:
    valor, frase = para_dezembro(100.0, 2021, Filtros(), FakeDados())
    assert valor == pytest.approx(50.0)
    assert frase == "deflacionado de 10/2026 para 12/2021 pelo IPCA (fator 0,5000)"


def test_para_dezembro_sem_indice() -> None:
    with pytest.raises(Indisponivel, match=r"IPCA de 12/2019 indisponível"):
        para_dezembro(100.0, 2019, Filtros(), FakeDados())


def test_resolver_uf() -> None:
    assert resolver_uf("BA", FakeDados()) == ("29", "Bahia")
    with pytest.raises(Indisponivel, match="UF informada não existe"):
        resolver_uf("XX", FakeDados())


@pytest.mark.parametrize(
    ("idade", "faixa"),
    [(0, "0-17"), (17, "0-17"), (18, "18-24"), (24, "18-24"), (25, "25-34"), (34, "25-34"),
     (35, "35-44"), (44, "35-44"), (45, "45-54"), (54, "45-54"), (55, "55-64"), (64, "55-64"),
     (65, "65+"), (120, "65+")],
)  # fmt: skip
def test_faixa_pnadc_domiciliar(idade: int, faixa: str) -> None:
    assert faixa_pnadc(idade, pessoal=False) == faixa


def test_faixa_pnadc_pessoal() -> None:
    assert faixa_pnadc(14, pessoal=True) == "14-17"
    assert faixa_pnadc(17, pessoal=True) == "14-17"
    assert faixa_pnadc(18, pessoal=True) == "18-24"
    with pytest.raises(Indisponivel, match="renda pessoal só é medida a partir de 14 anos"):
        faixa_pnadc(13, pessoal=True)


def test_buscar() -> None:
    dados = FakeDados()
    d = dados.adicionar("D", 2025, [(50.0, 100.0)])
    assert buscar(dados, "D", Filtros()) is d
    with pytest.raises(Indisponivel, match="sem dados de 2019 para este recorte"):
        buscar(dados, "D", Filtros(ano=2019))
    with pytest.raises(Indisponivel, match=r"^sem dados para este recorte$"):
        buscar(dados, "D", Filtros(), recorte_geo="Bahia")


def test_posicionar_deflaciona_para_a_media_do_ano_da_distribuicao() -> None:
    dados = FakeDados()
    d = dados.adicionar("D", 2025, [(50.0, 80.0), (90.0, 200.0)])
    item = posicionar("Brasil", 100.0, d, Filtros(), dados, conversoes=("antes",))
    assert item.rotulo == "Brasil"
    assert item.valor_usado == pytest.approx(80.0)
    assert item.resultado.percentil == pytest.approx(50.0)
    assert (item.fonte, item.ano, item.moeda, item.base_preco) == (d.fonte, 2025, "BRL", "precos_2025")
    assert item.conversoes == (
        "antes",
        "deflacionado de 10/2026 para a média de 2025 pelo IPCA (fator 0,8000)",
    )


def test_posicionar_estoque_deflaciona_para_dezembro() -> None:
    dados = FakeDados()
    d = dados.adicionar("D", 2021, [(50.0, 50.0), (90.0, 200.0)])
    item = posicionar("x", 100.0, d, Filtros(), dados, estoque=True)
    assert item.valor_usado == pytest.approx(50.0)
    assert item.conversoes == ("deflacionado de 10/2026 para 12/2021 pelo IPCA (fator 0,5000)",)


def test_tentar_converte_indisponivel_em_item() -> None:
    def falha() -> ItemResultado:
        raise Indisponivel("motivo x")

    item = tentar("UF", falha)
    assert item == ItemResultado(
        "UF", None, Resultado(disponivel=False, motivo="motivo x"), None, None, None, None
    )


def test_tentar_nao_engole_outras_excecoes() -> None:
    def quebra() -> ItemResultado:
        raise KeyError("x")

    with pytest.raises(KeyError):
        tentar("UF", quebra)


def _camada() -> Camada:
    return Camada("c", "T", "u", "un", (), (), lambda p, f, d: None)  # type: ignore[arg-type,return-value]


def _item(disponivel: bool, motivo: str | None = None) -> ItemResultado:
    r = Resultado(disponivel=disponivel, motivo=motivo)
    return ItemResultado("i", None, r, fonte("D", 2025) if disponivel else None, None, None, None)


def test_concluir_disponivel_se_algum_item_estiver() -> None:
    itens = (_item(True), _item(False, "m"))
    rc = concluir(_camada(), itens, ("aviso",))
    assert (rc.camada, rc.titulo, rc.universo, rc.unidade) == ("c", "T", "u", "un")
    assert rc.resultados == itens
    assert rc.disponivel
    assert rc.motivo is None
    assert rc.avisos == ("aviso",)


def test_concluir_indisponivel_junta_motivos_sem_repetir() -> None:
    rc = concluir(_camada(), (_item(False, "a"), _item(False, "b"), _item(False, "a")))
    assert not rc.disponivel
    assert rc.motivo == "a; b"
    assert rc.avisos == ()
