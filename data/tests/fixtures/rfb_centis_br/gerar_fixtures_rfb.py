"""Gera as fixtures pequenas das fontes RFB a partir dos arquivos reais baixados por `calc-data fetch`.

Uso (de `data/`): uv run python tests/fixtures/rfb_centis_br/gerar_fixtures_rfb.py <raw_dir>

Cada fixture é um recorte real: linhas 1-7 inteiras (cabeçalho, com as âncoras de layout) e, nas
linhas de dados, só as colunas que as fontes leem; as demais células ficam vazias.
"""

from __future__ import annotations

import sys
from pathlib import Path

import openpyxl
from openpyxl.utils import column_index_from_string

AQUI = Path(__file__).resolve().parent
FIXTURES = AQUI.parent

# (arquivo real, fixture, abas, colunas de dados mantidas)
RECORTES: tuple[tuple[str, Path, tuple[str, ...], tuple[str, ...]], ...] = (
    (
        "rfb_centis_br_ac2024.xlsx",
        FIXTURES / "rfb_centis_br" / "brv.xlsx",
        ("BRV",),
        ("B", "C", "E", "F", "H", "W", "AR", "AS", "BH"),
    ),
    (
        "rfb_centis_rb4_uf_ac2024.xlsx",
        FIXTURES / "rfb_centis_uf" / "acv_exv.xlsx",
        ("ACV", "EXV"),
        ("B", "C", "E", "H"),
    ),
    (
        "rfb_bens_t3.xlsx",
        FIXTURES / "rfb_bens" / "br7.xlsx",
        ("BR7",),
        ("B", "C", "D", "E", "F", "G", "I", "Z"),
    ),
)
LINHAS_CABECALHO = 7


def recortar(origem: Path, destino: Path, abas: tuple[str, ...], colunas: tuple[str, ...]) -> None:
    fonte = openpyxl.load_workbook(origem, read_only=True, data_only=True)
    saida = openpyxl.Workbook()
    saida.remove(saida.active)
    manter = {column_index_from_string(c) for c in colunas}
    for aba in abas:
        ws = saida.create_sheet(aba)
        for i, linha in enumerate(fonte[aba].iter_rows(values_only=True), start=1):
            for j, v in enumerate(linha, start=1):
                if v is not None and (i <= LINHAS_CABECALHO or j in manter):
                    ws.cell(row=i, column=j, value=v)
    destino.parent.mkdir(parents=True, exist_ok=True)
    saida.save(destino)


def main(raw_dir: Path) -> None:
    for nome, destino, abas, colunas in RECORTES:
        recortar(raw_dir / nome, destino, abas, colunas)
        print(destino, destino.stat().st_size, "bytes")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
