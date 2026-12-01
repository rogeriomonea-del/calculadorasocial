import shutil
from pathlib import Path

import openpyxl
import pandas as pd
import pytest

from calc_data import registry
from calc_data.erros import LayoutInesperado
from calc_data.schema import ler_distribuicoes
from calc_data.sources import census_t6

from .test_sidra_7438 import comparar_com_pacote

# A table6.xlsx publicada inteira (29 KB): 1967-2025, 2013 e 2017 em dobro.
FIXTURE = Path(__file__).parent / "fixtures" / "census_t6" / "census_t6.xlsx"


def _extrair(tmp_path: Path, xlsx: Path = FIXTURE) -> pd.DataFrame:
    raw = tmp_path / "raw"
    raw.mkdir(exist_ok=True)
    shutil.copyfile(xlsx, raw / census_t6.ARQUIVO.nome)
    staging = tmp_path / "staging"
    assert census_t6.extrair(raw, staging) == ["distribuicoes/census_t6"]
    return ler_distribuicoes(staging)


def _alterada(tmp_path: Path, celula: str, valor: object) -> Path:
    wb = openpyxl.load_workbook(FIXTURE)
    wb.active[celula] = valor
    destino = tmp_path / "alterada.xlsx"
    wb.save(destino)
    return destino


def test_fonte_registrada_com_dataset() -> None:
    f = registry.descobrir()["census_t6"]
    assert f.datasets == ("CENSUS_P60_289_T6",)
    assert [(a.url, a.fonte_id) for a in f.arquivos] == [
        ("https://www2.census.gov/programs-surveys/demo/tables/p60/289/table6.xlsx", "CENSUS_P60_289_T6")
    ]


def test_extrai_o_mesmo_que_o_pacote(tmp_path: Path) -> None:
    saida = _extrair(tmp_path)
    assert len(saida) == 58 * 10  # 1967-2025 sem 1974 (como no pacote), uma linha por ano
    assert set(saida["verificacao"]) == {census_t6.VERIFICACAO}
    comparar_com_pacote(saida, "CENSUS_P60_289_T6", ["dataset_id"])


def test_2013_e_2017_mantem_a_metodologia_nova_com_o_valor_antigo_nas_notas(tmp_path: Path) -> None:
    saida = _extrair(tmp_path)
    for ano, nova, antiga, p50_antigo in (
        (2013, "2013 4", "2013 5", "69470"),
        (2017, "2017 3", "2017", "78900"),
    ):
        do_ano = saida[saida["ano_ref"] == ano]
        assert len(do_ano) == 10
        assert do_ano["localizacao"].str.endswith(f"(linha '{nova}')").all()
        p50 = do_ano[do_ano["percentil_sup"] == 50].iloc[0]
        assert p50["notas"].endswith(f"serie antiga (linha '{antiga}') = {p50_antigo}")


def test_linha_de_1974_fica_fora_e_e_registrada(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    saida = _extrair(tmp_path)
    assert 1974 not in set(saida["ano_ref"])
    assert "1974 20, 21" in capsys.readouterr().err


def test_rotulo_de_ano_desconhecido_levanta_layout(tmp_path: Path) -> None:
    with pytest.raises(LayoutInesperado, match="1973 99, 100"):
        _extrair(tmp_path, _alterada(tmp_path, "A62", "1973 99, 100"))


@pytest.mark.parametrize(
    ("celula", "valor", "trecho"),
    [
        ("A2", "Table 6.\nSelected Measures of Household Income Dispersion: 1967 to 2024", "Table 6"),
        ("A3", "(Income in 2024 dollars, adjusted using the C-CPI-U)", "2025 dollars"),
        ("F7", "Median", "50th percentile"),
        ("K7", "99th percentile", "95th percentile"),
    ],
)
def test_ancora_diferente_levanta_layout(tmp_path: Path, celula: str, valor: str, trecho: str) -> None:
    with pytest.raises(LayoutInesperado, match=trecho):
        census_t6.ler_table6(_alterada(tmp_path, celula, valor))


def test_aba_diferente_levanta_layout(tmp_path: Path) -> None:
    wb = openpyxl.load_workbook(FIXTURE)
    wb.active.title = "Table 6"
    destino = tmp_path / "aba.xlsx"
    wb.save(destino)
    with pytest.raises(LayoutInesperado, match="table6"):
        census_t6.ler_table6(destino)


def test_ano_faltando_levanta_layout(tmp_path: Path) -> None:
    with pytest.raises(LayoutInesperado, match="1992"):
        census_t6.ler_table6(_alterada(tmp_path, "A43", None))


def test_ano_duplicado_depois_das_quebras_levanta_layout(tmp_path: Path) -> None:
    wb = openpyxl.load_workbook(FIXTURE)
    ws = wb.active
    assert ws["A9"].value == "2024 1"
    ws.insert_rows(10)
    ws["A10"] = "2024"
    for col in census_t6.COLUNAS_PERCENTIL:
        ws[f"{col}10"] = ws[f"{col}9"].value
    destino = tmp_path / "dup.xlsx"
    wb.save(destino)
    with pytest.raises(LayoutInesperado, match="2024"):
        _extrair(tmp_path, destino)


def test_1974_e_excluido_conhecido_e_nao_pode_ser_emitido(tmp_path: Path) -> None:
    # Se a linha de 1974 passasse a casar com o padrão, ela seria emitida: a completude conta as
    # linhas emitidas e 1974 é exclusão conhecida, então isso tem de levantar, não passar calado.
    with pytest.raises(LayoutInesperado, match="1974"):
        _extrair(tmp_path, _alterada(tmp_path, "A61", "1974"))


def test_1974_excluido_conhecido_precisa_estar_no_arquivo(tmp_path: Path) -> None:
    with pytest.raises(LayoutInesperado, match="excluídos conhecidos"):
        census_t6.ler_table6(_alterada(tmp_path, "A61", None))
