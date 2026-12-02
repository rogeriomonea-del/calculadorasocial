"""Helpers puros comuns às camadas: deflação, UF, faixa etária, montagem de itens e do resultado."""

import pytest

from app.engine.camadas._comum import (
    Indisponivel,
    aviso_base_dolar,
    aviso_modo,
    buscar,
    concluir,
    faixa_pnadc,
    faixa_scf,
    montar,
    para_dezembro,
    para_dolar,
    para_media_anual,
    posicionar,
    referencia,
    resolver_uf,
    tentar,
)
from app.engine.tipos import Camada, Distribuicao, Filtros, ItemResultado, Resultado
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


def test_posicionar_deflaciona_para_o_ano_citado_na_base_de_preco() -> None:
    # dado de 2021 publicado a preços médios de 2025: deflaciona para a média de 2025, não a de 2021
    dados = FakeDados()
    d = dados.adicionar("D", 2021, [(50.0, 80.0), (90.0, 200.0)], base_preco="precos_medios_2025")
    item = posicionar("Brasil", 100.0, d, Filtros(), dados)
    assert item.valor_usado == pytest.approx(80.0)
    assert item.conversoes == ("deflacionado de 10/2026 para a média de 2025 pelo IPCA (fator 0,8000)",)
    assert item.ano == 2021


def test_posicionar_estoque_deflaciona_para_dezembro_do_ano_da_base() -> None:
    dados = FakeDados()
    d = dados.adicionar("D", 2025, [(50.0, 50.0), (90.0, 200.0)], base_preco="corrente_2021")
    item = posicionar("x", 100.0, d, Filtros(), dados, estoque=True)
    assert item.conversoes == ("deflacionado de 10/2026 para 12/2021 pelo IPCA (fator 0,5000)",)


def test_posicionar_base_sem_ano_usa_o_ano_da_fonte() -> None:
    dados = FakeDados()
    d = dados.adicionar("D", 2025, [(50.0, 80.0)], base_preco="nominal")
    item = posicionar("x", 100.0, d, Filtros(), dados)
    assert item.conversoes == ("deflacionado de 10/2026 para a média de 2025 pelo IPCA (fator 0,8000)",)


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


# --- conversão para dólares (camadas dos EUA) ------------------------------------------------


def _usd(dados: FakeDados, base: str = "constante_2025") -> Distribuicao:
    """Distribuição em dólares do ano-base citado em base_preco."""
    return dados.adicionar("USD", 2024, [(50.0, 1.0)], base_preco=base, moeda="USD")


def test_para_dolar_por_ppc_usa_o_ano_base_dos_dolares_da_distribuicao() -> None:
    dados = FakeDados()
    valor, ano, conversoes = para_dolar(10000.0, _usd(dados), Filtros(), dados)
    assert ano == 2025
    assert valor == pytest.approx(10000.0 * 0.8 / 2.0)
    assert conversoes == (
        "deflacionado de 10/2026 para a média de 2025 pelo IPCA (fator 0,8000)",
        "convertido em US$ pela PPC de consumo privado de 2025 (2,0000 R$ por US$ internacional)",
    )


def test_para_dolar_nao_troca_o_ano_base_por_um_fator_mais_recente() -> None:
    dados = FakeDados()
    dados.ppcs[("BRA", 2026)] = 3.0
    dados.ipca_anual[2026] = 900.0
    d = _usd(dados)  # dólares de 2025
    valor, ano, _ = para_dolar(10000.0, d, Filtros(), dados)
    assert ano == 2025
    assert valor == pytest.approx(10000.0 * 0.8 / 2.0)
    assert aviso_base_dolar(d, ano) == ()


def test_para_dolar_sem_fator_do_ano_base_usa_o_ano_mais_proximo() -> None:
    dados = FakeDados()
    del dados.ppcs[("BRA", 2025)]
    dados.ppcs[("BRA", 2021)] = 2.5  # 2021 tem IPCA médio, mas está mais longe
    dados.ppcs[("BRA", 2024)] = 1.5
    d = _usd(dados)
    valor, ano, _ = para_dolar(10000.0, d, Filtros(), dados)
    assert ano == 2024
    assert valor == pytest.approx(10000.0 * 750.0 / 1000.0 / 1.5)
    assert len(aviso_base_dolar(d, ano)) == 1


def test_para_dolar_empate_de_distancia_fica_com_o_ano_anterior() -> None:
    dados = FakeDados()
    del dados.ppcs[("BRA", 2025)]
    dados.ppcs[("BRA", 2024)] = 1.5
    dados.ppcs[("BRA", 2026)] = 3.0
    dados.ipca_anual[2026] = 900.0
    _, ano, _ = para_dolar(100.0, _usd(dados), Filtros(), dados)
    assert ano == 2024


def test_para_dolar_pula_ano_com_ppc_mas_sem_ipca_medio() -> None:
    dados = FakeDados()
    del dados.ipca_anual[2025]  # ano-base com PPC mas sem IPCA médio
    dados.ppcs[("BRA", 2024)] = 1.5
    _, ano, _ = para_dolar(100.0, _usd(dados), Filtros(), dados)
    assert ano == 2024


def test_para_dolar_sem_ano_na_base_usa_o_mais_recente_com_fator() -> None:
    dados = FakeDados()
    dados.ppcs[("BRA", 2024)] = 1.5
    d = _usd(dados, base="nominal")
    _, ano, _ = para_dolar(100.0, d, Filtros(), dados)
    assert ano == 2025
    assert len(aviso_base_dolar(d, ano)) == 1


def test_para_dolar_por_cambio_usa_a_ptax_media_do_ano_base() -> None:
    dados = FakeDados()
    valor, ano, conversoes = para_dolar(10000.0, _usd(dados), Filtros(conversao_eua="cambio"), dados)
    assert ano == 2025
    assert valor == pytest.approx(10000.0 * 0.8 / 5.0)
    assert conversoes[-1] == "convertido em US$ pela PTAX média de 2025 (5,0000 R$ por US$)"


def test_para_dolar_por_cambio_nao_depende_da_ppc() -> None:
    dados = FakeDados()
    dados.ppcs.clear()
    del dados.cambios[2025]
    dados.cambios[2024] = 4.0  # sem PPC em 2024 também: o modo câmbio só olha PTAX e IPCA
    _, ano, conversoes = para_dolar(100.0, _usd(dados), Filtros(conversao_eua="cambio"), dados)
    assert ano == 2024
    assert conversoes[-1] == "convertido em US$ pela PTAX média de 2024 (4,0000 R$ por US$)"


def test_para_dolar_valor_negativo_e_convertido() -> None:
    dados = FakeDados()
    valor, _, _ = para_dolar(-10000.0, _usd(dados), Filtros(), dados)
    assert valor == pytest.approx(-4000.0)


def test_para_dolar_sem_ppc_recente() -> None:
    dados = FakeDados()
    dados.ppcs.clear()
    with pytest.raises(Indisponivel, match="PPC de consumo privado indisponível nos últimos 10 anos"):
        para_dolar(100.0, _usd(dados), Filtros(), dados)


def test_para_dolar_sem_cambio_recente() -> None:
    dados = FakeDados()
    dados.cambios.clear()
    with pytest.raises(Indisponivel, match="câmbio médio indisponível nos últimos 10 anos"):
        para_dolar(100.0, _usd(dados), Filtros(conversao_eua="cambio"), dados)


def test_aviso_modo() -> None:
    assert aviso_modo(Filtros()) == "conversão para US$ pela PPC de consumo privado"
    assert aviso_modo(Filtros(conversao_eua="cambio")) == "conversão para US$ pelo câmbio (PTAX média anual)"


def test_aviso_base_dolar() -> None:
    dados = FakeDados()
    d2025 = dados.adicionar("X", 2024, [(50.0, 1.0)], base_preco="constante_2025_C-CPI-U", moeda="USD")
    assert aviso_base_dolar(d2025, 2025) == ()
    assert aviso_base_dolar(d2025, 2024) == (
        "valores convertidos em US$ de 2024 e comparados a uma distribuição em constante_2025_C-CPI-U, "
        "sem ajuste pela inflação americana",
    )
    sem_ano = dados.adicionar("Y", 2024, [(50.0, 1.0)], base_preco="nominal", moeda="USD")
    assert len(aviso_base_dolar(sem_ano, 2025)) == 1


@pytest.mark.parametrize(
    ("idade", "faixa"),
    [(0, "<35"), (34, "<35"), (35, "35-44"), (44, "35-44"), (45, "45-54"), (54, "45-54"), (55, "55-64"),
     (64, "55-64"), (65, "65-74"), (74, "65-74"), (75, "75+"), (120, "75+")],
)  # fmt: skip
def test_faixa_scf(idade: int, faixa: str) -> None:
    assert faixa_scf(idade) == faixa


def test_montar_posiciona_sem_deflacionar() -> None:
    dados = FakeDados()
    d = dados.adicionar("X", 2025, [(50.0, 100.0), (90.0, 200.0)], base_preco="constante_2025", moeda="USD")
    item = montar("EUA", 100.0, d, ("c1",))
    assert item == ItemResultado(
        rotulo="EUA",
        valor_usado=100.0,
        resultado=item.resultado,
        fonte=d.fonte,
        ano=2025,
        moeda="USD",
        base_preco="constante_2025",
        conversoes=("c1",),
    )
    assert item.resultado.percentil == 50.0


def test_fator_de_moeda_usa_o_ano_base_e_cai_para_o_mais_proximo_sem_exigir_ipca() -> None:
    from app.engine.camadas._comum import fator_de_moeda

    dados = FakeDados(ppcs={("BRA", 2020): 2.0, ("BRA", 2023): 2.5}, cambios={2023: 5.0})
    assert fator_de_moeda(2023, "ppc", dados)[:2] == (2023, 2.5)
    assert fator_de_moeda(2022, "ppc", dados)[:2] == (2023, 2.5)  # 1 ano de distância
    assert fator_de_moeda(2021, "ppc", dados)[:2] == (2020, 2.0)  # 2020 é o único a 1 ano
    assert fator_de_moeda(2023, "cambio", dados)[:2] == (2023, 5.0)
    _, _, frase = fator_de_moeda(2023, "ppc", dados)
    assert "PPC de consumo privado de 2023" in frase and "2,5000" in frase
    with pytest.raises(Indisponivel):
        fator_de_moeda(1990, "cambio", FakeDados(cambios={}))


def test_converter_limiares_divide_para_dolar_e_multiplica_para_real() -> None:
    from app.engine.conversoes import converter_limiares

    limiares = ((10.0, 100.0), (50.0, 250.0))
    assert converter_limiares(limiares, 2.5, para_dolar=True) == ((10.0, 40.0), (50.0, 100.0))
    assert converter_limiares(limiares, 2.0, para_dolar=False) == ((10.0, 200.0), (50.0, 500.0))
    with pytest.raises(ValueError):
        converter_limiares(limiares, 0.0, para_dolar=True)
