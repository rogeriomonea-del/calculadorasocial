import shutil
from pathlib import Path

import pandas as pd
import pytest

from calc_data import registry
from calc_data.erros import LayoutInesperado
from calc_data.schema import ler_distribuicoes
from calc_data.sources import pip_100bin

from .test_sidra_7438 import comparar_com_pacote

# Recorte real de world_100bin.csv: BRA 2022 e USA 2022 (100 percentis cada) e 2 linhas de AGO 2000.
FIXTURE = Path(__file__).parent / "fixtures" / "pip_100bin" / "pip_world_100bin.csv"


def _extrair(tmp_path: Path, csv: Path = FIXTURE) -> pd.DataFrame:
    raw = tmp_path / "raw"
    raw.mkdir(exist_ok=True)
    shutil.copyfile(csv, raw / pip_100bin.ARQUIVO.nome)
    staging = tmp_path / "staging"
    assert pip_100bin.extrair(raw, staging) == ["distribuicoes/pip_100bin"]
    return ler_distribuicoes(staging)


def _alterado(tmp_path: Path, trocar: str, por: str, *, so_primeira: bool = False) -> Path:
    texto = FIXTURE.read_text(encoding="utf-8")
    assert trocar in texto
    destino = tmp_path / "alterado.csv"
    destino.write_text(texto.replace(trocar, por, 1 if so_primeira else -1), encoding="utf-8")
    return destino


def test_fonte_registrada_com_dataset() -> None:
    f = registry.descobrir()["pip_100bin"]
    assert f.datasets == ("WB_PIP_PERCENTILES_2021PPP",)
    assert [(a.url, a.fonte_id, a.grande) for a in f.arquivos] == [
        (
            "https://datacatalogfiles.worldbank.org/ddh-published/0063646/DR0090357/world_100bin.csv",
            "WB_PIP_PCT",
            True,
        )
    ]


def test_extrai_o_mesmo_que_o_pacote(tmp_path: Path) -> None:
    saida = _extrair(tmp_path)
    assert len(saida) == 2 * 99  # BRA e USA 2022; P100 não tem limite superior; AGO fora
    assert set(saida["verificacao"]) == {pip_100bin.VERIFICACAO}
    comparar_com_pacote(saida, "WB_PIP_PERCENTILES_2021PPP", ["pais", "ano_ref"])


def test_colunas_diferentes_levantam_layout(tmp_path: Path) -> None:
    csv = _alterado(tmp_path, "welfare_share,quantile", "welfare_share,threshold", so_primeira=True)
    with pytest.raises(LayoutInesperado, match="quantile"):
        _extrair(tmp_path, csv)


def test_reporting_level_nao_nacional_levanta_layout(tmp_path: Path) -> None:
    csv = _alterado(tmp_path, "BRA,2022,national,", "BRA,2022,urban,", so_primeira=True)
    with pytest.raises(LayoutInesperado, match="urban"):
        _extrair(tmp_path, csv)


def test_dois_welfare_type_no_mesmo_ano_levantam_layout(tmp_path: Path) -> None:
    csv = _alterado(tmp_path, "USA,2022,national,income,1,", "USA,2022,national,consumption,1,")
    with pytest.raises(LayoutInesperado, match="welfare_type"):
        _extrair(tmp_path, csv)


def test_outro_pais_nao_e_checado(tmp_path: Path) -> None:
    csv = _alterado(tmp_path, "AGO,2000,national,", "AGO,2000,urban,")
    assert len(_extrair(tmp_path, csv)) == 2 * 99


def test_quantile_vazio_fora_do_p100_levanta_layout(tmp_path: Path) -> None:
    linhas = FIXTURE.read_text(encoding="utf-8").splitlines()
    i = next(i for i, li in enumerate(linhas) if li.startswith("BRA,2022,national,income,50,"))
    campos = linhas[i].split(",")
    campos[8] = ""
    linhas[i] = ",".join(campos)
    csv = tmp_path / "vazio.csv"
    csv.write_text("\n".join(linhas) + "\n", encoding="utf-8")
    with pytest.raises(LayoutInesperado, match="percentile=50"):
        _extrair(tmp_path, csv)


def test_percentil_faltando_levanta_layout(tmp_path: Path) -> None:
    linhas = [
        li
        for li in FIXTURE.read_text(encoding="utf-8").splitlines()
        if not li.startswith("USA,2022,national,income,37,")
    ]
    csv = tmp_path / "faltando.csv"
    csv.write_text("\n".join(linhas) + "\n", encoding="utf-8")
    with pytest.raises(LayoutInesperado, match="USA 2022"):
        _extrair(tmp_path, csv)
