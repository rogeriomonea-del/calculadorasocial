"""Faixas de rendimento total da Tab8 (Grandes Números DIRPF 2025, AC 2024) contra a planilha bruta."""

from __future__ import annotations

import json
from pathlib import Path

import openpyxl  # type: ignore[import-untyped]
import pandas as pd
import pytest

from calc_data import registry
from calc_data.erros import LayoutInesperado
from calc_data.paths import raw_dir
from calc_data.sources import rfb_gn_faixas as fx
from calc_data.sources import rfb_grandes_numeros as gn

XLSX = raw_dir() / gn.ARQUIVO.nome
pytestmark = pytest.mark.skipif(not XLSX.exists(), reason=f"planilha bruta ausente: {XLSX}")


@pytest.fixture(scope="module")
def staging(tmp_path_factory: pytest.TempPathFactory) -> Path:
    d = tmp_path_factory.mktemp("faixas")
    fx.extrair_de(XLSX, d)
    gn.extrair_de(XLSX, d)
    return d


@pytest.fixture(scope="module")
def tabela(staging: Path) -> pd.DataFrame:
    return pd.read_parquet(staging / f"{fx.TABELA}.parquet")


@pytest.fixture(scope="module")
def bruto() -> list[tuple[object, ...]]:
    livro = openpyxl.load_workbook(XLSX, read_only=True, data_only=True)
    try:
        return [r for r in livro["Tab8"].iter_rows(min_row=3, max_col=4, values_only=True) if r[0]]
    finally:
        livro.close()


def test_registry_descobre_a_fonte() -> None:
    assert registry.descobrir()["rfb_gn_faixas"] is fx.FONTE


def test_limites_das_faixas() -> None:
    assert fx.limites("Até 1/2") == (0.0, 0.5)
    assert fx.limites("De 1/2 a 1") == (0.5, 1.0)
    assert fx.limites("De 80 a 160") == (80.0, 160.0)
    assert fx.limites("Mais de 320") == (320.0, None)


def test_rastreabilidade_e_linhas(tabela: pd.DataFrame) -> None:
    assert len(tabela) == 952 + 17
    for c in ("dataset_id", "ano_ref", "fonte", "url", "localizacao"):
        assert tabela[c].notna().all()
    assert set(tabela["fonte"]) == {"RFB_GN_AC2024"}
    assert set(tabela["ano_ref"]) == {2024}


def test_contagens_das_celulas_iguais_a_planilha(
    tabela: pd.DataFrame, bruto: list[tuple[object, ...]]
) -> None:
    cel = tabela[tabela["recorte_geo"] != gn.BRASIL].set_index(["tipo_formulario", "recorte_geo", "faixa"])
    for form, uf, faixa, qtde in bruto:
        n = cel.loc[(form, uf, faixa), "n_declarantes"]
        if qtde == "x":
            assert pd.isna(n)
        else:
            assert int(n) == qtde


def test_celulas_suprimidas_sao_nulas_e_marcadas(
    tabela: pd.DataFrame, bruto: list[tuple[object, ...]]
) -> None:
    sup = tabela[(tabela["recorte_geo"] != gn.BRASIL) & tabela["suprimido"]]
    assert len(sup) == sum(1 for r in bruto if r[3] == "x") == 3
    assert sup["n_declarantes"].isna().all()
    assert (sup["n_declarantes"].fillna(-1) != 0).all()


def test_brasil_soma_as_celulas_publicadas_e_fecha_com_a_tab11(
    tabela: pd.DataFrame, bruto: list[tuple[object, ...]], staging: Path
) -> None:
    br = tabela[tabela["recorte_geo"] == gn.BRASIL].set_index("faixa")
    assert list(br.sort_values("ordem").index) == list(fx.FAIXAS_SM)
    for faixa in fx.FAIXAS_SM:
        pub = [r[3] for r in bruto if r[2] == faixa and r[3] != "x"]
        assert int(br.loc[faixa, "n_declarantes"]) == sum(pub)  # type: ignore[arg-type]
        assert int(br.loc[faixa, "n_celulas_suprimidas"]) == sum(
            1 for r in bruto if r[2] == faixa and r[3] == "x"
        )
    b = pd.read_parquet(staging / f"{gn.TABELA}.parquet")
    tab11 = b[(b["dataset_id"] == gn.DATASET_TAB11) & (b["recorte_geo"] == gn.BRASIL)]
    total = int(tab11["n_declarantes"].iloc[0])
    publicados = int(br["n_declarantes"].sum())
    suprimidas = int(br["n_celulas_suprimidas"].sum())
    assert publicados <= total - suprimidas  # cada célula "x" tem pelo menos 1 declarante
    assert publicados + 8 == total  # diferença observada: as 3 células "x" somam 8 declarantes


def test_faixa_mais_alta_e_aberta(tabela: pd.DataFrame) -> None:
    br = tabela[tabela["recorte_geo"] == gn.BRASIL]
    aberta = br[br["aberta"]]
    assert list(aberta["faixa"]) == ["Mais de 320"]
    assert aberta["limite_sup_sm"].isna().all()
    assert br.loc[br["aberta"], "limite_sup_brl_ano"].isna().all()
    assert br.loc[~br["aberta"], "limite_sup_brl_ano"].notna().all()


def test_limites_em_reais_por_salario_minimo_do_bcb(tabela: pd.DataFrame) -> None:
    bruto_sgs = json.loads((XLSX.parent / fx.ARQ_SM.nome).read_text(encoding="utf-8"))
    sm = float(bruto_sgs[0]["valor"])
    assert {float(i["valor"]) for i in bruto_sgs} == {sm} and len(bruto_sgs) == 12
    assert set(tabela["salario_minimo_brl_mes"]) == {sm}
    assert tabela["limite_brl_aproximado"].all()
    assert tabela["texto_cabecalho_faixa"].str.contains("salários mínimos").all()
    br = tabela[tabela["recorte_geo"] == gn.BRASIL].set_index("faixa")
    assert br.loc["De 80 a 160", "limite_inf_brl_ano"] == pytest.approx(80 * sm * 12)
    assert br.loc["De 80 a 160", "limite_sup_brl_ano"] == pytest.approx(160 * sm * 12)
    assert br.loc["Até 1/2", "limite_inf_brl_ano"] == 0
    assert br.loc["Mais de 320", "limite_inf_brl_ano"] == pytest.approx(320 * sm * 12)


def test_salario_minimo_nao_unico_falha(tmp_path: Path) -> None:
    itens = [{"data": f"01/{m:02d}/2024", "valor": "1412.00" if m < 7 else "1500.00"} for m in range(1, 13)]
    p = tmp_path / "sm.json"
    p.write_text(json.dumps(itens), encoding="utf-8")
    with pytest.raises(LayoutInesperado):
        fx.ler_salario_minimo(p)


def test_validar_aceita_extracao(staging: Path) -> None:
    assert fx.validar(staging) == []


def test_validar_aponta_brasil_alterado(staging: Path, tmp_path: Path) -> None:
    t = pd.read_parquet(staging / f"{fx.TABELA}.parquet")
    i = t.index[(t["recorte_geo"] == gn.BRASIL) & (t["faixa"] == "De 80 a 160")][0]
    t.loc[i, "n_declarantes"] = int(t.loc[i, "n_declarantes"]) + 1
    t.to_parquet(tmp_path / f"{fx.TABELA}.parquet", index=False)
    (tmp_path / f"{gn.TABELA}.parquet").write_bytes((staging / f"{gn.TABELA}.parquet").read_bytes())
    assert [f.checagem for f in fx.validar(tmp_path)] == ["faixas_brasil"]
