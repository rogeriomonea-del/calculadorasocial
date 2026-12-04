from pathlib import Path
from typing import Any

import openpyxl
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
import pytest

from calc_data import registry
from calc_data.build import RASTREABILIDADE_AUXILIAR
from calc_data.erros import LayoutInesperado
from calc_data.sources import rfb_grandes_numeros as gn
from calc_data.sources import ufs

FIXTURES = Path(__file__).parent / "fixtures"
# Recorte real da planilha: Tab3 e Tab11 só com as linhas de Acre e Roraima, na ordem original.
XLSX = FIXTURES / "rfb_grandes_numeros" / "gn_recorte_ac_rr.xlsx"
LINHAS_TAB3 = 36  # 16 do Acre + 20 de Roraima (4 com contagem 'x')
LINHAS_TAB11 = 4
VARIAVEIS = {
    "rendimento_tributavel",
    "rendimento_tributacao_exclusiva",
    "rendimento_isento",
    "rendimento_total",
    "bens_e_direitos",
    "dividas_e_onus",
}


def _extrair(caminho: Path, staging: Path) -> pd.DataFrame:
    assert gn.extrair_de(caminho, staging, LINHAS_TAB3, LINHAS_TAB11) == [gn.TABELA]
    return pq.read_table(staging / f"{gn.TABELA}.parquet").to_pandas()


@pytest.fixture(scope="module")
def tabela(tmp_path_factory: pytest.TempPathFactory) -> pd.DataFrame:
    return _extrair(XLSX, tmp_path_factory.mktemp("staging"))


def _linha(t: pd.DataFrame, **filtro: str) -> pd.Series:
    sel = t
    for k, v in filtro.items():
        sel = sel[sel[k] == v]
    assert len(sel) == 1, filtro
    return sel.iloc[0]


def test_registry_descobre_a_fonte() -> None:
    assert registry.descobrir()["rfb_grandes_numeros"] is gn.FONTE
    (arq,) = gn.FONTE.arquivos
    assert arq.fonte_id == "RFB_GN_AC2024"
    assert arq.url.endswith("grandes-numeros-do-irpf-2025-ano-calendario-2024-tabelas/@@download/file")


def test_colunas_e_rotulos(tabela: pd.DataFrame) -> None:
    assert list(tabela.columns[:5]) == list(RASTREABILIDADE_AUXILIAR)
    assert list(tabela.columns) == list(gn.COLUNAS)
    assert set(tabela["estatistica"]) == {"media"}
    assert set(tabela["rotulo"]) == {"referência"}
    assert set(tabela["ano_ref"]) == {2024}
    assert set(tabela["fonte"]) == {"RFB_GN_AC2024"}
    assert set(tabela["variavel"]) == VARIAVEIS
    assert not tabela.duplicated(["dataset_id", "recorte_geo", "faixa_idade", "sexo", "variavel"]).any()


ESTOQUES = {"bens_e_direitos", "dividas_e_onus"}


def test_bens_e_dividas_sao_estoques_a_valor_declarado(tabela: pd.DataFrame) -> None:
    estoques = tabela[tabela["variavel"].isin(ESTOQUES)]
    fluxos = tabela[~tabela["variavel"].isin(ESTOQUES)]
    assert set(estoques["base_preco"]) == {"valor_declarado_31dez2024"}
    assert set(estoques["periodicidade"]) == {"estoque_31dez"}
    assert estoques["notas"].str.contains("custo de aquisição").all()
    assert set(fluxos["base_preco"]) == {"corrente_2024"}
    assert set(fluxos["periodicidade"]) == {"fluxo_anual"}


def test_rendimento_total_avisa_que_inclui_herancas(tabela: pd.DataFrame) -> None:
    nota = (
        "inclui heranças e doações (isentos); não comparável ao RB4, que exclui transferências patrimoniais"
    )
    total = tabela[tabela["variavel"] == "rendimento_total"]
    assert total["notas"].str.contains(nota, regex=False).all()
    outras = tabela[tabela["variavel"] != "rendimento_total"]
    assert not outras["notas"].str.contains("heranças", regex=False).any()
    # a nota da célula suprimida continua lá
    sup = total[total["n_declarantes"].isna() & (total["recorte_geo"] != "Brasil")]
    assert len(sup) and sup["notas"].str.contains("suprimida").all()


def test_celula_da_tab3_vira_media_por_declarante(tabela: pd.DataFrame) -> None:
    # Tab3!A3:E3 = Feminino | 19 a 30 anos | Acre | 6957 | 357453725.34
    r = _linha(
        tabela, recorte_geo="Acre", sexo="feminino", faixa_idade="19-30", variavel="rendimento_tributavel"
    )
    assert r["dataset_id"] == "RFB_GN_AC2024_TAB3"
    assert r["n_declarantes"] == 6957
    assert r["soma"] == 357453725.34
    assert r["valor"] == pytest.approx(357453725.34 / 6957, rel=1e-12)
    assert r["localizacao"] == "Tab3!E3/Tab3!D3"
    total = _linha(
        tabela, recorte_geo="Acre", sexo="feminino", faixa_idade="19-30", variavel="rendimento_total"
    )
    assert total["localizacao"] == "(Tab3!E3+Tab3!M3+Tab3!V3)/Tab3!D3"
    partes = tabela[
        (tabela["recorte_geo"] == "Acre")
        & (tabela["sexo"] == "feminino")
        & (tabela["faixa_idade"] == "19-30")
        & tabela["variavel"].isin(
            ["rendimento_tributavel", "rendimento_tributacao_exclusiva", "rendimento_isento"]
        )
    ]
    assert total["soma"] == pytest.approx(partes["soma"].sum(), rel=1e-12)


def test_contagem_suprimida_vira_media_nula_com_nota(tabela: pd.DataFrame) -> None:
    t3 = tabela[(tabela["dataset_id"] == "RFB_GN_AC2024_TAB3") & (tabela["recorte_geo"] == "Roraima")]
    sup = t3[t3["n_declarantes"].isna()]
    assert len(sup) == 4 * len(VARIAVEIS)
    assert sup["valor"].isna().all()
    assert sup["soma"].notna().all()
    assert sup["notas"].str.contains("suprimida").all()
    assert t3[t3["n_declarantes"].notna()]["valor"].notna().all()


def test_brasil_da_tab3_soma_as_ufs_e_nao_calcula_media_com_contagem_suprimida(tabela: pd.DataFrame) -> None:
    t3 = tabela[tabela["dataset_id"] == "RFB_GN_AC2024_TAB3"]
    filtro = {"sexo": "masculino", "faixa_idade": "41-50", "variavel": "bens_e_direitos"}
    br = _linha(t3, recorte_geo="Brasil", **filtro)
    ac = _linha(t3, recorte_geo="Acre", **filtro)
    rr = _linha(t3, recorte_geo="Roraima", **filtro)
    assert br["n_declarantes"] == ac["n_declarantes"] + rr["n_declarantes"]
    assert br["soma"] == pytest.approx(ac["soma"] + rr["soma"], rel=1e-12)
    assert br["valor"] == pytest.approx(br["soma"] / br["n_declarantes"], rel=1e-12)
    assert "não publica" in br["notas"]
    grupos_x = t3[(t3["recorte_geo"] != "Brasil") & t3["n_declarantes"].isna()][["sexo", "faixa_idade"]]
    for sexo, faixa in grupos_x.drop_duplicates().itertuples(index=False):
        b = _linha(t3, recorte_geo="Brasil", sexo=sexo, faixa_idade=faixa, variavel="rendimento_total")
        assert pd.isna(b["n_declarantes"]) and pd.isna(b["valor"])


def test_tab11_da_total_por_uf_e_brasil(tabela: pd.DataFrame) -> None:
    t11 = tabela[tabela["dataset_id"] == "RFB_GN_AC2024_TAB11"]
    assert set(t11["sexo"]) == {"total"} and set(t11["faixa_idade"]) == {"total"}
    assert sorted(set(t11["recorte_geo"])) == ["Acre", "Brasil", "Roraima"]
    ac = _linha(t11, recorte_geo="Acre", variavel="rendimento_tributavel")
    # Tab11!C3 (Completo, Acre) = 42306; a linha do Simplificado do Acre é a 5 no recorte.
    assert ac["localizacao"] == "Tab11!(D3+D5)/(C3+C5)"
    assert ac["n_declarantes"] > 42306
    br = _linha(t11, recorte_geo="Brasil", variavel="rendimento_tributavel")
    assert br["localizacao"] == "Tab11!SUM(D3:D6)/SUM(C3:C6)"
    assert (
        br["n_declarantes"]
        == t11[t11["recorte_geo"] != "Brasil"].drop_duplicates("recorte_geo")["n_declarantes"].sum()
    )


def test_numero_de_linhas(tabela: pd.DataFrame) -> None:
    t3 = tabela[tabela["dataset_id"] == "RFB_GN_AC2024_TAB3"]
    grupos = t3[t3["recorte_geo"] != "Brasil"][["sexo", "faixa_idade"]].drop_duplicates()
    assert len(t3) == (LINHAS_TAB3 + len(grupos)) * len(VARIAVEIS)
    assert len(tabela) - len(t3) == 3 * len(VARIAVEIS)


def _alterado(tmp_path: Path, aba: str, celula: str, valor: Any) -> Path:
    wb = openpyxl.load_workbook(XLSX)
    wb[aba][celula] = valor
    destino = tmp_path / "alterado.xlsx"
    wb.save(destino)
    return destino


@pytest.mark.parametrize(
    ("aba", "celula", "valor", "mensagem"),
    [
        ("Tab3", "A1", "Tabela 3 - outra coisa", "Tabela 3 - Resumo das declarações por gênero"),
        ("Tab3", "E2", "rendimento_tributavel", "rendimento_tributavel_total"),
        ("Tab3", "BY2", "coluna_nova", "76 colunas"),
        ("Tab11", "C2", "qtde", "qtde_contribuintes"),
        ("Tab3", "A5", "Outro", "genero 'Outro'"),
        ("Tab3", "B5", "18 a 25 anos", "faixa_etaria '18 a 25 anos'"),
        ("Tab3", "C5", "Atlântida", "uf 'Atlântida'"),
        ("Tab3", "D5", "-", "qtde_contribuintes"),
        ("Tab3", "E5", "n/d", "rendimento_tributavel_total"),
        ("Tab3", "A39", "Feminino", "esperadas 36 linhas de dados, vieram 37"),
        ("Tab3", "A40", "Feminino", "linha 39 vazia antes da linha 40"),
    ],
)
def test_layout_inesperado(tmp_path: Path, aba: str, celula: str, valor: Any, mensagem: str) -> None:
    with pytest.raises(LayoutInesperado, match=mensagem):
        _extrair(_alterado(tmp_path, aba, celula, valor), tmp_path / "staging")


def test_layout_recusa_chave_repetida(tmp_path: Path) -> None:
    wb = openpyxl.load_workbook(XLSX)
    ws = wb["Tab3"]
    for col in ("A", "B", "C"):
        ws[f"{col}4"] = ws[f"{col}3"].value
    wb.save(tmp_path / "dup.xlsx")
    with pytest.raises(LayoutInesperado, match="repetid"):
        _extrair(tmp_path / "dup.xlsx", tmp_path / "staging")


def test_layout_recusa_aba_ausente(tmp_path: Path) -> None:
    wb = openpyxl.load_workbook(XLSX)
    del wb["Tab11"]
    wb.save(tmp_path / "sem.xlsx")
    with pytest.raises(LayoutInesperado, match="Tab11"):
        _extrair(tmp_path / "sem.xlsx", tmp_path / "staging")


def test_numero_de_linhas_padrao_e_o_da_planilha_completa(tmp_path: Path) -> None:
    with pytest.raises(LayoutInesperado, match=r"Tab3: esperadas 629 linhas de dados, vieram 36"):
        gn.extrair_de(XLSX, tmp_path)


def _staging(tmp_path: Path) -> Path:
    staging = tmp_path / "staging"
    _extrair(XLSX, staging)
    return staging


def _reescrever(staging: Path, t: pd.DataFrame) -> None:
    pq.write_table(pa.Table.from_pandas(t, preserve_index=False), staging / f"{gn.TABELA}.parquet")


def test_validar_aceita_extracao(tmp_path: Path) -> None:
    assert gn.validar(_staging(tmp_path)) == []


def test_validar_sem_tabela_falha_tabela_ausente(tmp_path: Path) -> None:
    falhas = gn.validar(tmp_path)
    assert [(f.checagem, f.chave) for f in falhas] == [("tabela_ausente", "benchmarks_irpf")]


def test_validar_aponta_tab3_que_nao_fecha_com_tab11(tmp_path: Path) -> None:
    staging = _staging(tmp_path)
    t = pq.read_table(staging / f"{gn.TABELA}.parquet").to_pandas()
    i = t.index[
        (t["dataset_id"] == "RFB_GN_AC2024_TAB3")
        & (t["recorte_geo"] == "Acre")
        & (t["variavel"] == "dividas_e_onus")
    ][0]
    t.loc[i, "soma"] += 1000.0
    t.loc[i, "valor"] = t.loc[i, "soma"] / t.loc[i, "n_declarantes"]
    _reescrever(staging, t)
    falhas = gn.validar(staging)
    assert t.loc[i, ["sexo", "faixa_idade"]].tolist() == ["feminino", "19-30"]
    assert sorted((f.checagem, f.chave) for f in falhas) == [
        ("gn_brasil_tab3", "feminino|19-30|dividas_e_onus"),
        ("gn_tab3_tab11", "Acre|dividas_e_onus"),
    ]


def test_validar_aponta_media_que_nao_e_soma_sobre_n(tmp_path: Path) -> None:
    staging = _staging(tmp_path)
    t = pq.read_table(staging / f"{gn.TABELA}.parquet").to_pandas()
    t.loc[0, "valor"] = t.loc[0, "valor"] * 2
    _reescrever(staging, t)
    assert [f.checagem for f in gn.validar(staging)] == ["gn_media"]


def test_validar_aponta_estatistica_que_nao_e_media(tmp_path: Path) -> None:
    staging = _staging(tmp_path)
    t = pq.read_table(staging / f"{gn.TABELA}.parquet").to_pandas()
    t.loc[0, "estatistica"] = "limite_superior"
    _reescrever(staging, t)
    assert [f.checagem for f in gn.validar(staging)] == ["gn_so_medias"]


def test_validar_confere_nomes_de_uf_com_ufs_parquet(tmp_path: Path) -> None:
    staging = _staging(tmp_path)
    t = ufs.ler_estados(FIXTURES / "ufs" / "estados.json", 2026)
    t.loc[t["nome"] == "Roraima", "nome"] = "Roraima (RR)"
    pq.write_table(pa.Table.from_pandas(t, preserve_index=False), staging / "ufs.parquet")
    falhas = gn.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("gn_ufs", "Roraima")]
