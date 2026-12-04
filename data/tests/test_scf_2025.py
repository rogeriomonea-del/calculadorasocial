import zipfile
from pathlib import Path

import numpy as np
import pandas as pd
import pyarrow.parquet as pq
import pytest

from calc_data import registry
from calc_data.build import RASTREABILIDADE_AUXILIAR
from calc_data.erros import LayoutInesperado
from calc_data.paths import raiz_repositorio
from calc_data.schema import COLUNAS_STAGING, gravar_distribuicao, ler_csv_distribuicao, ler_distribuicoes
from calc_data.sources import scf_2025

FIXTURES = Path(__file__).parent / "fixtures" / "scf_2025"
SINTETICO = FIXTURES / "SCFP2025_sintetico.csv"
RECORTE_REAL = FIXTURES / "recorte_real_familia1.csv"
FAIXAS = ["total", "<35", "35-44", "45-54", "55-64", "65-74", "75+"]


def _zip(tmp_path: Path, csv: pd.DataFrame | Path, membro: str = scf_2025.MEMBRO_CSV) -> Path:
    destino = tmp_path / scf_2025.NOME_ZIP
    texto = csv.read_text() if isinstance(csv, Path) else csv.to_csv(index=False)
    with zipfile.ZipFile(destino, "w") as z:
        z.writestr(membro, texto)
    return destino


def _sintetico() -> pd.DataFrame:
    return pd.read_csv(SINTETICO)


def _extrair(tmp_path: Path) -> Path:
    """Extrai o sintético (11 famílias) sem a regra das 30 famílias, para conferir a grade inteira."""
    staging = tmp_path / "staging"
    scf_2025.extrair_de(_zip(tmp_path, SINTETICO), staging, min_familias=0)
    return staging


def _familias(n: int) -> pd.DataFrame:
    """n famílias (n múltiplo de 6) com 5 implicates iguais e pesos iguais; família i vale i*1000 em
    patrimônio e renda; idades em ciclo pelas 6 classes AGECL (n/6 famílias por classe)."""
    idades = (30, 40, 50, 60, 70, 80)
    linhas = [
        {
            "YY1": i,
            "Y1": 10 * i + imp,
            "WGT": 1.0,
            "AGE": idades[i % 6],
            "AGECL": i % 6 + 1,
            "NETWORTH": i * 1000.0,
            "NORMINC": i * 1000.0,
            "FIN": i * 1000.0,
            "LIQ": i * 100.0,
        }
        for i in range(1, n + 1)
        for imp in range(1, 6)
    ]
    return pd.DataFrame(linhas)


# percentil ponderado


def test_percentil_ponderado_menor_valor_com_peso_acumulado_suficiente() -> None:
    valores = np.array([3.0, 1.0, 2.0])
    pesos = np.array([2.0, 1.0, 1.0])  # ordenado: 1 (25%), 2 (50%), 3 (100%)
    r = scf_2025.percentil_ponderado(valores, pesos, [25, 50, 50.1, 99.9])
    assert list(r) == [1.0, 2.0, 3.0, 3.0]


def test_percentil_ponderado_peso_muda_o_resultado() -> None:
    valores = np.array([10.0, 20.0])
    assert scf_2025.percentil_ponderado(valores, np.array([1.0, 1.0]), [60])[0] == 20.0
    assert scf_2025.percentil_ponderado(valores, np.array([3.0, 1.0]), [60])[0] == 10.0


def test_percentil_ponderado_tolera_ruido_de_ponto_flutuante() -> None:
    # 14 pesos de 0.1: o 7º acumula 0.7, mas 50% do total em ponto flutuante dá 0.7000000000000001
    valores = np.arange(1.0, 15.0)
    assert scf_2025.percentil_ponderado(valores, np.full(14, 0.1), [50])[0] == 7.0


# leitura e âncoras de layout


def test_ler_extract_le_recorte_real(tmp_path: Path) -> None:
    df = scf_2025.ler_extract(_zip(tmp_path, RECORTE_REAL))
    assert len(df) == 5
    assert sorted(df["Y1"]) == [11, 12, 13, 14, 15]
    assert (df["WGT"] > 0).all()


def test_ler_extract_recusa_membro_inesperado(tmp_path: Path) -> None:
    with pytest.raises(LayoutInesperado, match=r"SCFP2025\.csv"):
        scf_2025.ler_extract(_zip(tmp_path, SINTETICO, membro="SCFP2026.csv"))


@pytest.mark.parametrize("coluna", ["YY1", "Y1", "WGT", "AGE", "AGECL", "NETWORTH", "NORMINC", "FIN", "LIQ"])
def test_ler_extract_recusa_coluna_ausente(tmp_path: Path, coluna: str) -> None:
    df = _sintetico().drop(columns=[coluna])
    with pytest.raises(LayoutInesperado, match=coluna):
        scf_2025.ler_extract(_zip(tmp_path, df))


def test_ler_extract_recusa_familia_sem_5_implicates(tmp_path: Path) -> None:
    df = _sintetico()
    df = df[df["Y1"] != 25]
    with pytest.raises(LayoutInesperado, match="implicate"):
        scf_2025.ler_extract(_zip(tmp_path, df))


def test_ler_extract_recusa_y1_incoerente_com_yy1(tmp_path: Path) -> None:
    df = _sintetico()
    df.loc[df["Y1"] == 25, "Y1"] = 35
    with pytest.raises(LayoutInesperado, match="Y1"):
        scf_2025.ler_extract(_zip(tmp_path, df))


@pytest.mark.parametrize("peso", [0.0, -1.0])
def test_ler_extract_recusa_peso_nao_positivo(tmp_path: Path, peso: float) -> None:
    df = _sintetico()
    df.loc[3, "WGT"] = peso
    with pytest.raises(LayoutInesperado, match="WGT"):
        scf_2025.ler_extract(_zip(tmp_path, df))


@pytest.mark.parametrize("coluna", ["WGT", "NETWORTH", "NORMINC", "AGECL", "FIN", "LIQ"])
def test_ler_extract_recusa_nulo(tmp_path: Path, coluna: str) -> None:
    df = _sintetico()
    df[coluna] = df[coluna].astype(object)
    df.loc[7, coluna] = None
    with pytest.raises(LayoutInesperado, match=coluna):
        scf_2025.ler_extract(_zip(tmp_path, df))


def test_ler_extract_recusa_agecl_incoerente_com_age(tmp_path: Path) -> None:
    df = _sintetico()
    df.loc[df["YY1"] == 2, "AGECL"] = 3  # AGE 36 é classe 2
    with pytest.raises(LayoutInesperado, match="AGECL"):
        scf_2025.ler_extract(_zip(tmp_path, df))


def test_ler_extract_recusa_classe_de_idade_vazia(tmp_path: Path) -> None:
    df = _sintetico()
    df = df[df["AGECL"] != 6]
    with pytest.raises(LayoutInesperado, match="75\\+"):
        scf_2025.extrair_de(_zip(tmp_path, df), tmp_path / "staging")


# extração


def test_extrair_grava_distribuicoes_e_celulas(tmp_path: Path) -> None:
    staging = tmp_path / "staging"
    nomes = scf_2025.extrair_de(_zip(tmp_path, SINTETICO), staging, min_familias=0)
    assert nomes == ["distribuicoes/scf_2025", "scf_celulas"]
    t = ler_distribuicoes(staging)
    assert list(t.columns) == list(COLUNAS_STAGING)
    assert len(t) == 4 * 7 * 101
    assert set(t["dataset_id"]) == set(scf_2025.FONTE.datasets)
    assert set(t["estatistica"]) == {"limite_superior"}
    assert set(t["percentil_inf"]) == {0.0}
    esperados = [float(p) for p in range(1, 100)] + [99.5, 99.9]
    for (_, faixa), g in t.groupby(["dataset_id", "faixa_idade"]):
        assert faixa in FAIXAS
        assert list(g["percentil_sup"]) == esperados
        assert g["valor"].is_monotonic_increasing
    assert set(t["faixa_idade"]) == set(FAIXAS)
    assert set(t["sexo"]) == {"total"}
    assert set(t["pais"]) == {"USA"}
    assert set(t["moeda"]) == {"USD"}
    assert set(t["base_preco"]) == {"constante_2025"}
    assert set(t["ano_ref"]) == {2025}
    nw = t[t["dataset_id"] == scf_2025.DS_NW]
    inc = t[t["dataset_id"] == scf_2025.DS_INC]
    fin = t[t["dataset_id"] == scf_2025.DS_FIN]
    liq = t[t["dataset_id"] == scf_2025.DS_LIQ]
    assert set(nw["variavel"]) == {"net_worth"}
    assert set(inc["variavel"]) == {"usual_family_income"}
    assert set(fin["variavel"]) == {"financial_assets"}
    assert set(liq["variavel"]) == {"transaction_accounts"}


def test_extrair_preserva_patrimonio_negativo_e_empilha_implicates(tmp_path: Path) -> None:
    # classe <35 = só a família 1, com patrimônio -500..-100 nos 5 implicates e pesos iguais
    staging = _extrair(tmp_path)
    t = ler_distribuicoes(staging)
    jovem = t[(t["dataset_id"] == scf_2025.DS_NW) & (t["faixa_idade"] == "<35")].set_index("percentil_sup")
    assert jovem.loc[1.0, "valor"] == -500
    assert jovem.loc[20.0, "valor"] == -500
    assert jovem.loc[21.0, "valor"] == -400
    assert jovem.loc[50.0, "valor"] == -300
    assert jovem.loc[99.9, "valor"] == -100
    total = t[(t["dataset_id"] == scf_2025.DS_NW) & (t["faixa_idade"] == "total")]
    assert total["valor"].iloc[0] == -500  # P1 geral: a família 1 pesa 500 de ~3800


def test_extrair_total_usa_wgt_sobre_os_implicates_empilhados(tmp_path: Path) -> None:
    staging = _extrair(tmp_path)
    t = ler_distribuicoes(staging)
    df = _sintetico()
    esperado = scf_2025.percentil_ponderado(
        df["NORMINC"].to_numpy(float), df["WGT"].to_numpy(float), scf_2025.PERCENTIS
    )
    total = t[(t["dataset_id"] == scf_2025.DS_INC) & (t["faixa_idade"] == "total")]
    assert list(total["valor"]) == list(esperado)


def test_celulas_contam_familias_por_implicate(tmp_path: Path) -> None:
    staging = _extrair(tmp_path)
    todas = pq.read_table(staging / "scf_celulas.parquet").to_pandas()
    assert all(col in todas.columns for col in RASTREABILIDADE_AUXILIAR)
    assert todas[list(RASTREABILIDADE_AUXILIAR)].notna().all().all()
    assert set(todas["fonte"]) == {"FED_SCF_2025"}  # id em fontes.csv
    assert len(todas) == 4 * 7 * 6  # 5 implicates + a linha das imputações empilhadas
    c = todas[todas["implicate"].notna()]
    por = c.set_index(["dataset_id", "faixa_idade", "implicate"])["n_familias"]
    assert por[(scf_2025.DS_NW, "total", 1)] == 11
    assert por[(scf_2025.DS_INC, "<35", 3)] == 1
    assert por[(scf_2025.DS_NW, "55-64", 5)] == 2
    peso = c.set_index(["dataset_id", "faixa_idade", "implicate"])["peso"]
    assert peso[(scf_2025.DS_NW, "<35", 2)] == 100.0


# validar contra a Tabela A.2


def _tabela_a2(tmp_path: Path, ajuste: dict[tuple[str, float], float] | None = None) -> Path:
    staging = _extrair(tmp_path)
    t = ler_distribuicoes(staging)
    referencias = {scf_2025.DS_NW: scf_2025.A2_NW, scf_2025.DS_INC: scf_2025.A2_INC}
    referencias[scf_2025.DS_FIN] = scf_2025.REF_FIN
    referencias[scf_2025.DS_LIQ] = scf_2025.REF_LIQ
    for ds, ref in referencias.items():
        for p, v in ref.items():
            fator = (ajuste or {}).get((ds, p), 1.0)
            sel = (t["dataset_id"] == ds) & (t["faixa_idade"] == "total") & (t["percentil_sup"] == p)
            t.loc[sel, "valor"] = v * fator
    gravar_distribuicao(t, staging, scf_2025.ID)
    return staging


def test_validar_passa_dentro_da_tolerancia(tmp_path: Path) -> None:
    staging = _tabela_a2(tmp_path, {(scf_2025.DS_NW, 50): 1.0049, (scf_2025.DS_INC, 20): 0.9951})
    assert scf_2025.validar(staging) == []


def test_validar_falha_fora_da_tolerancia(tmp_path: Path) -> None:
    staging = _tabela_a2(tmp_path, {(scf_2025.DS_NW, 90): 1.006, (scf_2025.DS_INC, 60): 0.99})
    falhas = scf_2025.validar(staging)
    assert {f.checagem for f in falhas} == {"scf_tabela_a2"}
    assert len(falhas) == 2
    assert any("2539200" in f.detalhe and "P90" in f.detalhe for f in falhas)


def test_validar_falha_sem_os_datasets(tmp_path: Path) -> None:
    staging = _tabela_a2(tmp_path)
    t = ler_distribuicoes(staging)
    gravar_distribuicao(t[t["dataset_id"] == scf_2025.DS_NW], staging, scf_2025.ID)
    falhas = scf_2025.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [
        ("tabela_ausente", scf_2025.DS_INC),
        ("tabela_ausente", scf_2025.DS_FIN),
        ("tabela_ausente", scf_2025.DS_LIQ),
    ]
    vazias = scf_2025.validar(tmp_path / "vazio")
    assert [(f.checagem, f.chave) for f in vazias] == [
        ("tabela_ausente", scf_2025.DS_NW),
        ("tabela_ausente", scf_2025.DS_INC),
        ("tabela_ausente", scf_2025.DS_FIN),
        ("tabela_ausente", scf_2025.DS_LIQ),
    ]


def test_validar_acusa_percentil_da_a2_ausente(tmp_path: Path) -> None:
    staging = _tabela_a2(tmp_path)
    t = ler_distribuicoes(staging)
    sem_p90 = ~(
        (t["dataset_id"] == scf_2025.DS_INC) & (t["faixa_idade"] == "total") & (t["percentil_sup"] == 90)
    )
    gravar_distribuicao(t[sem_p90], staging, scf_2025.ID)
    falhas = scf_2025.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("scf_tabela_a2", f"{scf_2025.DS_INC}|total|P90")]
    assert "ausente" in falhas[0].detalhe


# cauda: só percentis com pelo menos 30 famílias além do corte


def _percentis(t: pd.DataFrame, ds: str, faixa: str) -> list[float]:
    return sorted(t[(t["dataset_id"] == ds) & (t["faixa_idade"] == faixa)]["percentil_sup"])


def test_cauda_superior_exige_30_familias_distintas_acima_do_corte() -> None:
    # 60 famílias de peso igual: o P(p) é a família ceil(0,6p); acima dela ficam 60 - ceil(0,6p).
    # >= 30 famílias acima <=> p <= 50. Contar linhas (5 por família) deixaria passar até ~P90.
    t = scf_2025.distribuicoes(_familias(60))
    assert _percentis(t, scf_2025.DS_INC, "total") == [float(p) for p in range(1, 51)]
    for faixa in FAIXAS[1:]:  # 10 famílias por classe: nenhum percentil tem 30 acima
        assert _percentis(t, scf_2025.DS_INC, faixa) == []


def test_patrimonio_exige_tambem_30_familias_abaixo_ou_iguais_ao_corte() -> None:
    # <= corte: ceil(0,6p) famílias; >= 30 <=> p >= 49. Com a cauda superior (p <= 50): P49 e P50.
    t = scf_2025.distribuicoes(_familias(60))
    assert _percentis(t, scf_2025.DS_NW, "total") == [49.0, 50.0]


def test_celulas_registram_percentis_disponiveis_e_motivo() -> None:
    c = scf_2025.celulas(_familias(60))
    agregadas = c[c["implicate"].isna()].set_index(["dataset_id", "faixa_idade"])
    assert len(agregadas) == 4 * 7
    inc = agregadas.loc[(scf_2025.DS_INC, "total")]
    assert (inc["n_familias"], inc["peso"]) == (60, 300.0)
    assert (inc["percentil_min_disponivel"], inc["percentil_max_disponivel"]) == (1.0, 50.0)
    assert inc["n_percentis_disponiveis"] == 50
    assert inc["motivo"] == "menos de 30 famílias acima do corte"
    assert inc["percentis_omitidos"].startswith("P51,P52,") and inc["percentis_omitidos"].endswith(
        "P99.5,P99.9"
    )
    nw = agregadas.loc[(scf_2025.DS_NW, "total")]
    assert (nw["percentil_min_disponivel"], nw["percentil_max_disponivel"]) == (49.0, 50.0)
    assert nw["motivo"] == (
        "menos de 30 famílias abaixo ou iguais ao corte; menos de 30 famílias acima do corte"
    )
    jovem = agregadas.loc[(scf_2025.DS_INC, "<35")]
    assert jovem["n_percentis_disponiveis"] == 0
    assert pd.isna(jovem["percentil_max_disponivel"])
    completas = scf_2025.celulas(_familias(60), min_familias=0)
    completas = completas[completas["implicate"].isna()]
    assert completas["motivo"].isna().all()
    assert (completas["n_percentis_disponiveis"] == len(scf_2025.PERCENTIS)).all()


def test_notas_da_renda_dizem_renda_usual_de_2024_em_dolares_de_2025(tmp_path: Path) -> None:
    t = ler_distribuicoes(_extrair(tmp_path))
    inc = t[t["dataset_id"] == scf_2025.DS_INC]
    assert inc["notas"].str.contains("renda usual de 2024 em US$ de 2025", regex=False).all()


def test_referencias_a2_conferem_com_o_csv_do_pacote() -> None:
    pdf = ler_csv_distribuicao(raiz_repositorio() / "distribuicoes_extraidas_pdf.csv", com_verificacao=True)
    for ds, ref in (("FED_SCF_2025_NW_CUT", scf_2025.A2_NW), ("FED_SCF_2025_INC_CUT", scf_2025.A2_INC)):
        linhas = pdf[(pdf["dataset_id"] == ds) & (pdf["estatistica"] == "limite_superior")]
        assert linhas["verificacao"].str.startswith("verificado").all()
        assert {
            float(p): float(v) for p, v in zip(linhas["percentil_sup"], linhas["valor"], strict=True)
        } == ref


def test_registry_descobre_scf_2025() -> None:
    fonte = registry.descobrir()["scf_2025"]
    assert fonte.datasets == (
        "FED_SCF_2025_MICRO_NW",
        "FED_SCF_2025_MICRO_INC",
        "FED_SCF_2025_MICRO_FIN",
        "FED_SCF_2025_MICRO_LIQ",
    )
    assert [a.nome for a in fonte.arquivos] == ["scfp2025excel.zip"]
    assert fonte.arquivos[0].url == "https://www.federalreserve.gov/econres/files/scfp2025excel.zip"
    assert fonte.arquivos[0].fonte_id == "FED_SCF_2025"
    assert fonte.validar is scf_2025.validar


# ativos financeiros (FIN) e contas de transação (LIQ)

ZIP_REAL = raiz_repositorio() / "data" / "raw" / scf_2025.NOME_ZIP
ESTOQUES_NOVOS = [(scf_2025.DS_FIN, "FIN"), (scf_2025.DS_LIQ, "LIQ")]


@pytest.mark.parametrize(("ds", "coluna"), ESTOQUES_NOVOS)
def test_fin_liq_percentis_batem_com_calculo_direto_do_csv_e_sao_monotonicos(
    tmp_path: Path, ds: str, coluna: str
) -> None:
    t = ler_distribuicoes(_extrair(tmp_path))
    df = _sintetico()
    for faixa, agecl in [("total", None), ("<35", 1), ("55-64", 4), ("75+", 6)]:
        g = df if agecl is None else df[df["AGECL"] == agecl]
        esperado = scf_2025.percentil_ponderado(
            g[coluna].to_numpy(float), g["WGT"].to_numpy(float), scf_2025.PERCENTIS
        )
        obtido = t[(t["dataset_id"] == ds) & (t["faixa_idade"] == faixa)]
        assert list(obtido["valor"]) == list(esperado)
        assert obtido["valor"].is_monotonic_increasing
        assert list(obtido["percentil_sup"]) == list(scf_2025.PERCENTIS)


def test_fin_liq_valor_zero_entra_como_zero_sem_descartar(tmp_path: Path) -> None:
    t = ler_distribuicoes(_extrair(tmp_path))
    jovem = t[(t["dataset_id"] == scf_2025.DS_LIQ) & (t["faixa_idade"] == "<35")]
    assert (jovem["valor"] == 0).all()  # a única família da classe tem LIQ = 0
    assert len(jovem) == len(scf_2025.PERCENTIS)


@pytest.mark.parametrize(("ds", "coluna"), ESTOQUES_NOVOS)
def test_fracao_zero_e_ponderada_por_wgt_e_vai_em_celulas_e_notas(
    tmp_path: Path, ds: str, coluna: str
) -> None:
    staging = _extrair(tmp_path)
    df = _sintetico()
    cel = pq.read_table(staging / "scf_celulas.parquet").to_pandas()
    agregadas = cel[cel["implicate"].isna()].set_index(["dataset_id", "faixa_idade"])
    esperada = df.loc[df[coluna] == 0, "WGT"].sum() / df["WGT"].sum()
    assert agregadas.loc[(ds, "total"), "fracao_zero"] == pytest.approx(esperada)
    assert 0 < esperada < 1
    assert agregadas.loc[(ds, "<35"), "fracao_zero"] == 1.0
    assert agregadas.loc[(ds, "35-44"), "fracao_zero"] == pytest.approx(
        df[df["AGECL"] == 2].pipe(lambda g: g.loc[g[coluna] == 0, "WGT"].sum() / g["WGT"].sum())
    )
    assert cel[cel["implicate"].notna()]["fracao_zero"].isna().all()
    t = ler_distribuicoes(staging)
    total = t[(t["dataset_id"] == ds) & (t["faixa_idade"] == "total")]
    assert total["notas"].str.contains(f"{esperada:.2%} das familias da celula tem valor zero").all()
    assert total["notas"].str.contains("bulletin.macro.txt").all()


def test_fracao_zero_nulos_fora_dos_estoques_novos_nao_quebram_celulas() -> None:
    c = scf_2025.celulas(_familias(60), min_familias=0)
    agregadas = c[c["implicate"].isna()]
    assert (agregadas["fracao_zero"] == 0.0).all()


@pytest.mark.parametrize(
    ("ds", "ref"), [(scf_2025.DS_FIN, scf_2025.REF_FIN), (scf_2025.DS_LIQ, scf_2025.REF_LIQ)]
)
def test_validar_acusa_fin_liq_fora_da_referencia(tmp_path: Path, ds: str, ref: dict[float, float]) -> None:
    staging = _tabela_a2(tmp_path)
    assert scf_2025.validar(staging) == []
    t = ler_distribuicoes(staging)
    sel = (t["dataset_id"] == ds) & (t["faixa_idade"] == "total") & (t["percentil_sup"] == 50.0)
    t.loc[sel, "valor"] = ref[50.0] * 1.01
    gravar_distribuicao(t, staging, scf_2025.ID)
    falhas = scf_2025.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("scf_tabela_a2", f"{ds}|total|P50")]


@pytest.mark.skipif(not ZIP_REAL.exists(), reason="data/raw/scfp2025excel.zip ausente")
def test_csv_real_fin_liq_conferem_com_referencia_e_calculo_direto(tmp_path: Path) -> None:
    staging = tmp_path / "staging"
    scf_2025.extrair_de(ZIP_REAL, staging)
    with zipfile.ZipFile(ZIP_REAL) as z, z.open(scf_2025.MEMBRO_CSV) as f:
        bruto = pd.read_csv(f, usecols=["WGT", "FIN", "LIQ"])
    t = ler_distribuicoes(staging)
    assert scf_2025.validar(staging) == []
    for ds, coluna, ref in [
        (scf_2025.DS_FIN, "FIN", scf_2025.REF_FIN),
        (scf_2025.DS_LIQ, "LIQ", scf_2025.REF_LIQ),
    ]:
        g = t[(t["dataset_id"] == ds) & (t["faixa_idade"] == "total")].set_index("percentil_sup")["valor"]
        direto = scf_2025.percentil_ponderado(
            bruto[coluna].to_numpy(float), bruto["WGT"].to_numpy(float), list(ref)
        )
        assert list(direto) == list(ref.values())
        assert [g.loc[p] for p in ref] == list(ref.values())
        assert g.is_monotonic_increasing
        assert list(g.index) == list(scf_2025.PERCENTIS)  # topo P99.5 e P99.9 incluídos
    cel = pq.read_table(staging / "scf_celulas.parquet").to_pandas()
    tot = cel[cel["implicate"].isna() & (cel["faixa_idade"] == "total")].set_index("dataset_id")
    for ds, coluna in ESTOQUES_NOVOS:
        esperado = bruto.loc[bruto[coluna] == 0, "WGT"].sum() / bruto["WGT"].sum()
        assert tot.loc[ds, "fracao_zero"] == pytest.approx(esperado)
        assert 0.005 < esperado < 0.03
