from pathlib import Path

import pandas as pd
from hypothesis import given
from hypothesis import strategies as st

from calc_data import validate
from calc_data.fonte import Falha, Fonte
from calc_data.ouro import CASOS, CasoOuro
from calc_data.schema import gravar_distribuicao

from .conftest import linha, tabela


def _checagens(falhas: list[Falha]) -> set[str]:
    return {f.checagem for f in falhas}


# 1. chave_unica


def test_chave_unica_passa_sem_duplicata() -> None:
    t = tabela(linha(percentil_sup="50"), linha(percentil_sup="90"))
    assert validate.chave_unica(t) == []


def test_chave_unica_falha_com_duplicata() -> None:
    t = tabela(linha(valor="1"), linha(valor="2"))
    falhas = validate.chave_unica(t)
    assert len(falhas) == 1
    assert falhas[0].checagem == "chave_unica"
    assert "DS_TESTE" in falhas[0].chave


def test_chave_unica_distingue_pais_e_percentil_inf() -> None:
    t = tabela(
        linha(pais="BRA", recorte_geo="national"),
        linha(pais="USA", recorte_geo="national"),
        linha(percentil_inf="98", percentil_sup="100", outro_recorte="centil_rfb_100"),
        linha(percentil_inf="99.9", percentil_sup="100", outro_recorte="centil_rfb_100"),
    )
    assert validate.chave_unica(t) == []


def test_chave_unica_com_nulos_na_chave_ainda_detecta() -> None:
    t = tabela(linha(outro_recorte="NA"), linha(outro_recorte="NA"))
    assert len(validate.chave_unica(t)) == 1


# 2. limiares_nao_decrescentes


def test_limiares_decrescimo_falha() -> None:
    t = tabela(linha(percentil_sup="50", valor="100"), linha(percentil_sup="90", valor="99"))
    falhas = validate.limiares_nao_decrescentes(t)
    assert len(falhas) == 1
    assert falhas[0].checagem == "limiares_nao_decrescentes"


def test_limiares_empate_passa() -> None:
    t = tabela(linha(percentil_sup="50", valor="100"), linha(percentil_sup="90", valor="100"))
    assert validate.limiares_nao_decrescentes(t) == []


def test_limiares_ordena_por_percentil_e_nao_pela_ordem_das_linhas() -> None:
    t = tabela(linha(percentil_sup="90", valor="200"), linha(percentil_sup="50", valor="100"))
    assert validate.limiares_nao_decrescentes(t) == []


def test_limiares_ignora_maximos_rfb_100_110_120() -> None:
    t = tabela(
        linha(percentil_inf="98", percentil_sup="99", valor="1000", outro_recorte="centil_rfb_99"),
        linha(percentil_inf="99", percentil_sup="100", valor="5", outro_recorte="centil_rfb_100"),
        linha(percentil_inf="99", percentil_sup="99.1", valor="1100", outro_recorte="centil_rfb_101"),
        linha(percentil_inf="99.9", percentil_sup="100", valor="7", outro_recorte="centil_rfb_110"),
        linha(percentil_inf="99.99", percentil_sup="100", valor="9", outro_recorte="centil_rfb_120"),
    )
    assert validate.limiares_nao_decrescentes(t) == []


def test_limiares_series_separadas_por_pais() -> None:
    t = tabela(
        linha(pais="BRA", percentil_sup="50", valor="100"),
        linha(pais="USA", percentil_sup="90", valor="10"),
    )
    assert validate.limiares_nao_decrescentes(t) == []


def test_limiares_so_olha_limite_superior() -> None:
    t = tabela(
        linha(estatistica="media", percentil_sup="50", valor="100"),
        linha(estatistica="media", percentil_sup="90", valor="1"),
    )
    assert validate.limiares_nao_decrescentes(t) == []


@given(st.lists(st.integers(min_value=0, max_value=10**9), min_size=2, max_size=30))
def test_limiares_propriedade_ordenado_passa_e_inversao_falha(valores: list[int]) -> None:
    ordenados = sorted(valores)
    linhas = [linha(percentil_sup=str(i + 1), valor=str(v)) for i, v in enumerate(ordenados)]
    assert validate.limiares_nao_decrescentes(tabela(*linhas)) == []
    if ordenados[0] != ordenados[-1]:
        invertidos = [linha(percentil_sup=str(i + 1), valor=str(v)) for i, v in enumerate(ordenados[::-1])]
        assert validate.limiares_nao_decrescentes(tabela(*invertidos)) != []


# 3. valor_preenchido


def test_valor_nulo_em_limite_superior_falha() -> None:
    falhas = validate.valor_preenchido(tabela(linha(valor="NA")))
    assert _checagens(falhas) == {"valor_preenchido"}


def test_valor_nulo_em_estatistica_fora_da_lista_passa() -> None:
    assert validate.valor_preenchido(tabela(linha(estatistica="taxa_pct", valor="NA"))) == []


def test_valor_preenchido_passa() -> None:
    linhas = [linha(estatistica=e, valor="1") for e in ("limite_superior", "contagem", "soma", "media")]
    assert validate.valor_preenchido(tabela(*linhas)) == []


# 4. contagens_rfb


def _serie_rfb(
    dataset_id: str, base: int, *, c100: int | None = None, c110: int | None = None
) -> list[dict[str, str]]:
    """Série RFB de contagens coerente: 100 = soma de 101..110 e 110 = soma de 111..120.

    O centil 110 (P99,9-100) é ao mesmo tempo o último décimo do centil 100 e o total de 111..120.
    """
    linhas = []
    for c in range(1, 121):
        valor = base
        if c == 100:
            valor = c100 if c100 is not None else 19 * base
        elif c == 110:
            valor = c110 if c110 is not None else 10 * base
        linhas.append(
            linha(
                dataset_id=dataset_id,
                variavel="contribuintes",
                estatistica="contagem",
                moeda="PESSOAS",
                base_preco="NA",
                percentil_inf=str(c - 1),
                percentil_sup=str(c),
                outro_recorte=f"centil_rfb_{c}",
                valor=str(valor),
            )
        )
    return linhas


CONCEITOS_AC2024 = ("RTB", *(f"RB{i}" for i in range(1, 11)))


def _nacionais(base: int = 7, conceitos: tuple[str, ...] = CONCEITOS_AC2024) -> list[dict[str, str]]:
    return [x for c in conceitos for x in _serie_rfb(f"RFB_CENTIS_AC2024_{c}", base)]


def test_contagens_rfb_coerentes_com_os_11_conceitos_nacionais_passam() -> None:
    assert len(CONCEITOS_AC2024) == 11
    assert validate.contagens_rfb(tabela(*_nacionais())) == []


def test_contagens_rfb_com_10_conceitos_nacionais_falha() -> None:
    falhas = validate.contagens_rfb(tabela(*_nacionais(conceitos=CONCEITOS_AC2024[:-1])))
    assert _checagens(falhas) == {"contagens_rfb"}
    assert len(falhas) == 1
    assert "RB10" in falhas[0].detalhe


def test_contagens_rfb_conceito_nacional_a_mais_falha() -> None:
    falhas = validate.contagens_rfb(tabela(*_nacionais(conceitos=(*CONCEITOS_AC2024, "RB11"))))
    assert _checagens(falhas) == {"contagens_rfb"}
    assert any("RB11" in f.detalhe for f in falhas)


def test_contagens_rfb_sem_conceito_nacional_nao_exige_os_11() -> None:
    t = tabela(*_serie_rfb("RFB_BENS_CENTIS_T3", 7), *_serie_rfb("RFB_CENTIS_AC2024_RB4_UF", 3))
    assert validate.contagens_rfb(t) == []


def test_contagens_rfb_com_variavel_inesperada_falha() -> None:
    linhas = _nacionais() + [{**x, "variavel": "declarantes"} for x in _serie_rfb("RFB_BENS_CENTIS_T3", 7)]
    falhas = validate.contagens_rfb(tabela(*linhas))
    assert _checagens(falhas) == {"contagens_rfb"}
    assert len(falhas) == 1
    assert "RFB_BENS_CENTIS_T3" in falhas[0].chave
    assert "declarantes" in falhas[0].detalhe


def test_contagens_rfb_101_110_diferente_do_100_falha() -> None:
    falhas = validate.contagens_rfb(tabela(*_serie_rfb("RFB_CENTIS_AC2024_RB4", 7, c100=71)))
    assert _checagens(falhas) == {"contagens_rfb"}
    assert any("centil_rfb_100" in f.detalhe for f in falhas)


def test_contagens_rfb_111_120_diferente_do_110_falha() -> None:
    falhas = validate.contagens_rfb(tabela(*_serie_rfb("RFB_BENS_CENTIS_T3", 7, c110=69)))
    assert _checagens(falhas) == {"contagens_rfb"}
    assert any("centil_rfb_110" in f.detalhe for f in falhas)


def test_contagens_rfb_conceitos_nacionais_com_totais_diferentes_falham() -> None:
    t = tabela(*_nacionais(conceitos=CONCEITOS_AC2024[1:]), *_serie_rfb("RFB_CENTIS_AC2024_RTB", 8))
    falhas = validate.contagens_rfb(t)
    assert _checagens(falhas) == {"contagens_rfb"}
    assert any("RFB_CENTIS_AC2024_RTB" in f.detalhe for f in falhas)


def test_contagens_rfb_uf_fica_fora_da_comparacao_nacional() -> None:
    t = tabela(*_nacionais(), *_serie_rfb("RFB_CENTIS_AC2024_RB4_UF", 3))
    assert validate.contagens_rfb(t) == []


def test_contagens_ignora_fontes_nao_rfb() -> None:
    t = tabela(*_serie_rfb("OUTRA_FONTE", 7, c100=1))
    assert validate.contagens_rfb(t) == []


# 5. moeda_ano_coerentes


def test_moeda_unica_por_dataset_passa() -> None:
    t = tabela(
        linha(percentil_sup="50"),
        linha(percentil_sup="90"),
        linha(estatistica="contagem", moeda="PESSOAS", base_preco="NA"),
    )
    assert validate.moeda_ano_coerentes(t) == []


def test_duas_moedas_em_limite_superior_falha() -> None:
    t = tabela(linha(percentil_sup="50", moeda="BRL"), linha(percentil_sup="90", moeda="USD"))
    assert _checagens(validate.moeda_ano_coerentes(t)) == {"moeda_ano_coerentes"}


def test_base_preco_com_ano_diferente_do_ano_ref_falha() -> None:
    t = tabela(linha(ano_ref="2013", base_preco="precos_medios_2012"))
    assert _checagens(validate.moeda_ano_coerentes(t)) == {"moeda_ano_coerentes"}


def test_base_preco_do_ano_ref_passa() -> None:
    t = tabela(linha(ano_ref="2013", base_preco="precos_medios_2013"), linha(ano_ref="2024", base_preco="NA"))
    assert validate.moeda_ano_coerentes(t) == []


def test_bases_constantes_declaradas_passam() -> None:
    t = tabela(
        linha(dataset_id="C", ano_ref="1990", base_preco="constante_2025_C-CPI-U", moeda="USD"),
        linha(dataset_id="P", ano_ref="1990", base_preco="PPP_2021", moeda="USD_PPP2021"),
    )
    assert validate.moeda_ano_coerentes(t) == []


# 6. testes_ouro

CASO = CasoOuro("DS_TESTE", "BRA", "Brasil", 2024, "renda", 50.0, 100.0)


def test_ouro_casa_exatamente_uma_linha_passa() -> None:
    assert validate.testes_ouro(tabela(linha()), (CASO,)) == []


def test_ouro_valor_trocado_falha() -> None:
    falhas = validate.testes_ouro(tabela(linha(valor="100.01")), (CASO,))
    assert _checagens(falhas) == {"testes_ouro"}


def test_ouro_duas_linhas_casando_falha() -> None:
    t = tabela(linha(), linha(percentil_inf="10"))
    falhas = validate.testes_ouro(t, (CASO,))
    assert _checagens(falhas) == {"testes_ouro"}
    assert "2 linhas" in falhas[0].detalhe


def test_ouro_sem_linha_falha() -> None:
    falhas = validate.testes_ouro(tabela(linha(recorte_geo="São Paulo")), (CASO,))
    assert _checagens(falhas) == {"testes_ouro"}


def test_ouro_ignora_linhas_que_nao_sao_limite_superior() -> None:
    t = tabela(linha(), linha(estatistica="media", valor="5"))
    assert validate.testes_ouro(t, (CASO,)) == []


def test_ha_13_casos_ouro() -> None:
    assert len(CASOS) == 13
    assert len(set(CASOS)) == 13


# 7. rastreabilidade


def test_rastreabilidade_completa_passa() -> None:
    assert validate.rastreabilidade(tabela(linha())) == []


def test_rastreabilidade_com_campo_nulo_falha() -> None:
    for coluna in ("dataset_id", "orgao", "url", "localizacao"):
        falhas = validate.rastreabilidade(tabela(linha(**{coluna: "NA"})))
        assert _checagens(falhas) == {"rastreabilidade"}, coluna
        assert coluna in falhas[0].detalhe


# 8. vocabulario_sexo


def test_vocabulario_sexo_aceita_os_quatro_valores_e_nulo() -> None:
    sexos = ("total", "masculino", "feminino", "nao_declarado", "NA")
    t = tabela(*(linha(sexo=s, percentil_sup=i) for i, s in enumerate(sexos, 1)))
    assert validate.vocabulario_sexo(t) == []


def test_vocabulario_sexo_fora_do_conjunto_falha_por_valor() -> None:
    t = tabela(
        linha(sexo="homem", percentil_sup=1),
        linha(sexo="homem", percentil_sup=2),
        linha(sexo="Feminino", percentil_sup=3),
    )
    falhas = validate.vocabulario_sexo(t)
    assert [(f.checagem, f.chave) for f in falhas] == [
        ("vocabulario_sexo", "DS_TESTE|Feminino"),
        ("vocabulario_sexo", "DS_TESTE|homem"),
    ]
    assert "2 linha(s)" in falhas[1].detalhe


def test_vocabulario_sexo_roda_no_validar_tabela() -> None:
    falhas = validate.validar_tabela(tabela(linha(sexo="M")), casos=())
    assert _checagens(falhas) == {"vocabulario_sexo"}


# validar_diretorio


def test_validar_diretorio_roda_checagens_e_validar_da_fonte(tmp_path: Path) -> None:
    gravar_distribuicao(tabela(linha(valor="1"), linha(valor="2")), tmp_path, "x")
    vistos: list[Path] = []

    def validar(d: Path) -> list[Falha]:
        vistos.append(d)
        return [Falha("propria", "x", "falha da fonte")]

    fontes = {
        "x": Fonte(id="x", arquivos=(), extrair=lambda r, s: [], validar=validar, datasets=("DS_TESTE",)),
        "y": Fonte(id="y", arquivos=(), extrair=lambda r, s: []),
    }
    falhas = validate.validar_diretorio(tmp_path, fontes, casos=())
    assert vistos == [tmp_path]
    assert _checagens(falhas) == {"chave_unica", "propria"}


def test_contar_series() -> None:
    t = tabela(
        linha(percentil_sup="50"),
        linha(percentil_sup="90"),
        linha(pais="USA"),
        linha(estatistica="media"),
    )
    assert validate.contar_series(t) == 2


def test_tabela_vazia_nao_quebra() -> None:
    t = tabela()
    assert isinstance(t, pd.DataFrame)
    for checagem in validate.CHECAGENS:
        if checagem is not validate.testes_ouro:
            assert checagem(t) == []
    assert len(validate.testes_ouro(t, (CASO,))) == 1


# datasets_declarados


def test_datasets_declarados_falha_com_dataset_nao_declarado(tmp_path: Path) -> None:
    staging = tmp_path / "staging"
    gravar_distribuicao(tabela(linha(dataset_id="DS_A"), linha(dataset_id="DS_B")), staging, "fa")
    gravar_distribuicao(tabela(linha(dataset_id="DS_X")), staging, "base_pacote")
    fontes = {
        "fa": Fonte(id="fa", arquivos=(), extrair=lambda r, s: [], datasets=("DS_A",)),
        "base_pacote": Fonte(id="base_pacote", arquivos=(), extrair=lambda r, s: []),
    }
    falhas = validate.datasets_declarados(staging, fontes)
    assert [(f.checagem, f.chave) for f in falhas] == [("datasets_declarados", "fa|DS_B")]
    assert _checagens(validate.validar_diretorio(staging, fontes, casos=())) == {"datasets_declarados"}


def test_datasets_declarados_passa_com_tudo_declarado(tmp_path: Path) -> None:
    gravar_distribuicao(tabela(linha(dataset_id="DS_A"), linha(dataset_id="DS_B")), tmp_path, "fa")
    fa = Fonte(id="fa", arquivos=(), extrair=lambda r, s: [], datasets=("DS_A", "DS_B", "DS_C"))
    assert validate.datasets_declarados(tmp_path, {"fa": fa}) == []


def test_datasets_declarados_fonte_sem_datasets_falha(tmp_path: Path) -> None:
    gravar_distribuicao(tabela(linha(dataset_id="DS_A")), tmp_path, "fa")
    fa = Fonte(id="fa", arquivos=(), extrair=lambda r, s: [])
    assert fa.datasets == ()
    assert len(validate.datasets_declarados(tmp_path, {"fa": fa})) == 1
