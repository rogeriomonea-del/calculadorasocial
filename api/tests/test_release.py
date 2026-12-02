"""Carregador do release: release sintético mínimo (regras) e tabelas auxiliares do release real."""

from pathlib import Path

import pytest

from app.engine.tipos import Fonte
from app.services.release import Documento, ErroRelease, Release
from tests import release_sintetico as rs
from tests.release_sintetico import linha_limiar

# --- localização do release ---------------------------------------------------------------


def test_diretorio_inexistente_da_erro_claro(tmp_path: Path) -> None:
    with pytest.raises(ErroRelease, match="diretório de releases não existe"):
        Release(tmp_path / "nada")


def test_active_ausente_da_erro_claro(tmp_path: Path) -> None:
    rs.escrever(tmp_path, ativo=None)
    with pytest.raises(ErroRelease, match="ACTIVE"):
        Release(tmp_path)


def test_active_vazio_da_erro_claro(tmp_path: Path) -> None:
    rs.escrever(tmp_path, ativo="   ")
    with pytest.raises(ErroRelease, match="ACTIVE está vazio"):
        Release(tmp_path)


def test_active_aponta_para_release_inexistente(tmp_path: Path) -> None:
    rs.escrever(tmp_path, ativo="v2")
    with pytest.raises(ErroRelease, match=r"release 'v2' .* não existe"):
        Release(tmp_path)


def test_tabela_ausente_da_erro_claro(tmp_path: Path) -> None:
    rs.escrever(tmp_path)
    (tmp_path / "v1" / "ppc.parquet").unlink()
    with pytest.raises(ErroRelease, match=r"ppc\.parquet"):
        Release(tmp_path)


def test_usa_calc_release_dir_quando_sem_argumento(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    rs.escrever(tmp_path)
    monkeypatch.setenv("CALC_RELEASE_DIR", str(tmp_path))
    r = Release()
    assert r.versao == "v1"
    assert r.distribuicao("RFB_CENTIS_AC2024_RB4") is not None


def test_diretorio_padrao_e_data_release_do_repositorio() -> None:
    assert Path(__file__).resolve().parents[2] / "data" / "release" == Release.DIRETORIO_PADRAO


# --- regras do carregador -----------------------------------------------------------------


def test_limiares_so_de_limite_superior_ordenados_sem_linhas_maximo(tmp_path: Path) -> None:
    linhas = [
        *rs._rb4_basico(),
        linha_limiar(estatistica="media", percentil_sup=50.0, valor=123.0),
        linha_limiar(percentil_sup=100.0, valor=9e9, outro_recorte="centil_rfb_100"),
        linha_limiar(percentil_sup=100.0, valor=9e9, outro_recorte="centil_rfb_110"),
        linha_limiar(percentil_sup=100.0, valor=9e9, outro_recorte="centil_rfb_120"),
    ]
    d = Release(rs.escrever(tmp_path, linhas)).distribuicao("RFB_CENTIS_AC2024_RB4")
    assert d is not None
    assert d.limiares == ((1.0, 0.0), (50.0, 100.0), (99.0, 900.0))


def test_distribuicao_carrega_fonte_universo_unidade_e_recortes(tmp_path: Path) -> None:
    d = Release(rs.escrever(tmp_path)).distribuicao("RFB_CENTIS_AC2024_RB4", ano=2024)
    assert d is not None
    assert d.fonte == Fonte(
        dataset_id="RFB_CENTIS_AC2024_RB4",
        ano_ref=2024,
        fonte="Receita Federal",
        url="https://rfb.invalido/",
        localizacao="BRV!E1 … BRV!E3",
    )
    assert d.universo == "entre declarantes de IRPF no Brasil (ano-calendário 2024)"
    assert d.unidade == "R$/ano por declarante"
    assert (d.moeda, d.base_preco, d.ancora_zero) == ("BRL", "corrente_2024", 0.0)
    assert (d.recorte_geo, d.faixa_idade, d.sexo) == ("Brasil", "total", "total")


def test_localizacao_comum_nao_e_repetida(tmp_path: Path) -> None:
    linhas = [linha_limiar(percentil_sup=p, valor=p, localizacao="tab!A1") for p in (10.0, 20.0)]
    d = Release(rs.escrever(tmp_path, linhas)).distribuicao("RFB_CENTIS_AC2024_RB4")
    assert d is not None
    assert d.fonte.localizacao == "tab!A1"


@pytest.mark.parametrize("dataset_id", ["FED_SCF_2025_NW_CUT", "FED_SCF_2025_MICRO_NW"])
def test_patrimonio_liquido_do_scf_nao_tem_ancora(tmp_path: Path, dataset_id: str) -> None:
    linhas = [
        linha_limiar(
            dataset_id=dataset_id,
            pais="USA",
            recorte_geo="Estados Unidos",
            variavel="net_worth",
            percentil_sup=p,
            valor=v,
            moeda="USD",
            base_preco="constante_2025",
            ano_ref=2025,
        )
        for p, v in [(25.0, -10.0), (50.0, 100.0)]
    ]
    d = Release(rs.escrever(tmp_path, linhas)).distribuicao(dataset_id, recorte_geo="Estados Unidos")
    assert d is not None
    assert d.ancora_zero is None


def test_variavel_ambigua_exige_variavel(tmp_path: Path) -> None:
    linhas = [*rs._rb4_basico(), linha_limiar(variavel="outra", percentil_sup=50.0, valor=7.0)]
    r = Release(rs.escrever(tmp_path, linhas))
    with pytest.raises(ValueError, match="variavel"):
        r.distribuicao("RFB_CENTIS_AC2024_RB4")
    d = r.distribuicao("RFB_CENTIS_AC2024_RB4", variavel="outra")
    assert d is not None and d.limiares == ((50.0, 7.0),)
    assert r.distribuicao("RFB_CENTIS_AC2024_RB4", variavel="RB4") is not None


def test_pais_ambiguo_exige_pais(tmp_path: Path) -> None:
    linhas = [
        linha_limiar(
            dataset_id="WB_PIP_PERCENTILES_2021PPP",
            pais=pais,
            recorte_geo="national",
            variavel="welfare_per_capita_dia",
            faixa_idade=None,
            sexo=None,
            percentil_sup=50.0,
            valor=v,
            moeda="USD_PPP2021",
            base_preco="PPP_2021",
            ano_ref=2022,
        )
        for pais, v in [("BRA", 10.0), ("USA", 60.0)]
    ]
    r = Release(rs.escrever(tmp_path, linhas))
    with pytest.raises(ValueError, match="pais"):
        r.distribuicao("WB_PIP_PERCENTILES_2021PPP", recorte_geo="national")
    with pytest.raises(ValueError, match="pais"):
        r.anos("WB_PIP_PERCENTILES_2021PPP", recorte_geo="national")
    d = r.distribuicao("WB_PIP_PERCENTILES_2021PPP", recorte_geo="national", pais="USA")
    assert d is not None
    assert d.limiares == ((50.0, 60.0),)
    assert (d.faixa_idade, d.sexo) == ("total", "total")  # sem recorte na fonte = total
    assert d.universo == "entre residentes nos Estados Unidos"
    assert r.anos("WB_PIP_PERCENTILES_2021PPP", recorte_geo="national", pais="BRA") == (2022,)


def test_ano_none_e_o_mais_recente_e_anos_em_ordem(tmp_path: Path) -> None:
    linhas = [
        linha_limiar(
            dataset_id="IBGE_SIDRA_7438", variavel="rdpc", ano_ref=a, valor=v, base_preco=f"precos_medios_{a}"
        )
        for a, v in [(2025, 30.0), (2023, 10.0), (2024, 20.0)]
    ]
    r = Release(rs.escrever(tmp_path, linhas))
    assert r.anos("IBGE_SIDRA_7438") == (2023, 2024, 2025)
    d = r.distribuicao("IBGE_SIDRA_7438")
    assert d is not None and d.fonte.ano_ref == 2025 and d.limiares == ((50.0, 30.0),)
    assert r.anos("IBGE_SIDRA_7438", recorte_geo="ZZ") == ()
    assert r.anos("NAO_EXISTE") == ()
    assert r.distribuicao("NAO_EXISTE") is None
    assert r.distribuicao("IBGE_SIDRA_7438", ano=1999) is None


def test_universo_de_uf_nomeia_a_uf(tmp_path: Path) -> None:
    linhas = [linha_limiar(dataset_id="IBGE_SIDRA_7438", variavel="rdpc", recorte_geo="Bahia")]
    d = Release(rs.escrever(tmp_path, linhas)).distribuicao("IBGE_SIDRA_7438", recorte_geo="Bahia")
    assert d is not None and d.universo == "entre residentes da UF Bahia"


@pytest.mark.parametrize(
    ("dataset_id", "recorte_geo", "faixa_idade", "sexo", "universo"),
    [
        ("IBGE_PNADC_2025_PESSOAL", "São Paulo", "35-44", "masculino",
         "entre homens de 35 a 44 anos residentes da UF São Paulo"),
        ("IBGE_PNADC_2025_PESSOAL", "Brasil", "total", "feminino",
         "entre mulheres de 14 anos ou mais residentes no Brasil"),
        ("IBGE_PNADC_2025_PESSOAL", "Brasil", "total", "total",
         "entre pessoas de 14 anos ou mais residentes no Brasil"),
        ("IBGE_PNADC_2025_PESSOAL", "Brasil", "14-17", "total",
         "entre pessoas de 14 a 17 anos residentes no Brasil"),
        ("IBGE_PNADC_2025_RDPC", "Bahia", "65+", "feminino",
         "entre mulheres de 65 anos ou mais residentes da UF Bahia"),
        ("IBGE_PNADC_2025_RDPC", "Brasil", "total", "masculino", "entre homens residentes no Brasil"),
        ("IBGE_PNADC_2025_RDPC", "Brasil", "0-17", "total",
         "entre pessoas de 0 a 17 anos residentes no Brasil"),
        ("IBGE_PNADC_2025_RDPC", "Brasil", "total", "total", "entre residentes no Brasil"),
        ("FED_SCF_2025_MICRO_INC", "Estados Unidos", "35-44", "total",
         "entre famílias americanas chefiadas por pessoa de 35 a 44 anos"),
        ("FED_SCF_2025_MICRO_NW", "Estados Unidos", "<35", "total",
         "entre famílias americanas chefiadas por pessoa com menos de 35 anos"),
        ("FED_SCF_2025_MICRO_NW", "Estados Unidos", "75+", "total",
         "entre famílias americanas chefiadas por pessoa de 75 anos ou mais"),
        ("FED_SCF_2025_MICRO_INC", "Estados Unidos", "total", "total", "entre famílias americanas"),
    ],
)  # fmt: skip
def test_universo_de_distribuicao_condicional_cita_o_recorte(
    tmp_path: Path, dataset_id: str, recorte_geo: str, faixa_idade: str, sexo: str, universo: str
) -> None:
    linhas = [
        linha_limiar(
            dataset_id=dataset_id, recorte_geo=recorte_geo, faixa_idade=faixa_idade, sexo=sexo, variavel="v"
        )
    ]
    r = Release(rs.escrever(tmp_path, linhas))
    d = r.distribuicao(dataset_id, recorte_geo=recorte_geo, faixa_idade=faixa_idade, sexo=sexo)
    assert d is not None and d.universo == universo


def test_recorte_sem_descricao_falha_na_carga(tmp_path: Path) -> None:
    rs.escrever(tmp_path, [linha_limiar(faixa_idade="35-44")])  # a RFB não tem frase para faixa etária
    with pytest.raises(ErroRelease, match=r"RFB_CENTIS_AC2024_RB4 .*35-44/total.*recorte"):
        Release(tmp_path)


def test_dataset_sem_descricao_falha_na_carga(tmp_path: Path) -> None:
    rs.escrever(tmp_path, [linha_limiar(dataset_id="DESCONHECIDO")])
    with pytest.raises(ErroRelease, match="DESCONHECIDO"):
        Release(tmp_path)


def test_distribuicao_invalida_falha_na_carga(tmp_path: Path) -> None:
    linhas = [linha_limiar(percentil_sup=10.0, valor=50.0), linha_limiar(percentil_sup=20.0, valor=40.0)]
    rs.escrever(tmp_path, linhas)
    with pytest.raises(ErroRelease, match=r"RFB_CENTIS_AC2024_RB4.*não decrescentes"):
        Release(tmp_path)


def test_percentil_repetido_falha_na_carga(tmp_path: Path) -> None:
    rs.escrever(tmp_path, [linha_limiar(), linha_limiar(valor=200.0)])
    with pytest.raises(ErroRelease, match=r"RFB_CENTIS_AC2024_RB4 2024 .*percentis repetidos \(50\.0\)"):
        Release(tmp_path)


def test_duas_series_intercaladas_no_mesmo_grupo_falham_com_erro_claro(tmp_path: Path) -> None:
    # uma coluna que distingue as séries ficou fora da chave de agrupamento: os percentis se repetem
    linhas = [
        linha_limiar(percentil_sup=p, valor=v, outro_recorte=serie)
        for serie, deslocamento in (("a", 0.0), ("b", 5.0))
        for p, v in ((10.0, 50.0 + deslocamento), (20.0, 100.0 + deslocamento))
    ]
    rs.escrever(tmp_path, linhas)
    with pytest.raises(ErroRelease, match=r"percentis repetidos \(10\.0, 20\.0\).*chave de agrupamento"):
        Release(tmp_path)


def test_campo_divergente_numa_distribuicao_falha_na_carga(tmp_path: Path) -> None:
    linhas = [linha_limiar(percentil_sup=10.0), linha_limiar(percentil_sup=20.0, moeda="USD", valor=200.0)]
    rs.escrever(tmp_path, linhas)
    with pytest.raises(ErroRelease, match="moeda"):
        Release(tmp_path)


def test_mundo_cdf_exposta_como_distribuicao(tmp_path: Path) -> None:
    mundo = [
        {
            "ano": 2025,
            "percentil": p,
            "valor": v,
            "moeda": "USD_PPP2021",
            "base_preco": "PPP_2021",
            "dataset_id": "WB_PIP_1000BIN_2021PPP",
            "ano_ref": 2025,
            "fonte": "WB_1000BIN",
            "url": "https://wb.invalido/",
            "localizacao": "year=2025",
            "projecao": False,
        }
        for p, v in [(0.2, 0.5), (0.1, 0.3)]
    ]
    r = Release(rs.escrever(tmp_path, mundo_cdf=mundo))
    d = r.distribuicao("WB_PIP_1000BIN_2021PPP", recorte_geo="Mundo")
    assert d is not None
    # mundo_cdf traz o limiar (quantil) em p: o percentil entra como está
    assert d.limiares == ((0.1, 0.3), (0.2, 0.5))
    assert d.universo == "entre a população mundial"  # a unidade já diz US$ PPC 2021 por pessoa por dia
    assert d.fonte == Fonte("WB_PIP_1000BIN_2021PPP", 2025, "WB_1000BIN", "https://wb.invalido/", "year=2025")
    assert r.anos("WB_PIP_1000BIN_2021PPP", recorte_geo="Mundo") == (2025,)


def _mundo(**kw: object) -> dict[str, object]:
    linha: dict[str, object] = {
        "ano": 2025, "percentil": 0.1, "valor": 0.3, "moeda": "USD_PPP2021", "base_preco": "PPP_2021",
        "dataset_id": "WB_PIP_1000BIN_2021PPP", "ano_ref": 2025, "fonte": "WB_1000BIN",
        "url": "https://wb.invalido/", "localizacao": "year=2025", "projecao": False,
    }  # fmt: skip
    linha.update(kw)
    return linha


def test_projecao_marca_os_anos_projetados_do_mundo(tmp_path: Path) -> None:
    mundo = [
        _mundo(ano=2024, ano_ref=2024),
        _mundo(ano=2025, ano_ref=2025, projecao=True),
        _mundo(ano=2025, ano_ref=2025, projecao=True, percentil=0.2, valor=0.5),
    ]
    r = Release(rs.escrever(tmp_path, mundo_cdf=mundo))
    assert not r.projecao("WB_PIP_1000BIN_2021PPP", 2024)
    assert r.projecao("WB_PIP_1000BIN_2021PPP", 2025)
    assert not r.projecao("WB_PIP_1000BIN_2021PPP", 1900)
    assert not r.projecao("RFB_CENTIS_AC2024_RB4", 2024)


def _referencia(**kw: object) -> dict[str, object]:
    linha: dict[str, object] = {
        "dataset_id": "RFB_GN_AC2024_TAB11", "ano_ref": 2024, "fonte": "RFB", "url": "https://rfb.invalido/",
        "localizacao": "Tab11!A1", "recorte_geo": "Brasil", "faixa_idade": "total", "sexo": "total",
        "variavel": "rendimento_total", "estatistica": "media", "valor": 1.0, "moeda": "BRL",
        "periodicidade": "fluxo_anual", "rotulo": "referência", "notas": "NA",
    }  # fmt: skip
    linha.update(kw)
    return linha


@pytest.mark.parametrize(
    ("tabelas", "mensagem"),
    [
        ({"distribuicoes": [linha_limiar(dataset_id="WB_PIP_PERCENTILES_2021PPP", recorte_geo="national",
                                         pais="ARG")]}, "ARG"),
        ({"mundo_cdf": [_mundo(dataset_id="OUTRO")]}, "OUTRO"),
        ({"distribuicoes": [*rs._rb4_basico(), *[linha_limiar(estatistica="contagem",
                                                               outro_recorte="centil_rfb_1")] * 2]},
         "contagem repetida"),
        ({"benchmarks_irpf": [_referencia(periodicidade="mensal")]}, "sem unidade"),
        ({"ipca_indice": []}, "ipca_indice está vazio"),
    ],
)  # fmt: skip
def test_dados_invalidos_falham_na_carga(
    tmp_path: Path, tabelas: dict[str, list[object]], mensagem: str
) -> None:
    rs.escrever(tmp_path, **tabelas)
    with pytest.raises(ErroRelease, match=mensagem):
        Release(tmp_path)


def test_coluna_ausente_da_erro_claro(tmp_path: Path) -> None:
    rs.escrever(tmp_path)
    import pyarrow as pa
    import pyarrow.parquet as pq

    pq.write_table(pa.table({"ano": [2024]}), tmp_path / "v1" / "cambio.parquet")
    with pytest.raises(ErroRelease, match=r"não foi possível ler cambio\.parquet"):
        Release(tmp_path)


def test_referencia_sintetica_e_busca_sem_dataset_id(tmp_path: Path) -> None:
    r = Release(
        rs.escrever(tmp_path, benchmarks_irpf=[_referencia(), _referencia(sexo="feminino", valor=2.0)])
    )
    (ref,) = r.benchmark(sexo="feminino")
    assert ref.valor == 2.0 and ref.notas is None and ref.unidade == "R$/ano por declarante"
    assert len(r.benchmark(ano_ref="2024")) == 2


# --- tabelas auxiliares do release real ---------------------------------------------------


def test_ipca(release: Release) -> None:
    assert release.indice_ipca_anual(2025) == 7300.76300454477
    assert release.indice_ipca_anual(2026) is None  # ano incompleto
    assert release.indice_ipca_anual(1900) is None
    assert release.indice_ipca_mensal(2026, 10) == 7706.51540789663
    assert release.indice_ipca_mensal(2026, 11) is None
    assert release.ipca_mais_recente() == (2026, 10, 7706.51540789663)


def test_ppc_e_cambio(release: Release) -> None:
    assert release.ppc("BRA", 2021) == 2.44986319541931
    assert release.ppc("BRA", 1960) is None  # fator nulo na fonte
    assert release.ppc("XXX", 2021) is None
    assert release.cambio_anual(2025) == 5.5855
    assert release.cambio_anual(1800) is None


def test_uf(release: Release) -> None:
    assert release.uf("SP") == ("35", "São Paulo")
    assert release.uf("ZZ") is None


def test_contagem(release: Release) -> None:
    assert release.contagem("RFB_BENS_CENTIS_T3", 2021, "centil_0_bens_zerados") == 12571298.0
    assert release.contagem("RFB_BENS_CENTIS_T3", 2021, "centil_inexistente") is None


def test_celula_disponivel(release: Release) -> None:
    chave = {
        "dataset_id": "IBGE_PNADC_2025_RDPC",
        "recorte_geo": "Brasil",
        "faixa_idade": "total",
        "sexo": "total",
    }
    assert release.celula_disponivel("pnadc_celulas", **chave) == (True, None)
    ok, motivo = release.celula_disponivel("pnadc_celulas", **{**chave, "recorte_geo": "ZZ"})
    assert not ok and motivo
    ok, motivo = release.celula_disponivel(
        "scf_celulas", dataset_id="FED_SCF_2025_MICRO_INC", faixa_idade="<35"
    )
    assert ok and motivo == "menos de 30 famílias acima do corte"
    with pytest.raises(ValueError, match="chave"):
        release.celula_disponivel("scf_celulas", dataset_id="FED_SCF_2025_MICRO_INC")
    with pytest.raises(ValueError, match="tabela"):
        release.celula_disponivel("outra", dataset_id="x")


def test_benchmark(release: Release) -> None:
    (r,) = release.benchmark(
        dataset_id="RFB_GN_AC2024_TAB11", variavel="dividas_e_onus", recorte_geo="Brasil"
    )
    assert r.valor == 32308.96006048277
    assert r.rotulo == "referência"
    assert r.unidade == "R$ por declarante (estoque em 31/12)"
    assert r.fonte.dataset_id == "RFB_GN_AC2024_TAB11" and r.fonte.ano_ref == 2024
    assert r.notas is not None and r.notas.startswith("Brasil = soma")
    spe = release.benchmark(dataset_id="SPE_2025_COMB_2023", estatistica="mediana", sexo="feminino")
    assert [x.valor for x in spe] == [17100.0]
    assert spe[0].unidade == "R$/ano por adulto"
    assert release.benchmark(dataset_id="NAO_EXISTE") == ()
    with pytest.raises(ValueError, match="chave"):
        release.benchmark(coluna_inexistente="x")


def test_mundo_real_e_pip_real(release: Release) -> None:
    m = release.distribuicao("WB_PIP_1000BIN_2021PPP", ano=2025, recorte_geo="Mundo")
    assert m is not None and len(m.limiares) == 999
    assert m.limiares[0][0] == 0.1 and m.limiares[-1] == (99.9, 373.0592264839042)
    # 2025 e 2026 são nowcast; 2019 é projeção (série 1990-2026 do 1000-bin)
    projetados = [a for a in range(2019, 2027) if release.projecao("WB_PIP_1000BIN_2021PPP", a)]
    assert projetados == [2019, 2025, 2026]
    b = release.distribuicao("WB_PIP_PERCENTILES_2021PPP", recorte_geo="national", pais="BRA")
    assert b is not None and b.universo == "entre residentes no Brasil"


# --- manifesto e catálogo de fontes (/metadados) --------------------------------------------


def test_manifesto_carregado_na_construcao(tmp_path: Path) -> None:
    r = Release(rs.escrever(tmp_path))
    m = r.manifesto
    assert (m.versao, m.gerado_em) == ("v1", "2026-12-02T01:44:13+00:00")
    assert m.tabelas == {"distribuicoes.parquet": (3, "d" * 64)}
    assert m.linhas_por_dataset_id == {"RFB_CENTIS_AC2024_RB4": 3}


def test_manifesto_ausente_falha_na_carga(tmp_path: Path) -> None:
    with pytest.raises(ErroRelease, match=r"manifest\.json ausente"):
        Release(rs.escrever(tmp_path, sem_manifesto=True))


def test_manifesto_de_outra_versao_falha_na_carga(tmp_path: Path) -> None:
    manifesto = {**rs.manifesto_basico(), "versao": "v0"}
    with pytest.raises(ErroRelease, match="versão"):
        Release(rs.escrever(tmp_path, manifesto=manifesto))


def test_catalogo_cruza_a_url_com_o_download_do_manifesto(tmp_path: Path) -> None:
    linhas = [
        *rs._rb4_basico(),
        linha_limiar(dataset_id="SPE_2025_IRPF2023", estatistica="media", url="https://spe.invalido/x.pdf",
                     orgao="SPE", documento="Relatório", periodicidade="anual", ano_ref=2023),
    ]  # fmt: skip
    r = Release(rs.escrever(tmp_path, linhas))
    fontes = {f.dataset_id: f for f in r.fontes()}
    assert list(fontes) == sorted(fontes)
    rb4 = fontes["RFB_CENTIS_AC2024_RB4"]
    assert rb4.anos == (2024,)
    assert rb4.universo == "entre declarantes de IRPF no Brasil (ano-calendário 2024)"
    assert rb4.unidade == "R$/ano por declarante"
    assert rb4.documentos == (
        Documento(
            "Receita Federal", "Centis AC2024", "https://rfb.invalido/", "2026-12-01T17:18:03+00:00", "a" * 64
        ),
    )
    spe = fontes["SPE_2025_IRPF2023"]
    # sem limiares: universo da própria fonte; url fora do manifesto (transcrição de PDF) sem download
    assert (spe.anos, spe.universo, spe.unidade) == ((2023,), "Declarantes DIRPF", "R$/ano por declarante")
    assert spe.documentos == (Documento("SPE", "Relatório", "https://spe.invalido/x.pdf", None, None),)


def test_catalogo_real(release: Release) -> None:
    fontes = {f.dataset_id: f for f in release.fontes()}
    assert {"WB_PIP_1000BIN_2021PPP", "RFB_GN_AC2024_TAB3", "IBGE_SIDRA_7438"} <= set(fontes)
    sidra = fontes["IBGE_SIDRA_7438"]
    assert sidra.anos == tuple(range(2012, 2026))
    assert sidra.universo == "entre residentes por recorte geográfico"
    (doc,) = sidra.documentos
    assert doc.sha256 == "f06a54c2ea135cc901b4f2e51db994f5ea7f414baa3754ca463c13edabcdab74"
    assert len(fontes["CONV_IPCA_BR"].documentos) > 1
    assert fontes["FED_SCF_2025_NW_CUT"].documentos[0].sha256 is None  # transcrito do PDF
    assert release.manifesto.versao == release.versao


# --- somas por faixa (concentração) --------------------------------------------------------


def _somadas(**kw: tuple[float, float, float]) -> list[dict[str, object]]:
    """Soma e contagem do RB4 nacional por recorte: {recorte: (percentil_sup, soma, contagem)}."""
    faixas: dict[str, tuple[float, float, float]] = {
        "centil_rfb_50": (50.0, 100.0, 10.0),
        "centil_rfb_99": (99.0, 300.0, 10.0),
        "centil_rfb_101": (99.5, 200.0, 5.0),
        "centil_rfb_120": (100.0, 400.0, 5.0),
        "centil_rfb_100": (100.0, 600.0, 10.0),  # agregado do 1% do topo: 101 + 120
        **kw,
    }
    linhas: list[dict[str, object]] = []
    for i, (recorte, (p, soma, n)) in enumerate(faixas.items()):
        linhas.append(
            linha_limiar(
                estatistica="soma",
                percentil_sup=p,
                valor=soma,
                outro_recorte=recorte,
                localizacao=f"BRV!F{i}",
            )
        )
        linhas.append(
            linha_limiar(
                estatistica="contagem",
                variavel="contribuintes",
                percentil_sup=p,
                valor=n,
                outro_recorte=recorte,
                moeda="PESSOAS",
                base_preco=None,
                localizacao=f"BRV!C{i}",
            )
        )
    return linhas


def test_somas_por_faixa_na_particao_mais_fina_sem_os_agregados(tmp_path: Path) -> None:
    outras = [
        # outra variável e outro recorte geográfico não entram
        linha_limiar(estatistica="soma", variavel="imposto_devido", percentil_sup=50.0, valor=7.0,
                     outro_recorte="centil_rfb_50"),
        linha_limiar(estatistica="soma", recorte_geo="SP", percentil_sup=50.0, valor=7.0,
                     outro_recorte="centil_rfb_50"),
    ]  # fmt: skip
    release = Release(rs.escrever(tmp_path, [*rs._rb4_basico(), *_somadas(), *outras]))
    s = release.somas("RFB_CENTIS_AC2024_RB4")
    assert s is not None
    assert [(f.percentil_sup, f.soma, f.contagem) for f in s.faixas] == [
        (50.0, 100.0, 10.0),
        (99.0, 300.0, 10.0),
        (99.5, 200.0, 5.0),
        (100.0, 400.0, 5.0),
    ]
    assert s.fonte == Fonte("RFB_CENTIS_AC2024_RB4", 2024, "Receita Federal", "https://rfb.invalido/",
                            "somas BRV!F0 … BRV!F3; contagens BRV!C0 … BRV!C3")  # fmt: skip
    assert s.universo == "entre declarantes de IRPF no Brasil (ano-calendário 2024)"
    assert s.unidade == "R$/ano por declarante"
    assert release.somas("RFB_CENTIS_AC2024_RB4", ano=2024) == s
    assert release.somas("RFB_CENTIS_AC2024_RB4", ano=2019) is None
    assert release.somas("IBGE_SIDRA_7438") is None


@pytest.mark.parametrize(
    ("faixas", "mensagem"),
    [
        ({"centil_rfb_100": (100.0, 601.0, 10.0)}, "centil_rfb_100 não bate"),
        ({"centil_rfb_50": (50.0, -1.0, 10.0)}, "soma negativa"),
        ({"centil_rfb_50": (50.0, 100.0, 0.0)}, "sem contagem"),
    ],
)
def test_somas_inconsistentes_falham_na_carga(
    tmp_path: Path, faixas: dict[str, tuple[float, float, float]], mensagem: str
) -> None:
    rs.escrever(tmp_path, [*rs._rb4_basico(), *_somadas(**faixas)])
    with pytest.raises(ErroRelease, match=mensagem):
        Release(tmp_path)


def test_somas_reais(release: Release) -> None:
    rb4 = release.somas("RFB_CENTIS_AC2024_RB4", ano=2024)
    assert rb4 is not None and len(rb4.faixas) == 118  # 99 centis + 9 décimos + 9 centésimos + o topo
    assert rb4.faixas[-1].percentil_sup == 100.0 and rb4.faixas[-2].percentil_sup == 99.99
    bens = release.somas("RFB_BENS_CENTIS_T3")
    assert bens is not None and bens.fonte.ano_ref == 2021 and len(bens.faixas) == 118
    assert "com bens > 0" in bens.universo


# --- mapas e séries: países do mundo, UFs e SIDRA 7526 ------------------------------------------


def _pais(**kw: object) -> dict[str, object]:
    linha: dict[str, object] = {
        "ano": 2024, "code": "BRA", "media": 20.0, "media_bin_p10": 2.0, "media_bin_p25": 5.0,
        "media_bin_p50": 10.0, "media_bin_p75": 20.0, "media_bin_p90": 40.0, "media_bin_p99": 150.0,
        "moeda": "USD_PPP2021", "base_preco": "PPP_2021", "dataset_id": "WB_PIP_1000BIN_2021PPP",
        "ano_ref": 2024, "fonte": "WB_1000BIN", "url": "https://wb.invalido/",
        "localizacao": "code=BRA year=2024 quantile=1..1000",
    }  # fmt: skip
    linha.update(kw)
    return linha


def _malha(*paises: tuple[str, str]) -> dict[str, object]:
    return {
        "type": "FeatureCollection",
        "features": [
            {"type": "Feature", "properties": {"ISO_A3": c, "NAME": n, "CONTINENT": "x"}, "geometry": None}
            for c, n in paises
        ],
    }


def test_paises_do_mundo_com_nome_da_malha(tmp_path: Path) -> None:
    linhas = [_pais(), _pais(code="TUV", media=5.0, localizacao="code=TUV year=2024 quantile=1..1000")]
    r = Release(rs.escrever(tmp_path, mundo_paises=linhas, malha_mundo=_malha(("BRA", "Brazil"))))
    brasil, tuvalu = r.paises(2024)  # em ordem de código
    assert (brasil.codigo, brasil.nome) == ("BRA", "Brazil")
    assert (brasil.nome, brasil.tem_geometria) == ("Brazil", True)
    # fora da malha de 110 m: sem nome, sem geometria (o código não vira nome)
    assert (tuvalu.codigo, tuvalu.nome, tuvalu.tem_geometria) == ("TUV", None, False)
    assert brasil.metricas["media"] == 20.0 and brasil.metricas["media_bin_p99"] == 150.0
    assert tuple(brasil.metricas) == ("media", *(f"media_bin_p{p}" for p in (10, 25, 50, 75, 90, 99)))
    assert (brasil.moeda, brasil.base_preco) == ("USD_PPP2021", "PPP_2021")
    assert brasil.fonte == Fonte(
        "WB_PIP_1000BIN_2021PPP",
        2024,
        "WB_1000BIN",
        "https://wb.invalido/",
        "code=BRA year=2024 quantile=1..1000",
    )
    assert r.paises(1900) == ()


def test_pais_repetido_no_ano_falha_na_carga(tmp_path: Path) -> None:
    rs.escrever(tmp_path, mundo_paises=[_pais(), _pais()])
    with pytest.raises(ErroRelease, match="mundo_paises repetido: BRA 2024"):
        Release(tmp_path)


def test_malha_do_mundo_ausente_falha_na_carga(tmp_path: Path) -> None:
    rs.escrever(tmp_path)
    (tmp_path / "v1" / "malhas" / "mundo.geojson").unlink()
    with pytest.raises(ErroRelease, match=r"malhas/mundo\.geojson"):
        Release(tmp_path)


def _sidra_7526(**kw: object) -> dict[str, object]:
    linha: dict[str, object] = {
        "dataset_id": "IBGE_SIDRA_7526", "ano_ref": 2012, "fonte": "IBGE_SIDRA_7526",
        "url": "https://sidra.invalido/7526", "localizacao": "t7526 c1019=P50 Brasil 2012",
        "recorte_geo": "Brasil", "ano": 2012, "percentil": 50.0, "valor": 1056.0, "moeda": "BRL",
        "base_preco": "precos_medios_2025",
    }  # fmt: skip
    linha.update(kw)
    return linha


def test_sidra_7526_por_recorte_ano_e_percentil(tmp_path: Path) -> None:
    r = Release(rs.escrever(tmp_path, sidra_7526=[_sidra_7526()]))
    valor, fonte = r.sidra_7526("Brasil", 2012, 50.0) or (None, None)
    assert valor == 1056.0
    assert fonte == Fonte(
        "IBGE_SIDRA_7526",
        2012,
        "IBGE_SIDRA_7526",
        "https://sidra.invalido/7526",
        "t7526 c1019=P50 Brasil 2012",
    )
    assert r.sidra_7526("Brasil", 2013, 50.0) is None
    assert r.sidra_7526("Bahia", 2012, 50.0) is None


def test_sidra_7526_repetida_ou_fora_de_precos_de_2025_falha_na_carga(tmp_path: Path) -> None:
    rs.escrever(tmp_path / "a", sidra_7526=[_sidra_7526(), _sidra_7526()])
    with pytest.raises(ErroRelease, match="sidra_7526 repetida"):
        Release(tmp_path / "a")
    rs.escrever(tmp_path / "b", sidra_7526=[_sidra_7526(base_preco="precos_medios_2024")])
    with pytest.raises(ErroRelease, match="sidra_7526"):
        Release(tmp_path / "b")


def test_ufs_em_ordem_de_codigo(tmp_path: Path) -> None:
    ufs = [
        {"codigo": "35", "sigla": "SP", "nome": "São Paulo"},
        {"codigo": "29", "sigla": "BA", "nome": "Bahia"},
    ]
    r = Release(rs.escrever(tmp_path, ufs=ufs))
    assert r.ufs() == (("29", "BA", "Bahia"), ("35", "SP", "São Paulo"))


def test_paises_ufs_e_7526_reais(release: Release) -> None:
    paises = release.paises(2024)
    assert len(paises) == 218
    brasil = next(p for p in paises if p.codigo == "BRA")
    assert brasil.nome == "Brazil" and brasil.fonte.localizacao == "code=BRA year=2024 quantile=1..1000"
    assert len(release.ufs()) == 27 and release.ufs()[0] == ("11", "RO", "Rondônia")
    valor, _ = release.sidra_7526("Brasil", 2025, 50.0) or (None, None)
    assert valor == 1490.0
    assert release.sidra_7526("Ceará", 2012, 50.0) is not None
