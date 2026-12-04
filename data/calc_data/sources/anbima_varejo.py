"""ANBIMA, Estatísticas de Varejo (consolidado Out/26) → `liquidez_varejo.parquet`.

Fonte: `anbima_varejo_consolidado_2026-10.xlsx` (abas "Pág. 1 - Volume Financeiro", R$ milhões, e
"Pág. 2 - Número de Contas"; mês de referência na célula N5 das duas abas: "Out/26"; coluna D = Brasil).
Uma linha por (segmento, produto) com volume e contas lado a lado:

- segmentos: total, varejo tradicional, varejo alta renda (linhas de totais);
- grupos de produto do TOTAL do varejo (fundos 555/FMP, fundos estruturados/ETF, TVM, poupança,
  previdência) e subitens da TVM que a planilha abre (títulos públicos, CDB/RDB, LCI, LCA, ações). Os
  subitens (`nivel = "subitem_da_tvm"`) já estão dentro da TVM: não some com ela.

"Contas" NÃO são CPFs (nota 9 da aba Contas) e há dupla contagem entre produtos e instituições (nota 6;
só a nota 5 desduplica, dentro dos fundos 555/FMP): `contas_sao_cpfs = False`, `dupla_contagem = True`.
Volume/contas não é saldo por pessoa. O critério de alta renda é de cada instituição (Manual do Varejo r06,
p. 3, item 2.1): não há piso uniforme; vai como linha de metadado (volume e contas nulos).
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import openpyxl  # type: ignore[import-untyped]
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

from calc_data.erros import LayoutInesperado
from calc_data.fonte import Arquivo, Falha, Fonte
from calc_data.log import evento

ID = "anbima_varejo"
TABELA = "liquidez_varejo"
DATASET = "ANBIMA_VAREJO_2026_10"
FONTE_ID = "ANBIMA_VAREJO_2026_10"
ANO_REF = 2026
MES_REF = "2026-10"
_UP = "https://data-strapi.prd.anbima.com.br/uploads/"
ARQUIVO = Arquivo(
    "anbima_varejo_consolidado_2026-10.xlsx", _UP + "Estatistica_de_Varejo_202610_dfb8a32add.xlsx", FONTE_ID
)
ARQ_MANUAL = Arquivo(
    "anbima_manual_formularios_varejo_r06.pdf",
    _UP + "Manual_de_preenchimento_Formularios_Distribuicao_Varejo_r06_63b4912806.pdf",
    "ANBIMA_MANUAL_VAREJO_R06",
)
ABA_VOL = "Pág. 1 - Volume Financeiro"
ABA_CONTAS = "Pág. 2 - Número de Contas"
MILHAO = 1_000_000
TRECHO_ALTA_RENDA = (
    "sendo que os critérios para inclusão nestes segmentos devem ser "
    "estabelecidos pelas próprias instituições"
)
NIVEL_SEG, NIVEL_GRUPO, NIVEL_SUB = "segmento", "grupo_de_produto", "subitem_da_tvm"
NOTA_CONTAS = "nota 9 da aba Contas (C234): 'O número de contas não representa o número de CPFs.'"
NOTA_DUPLA = (
    "nota 6 da aba Contas (C231): 'Não desconsidera a dupla contagem entre Fundos de "
    "Investimentos 555 / FMP, "
    "Fundos Estruturados / ETFs, TVM e Poupança'"
)


@dataclass(frozen=True)
class Linha:
    segmento: str
    produto: str
    nivel: str
    r_vol: int
    r_con: int
    rotulo_vol: str  # início do texto da coluna C (espaços colapsados)
    rotulo_con: str


TOTAL, TRAD, ALTA = "total", "varejo_tradicional", "varejo_alta_renda"
LINHAS: tuple[Linha, ...] = (
    Linha(TOTAL, "total", NIVEL_SEG, 8, 8, "TOTAL", "TOTAL"),
    Linha(TRAD, "total", NIVEL_SEG, 67, 70, "VAREJO TRADICIONAL", "VAREJO TRADICIONAL"),
    Linha(ALTA, "total", NIVEL_SEG, 121, 128, "VAREJO ALTA RENDA", "VAREJO ALTA RENDA"),
    Linha(
        TOTAL,
        "fundos_555_fmp",
        NIVEL_GRUPO,
        10,
        10,
        "1. FUNDOS DE INVESTIMENTO 555",
        "1. FUNDOS DE INVESTIMENTO 555",
    ),
    Linha(
        TOTAL,
        "fundos_estruturados_etf",
        NIVEL_GRUPO,
        20,
        24,
        "2. FUNDOS ESTRUTURADOS",
        "2. FUNDOS ESTRUTURADOS",
    ),
    Linha(
        TOTAL,
        "tvm",
        NIVEL_GRUPO,
        29,
        33,
        "3. TÍTULOS E VALORES MOBILIÁRIOS",
        "3. TÍTULOS E VALORES MOBILIÁRIOS",
    ),
    Linha(TOTAL, "poupanca", NIVEL_GRUPO, 58, 62, "4. POUPANÇA", "4. POUPANÇA"),
    Linha(TOTAL, "previdencia", NIVEL_GRUPO, 64, 68, "5. PREVIDÊNCIA", "5. PREVIDÊNCIA"),
    Linha(TOTAL, "acoes", NIVEL_SUB, 32, 36, "Ações", "Ações"),
    Linha(TOTAL, "titulos_publicos", NIVEL_SUB, 34, 38, "Titulos Públicos", "Titulos Públicos"),
    Linha(TOTAL, "cdb_rdb", NIVEL_SUB, 39, 43, "CDB/RDB", "CDB/RDB"),
    Linha(
        TOTAL,
        "lca",
        NIVEL_SUB,
        41,
        45,
        "Letras de Crédito Agrícola (LCA)",
        "Letras de Crédito Agrícola (LCA)",
    ),
    Linha(
        TOTAL,
        "lci",
        NIVEL_SUB,
        44,
        48,
        "Letras de Crédito Imobiliário (LCI)",
        "Letras de Crédito Imobiliário (LCI)",
    ),
)
COLUNAS: tuple[str, ...] = (
    "dataset_id",
    "ano_ref",
    "fonte",
    "url",
    "localizacao",
    "mes_ref",
    "segmento",
    "produto",
    "nivel",
    "volume_brl",
    "contas",
    "contas_sao_cpfs",
    "dupla_contagem",
    "pagina",
    "trecho",
    "notas",
)


def _txt(ws: Any, ref: str) -> str:
    v = ws[ref].value
    return " ".join(str(v).split()) if v is not None else ""


def _num(ws: Any, ref: str) -> float:
    v = ws[ref].value
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        raise LayoutInesperado(f"{ws.title}!{ref}: esperado número, veio {v!r}")
    return float(v)


def varejo(caminho: Path) -> pd.DataFrame:
    livro = openpyxl.load_workbook(caminho, read_only=False, data_only=True)
    try:
        vol, con = livro[ABA_VOL], livro[ABA_CONTAS]
        for ws in (vol, con):
            if _txt(ws, "N5") != "Out/26" or _txt(ws, "D7") != "TOTAL":
                raise LayoutInesperado(f"{ws.title}: N5/D7 esperados 'Out/26'/'TOTAL'")
        if not _txt(con, "C234").startswith("9 O número de contas não representa o número de CPFs"):
            raise LayoutInesperado(f"{ABA_CONTAS}!C234: nota 9 não encontrada")
        if not _txt(con, "C231").startswith("6 Não desconsidera a dupla contagem"):
            raise LayoutInesperado(f"{ABA_CONTAS}!C231: nota 6 não encontrada")
        saida: list[dict[str, Any]] = []
        for ln in LINHAS:
            for ws, r, rot in ((vol, ln.r_vol, ln.rotulo_vol), (con, ln.r_con, ln.rotulo_con)):
                if not _txt(ws, f"C{r}").startswith(rot):
                    raise LayoutInesperado(
                        f"{ws.title}!C{r}: esperado '{rot}...', veio {_txt(ws, f'C{r}')!r}"
                    )
            saida.append(
                {
                    "dataset_id": DATASET,
                    "ano_ref": ANO_REF,
                    "fonte": FONTE_ID,
                    "url": ARQUIVO.url,
                    "localizacao": f"{ABA_VOL}!D{ln.r_vol}; {ABA_CONTAS}!D{ln.r_con}",
                    "mes_ref": MES_REF,
                    "segmento": ln.segmento,
                    "produto": ln.produto,
                    "nivel": ln.nivel,
                    "volume_brl": _num(vol, f"D{ln.r_vol}") * MILHAO,
                    "contas": int(_num(con, f"D{ln.r_con}")),
                    "contas_sao_cpfs": False,
                    "dupla_contagem": True,
                    "pagina": None,
                    "trecho": None,
                    "notas": f"volume em R$ milhões x 1.000.000; {NOTA_CONTAS}; {NOTA_DUPLA}"
                    + ("; subitem já contido na TVM" if ln.nivel == NIVEL_SUB else ""),
                }
            )
    finally:
        livro.close()
    saida.append(
        {
            "dataset_id": DATASET,
            "ano_ref": ANO_REF,
            "fonte": FONTE_ID,
            "url": ARQ_MANUAL.url,
            "localizacao": "Manual de preenchimento Varejo r06, p. 3, item 2.1",
            "mes_ref": MES_REF,
            "segmento": ALTA,
            "produto": "criterio_de_inclusao",
            "nivel": "metadado",
            "volume_brl": None,
            "contas": None,
            "contas_sao_cpfs": False,
            "dupla_contagem": False,
            "pagina": 3,
            "trecho": TRECHO_ALTA_RENDA,
            "notas": "o critério de alta renda é definido por cada instituição: "
            "não há piso uniforme de valor; "
            "arquivo local " + ARQ_MANUAL.nome,
        }
    )
    t = pd.DataFrame(saida, columns=list(COLUNAS))
    t["contas"] = t["contas"].astype("Int64")
    t["pagina"] = t["pagina"].astype("Int64")
    return t


def extrair_de(caminho: Path, staging_dir: Path) -> list[str]:
    t = varejo(caminho)
    staging_dir.mkdir(parents=True, exist_ok=True)
    pq.write_table(pa.Table.from_pandas(t, preserve_index=False), staging_dir / f"{TABELA}.parquet")
    evento("tabela_gravada", fonte=ID, tabela=TABELA, linhas=len(t))
    return [TABELA]


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    return extrair_de(raw_dir / ARQUIVO.nome, staging_dir)


def validar_tabela(t: pd.DataFrame) -> list[Falha]:
    falhas = []
    d = t[t["nivel"] != "metadado"]
    seg = d[d["nivel"] == NIVEL_SEG].set_index("segmento")
    sv = {str(k): float(v) for k, v in seg["volume_brl"].items()}
    sc = {str(k): int(v) for k, v in seg["contas"].items()}
    if abs(sv[TRAD] + sv[ALTA] - sv[TOTAL]) > 1e6:
        falhas.append(Falha("varejo_segmentos_volume", TABELA, "tradicional + alta renda != total (R$ 1 mi)"))
    if sc[TRAD] + sc[ALTA] != sc[TOTAL]:
        falhas.append(Falha("varejo_segmentos_contas", TABELA, "tradicional + alta renda != total de contas"))
    grupos = d[d["nivel"] == NIVEL_GRUPO]
    if abs(float(grupos["volume_brl"].sum()) - sv[TOTAL]) > 1e6:
        falhas.append(
            Falha("varejo_grupos_volume", TABELA, "grupos de produto do total não fecham com o total")
        )
    if d["contas_sao_cpfs"].any() or not d["dupla_contagem"].all():
        falhas.append(
            Falha(
                "varejo_marcas_contas", TABELA, "contas devem vir marcadas como não-CPF e com dupla contagem"
            )
        )
    m = t[t["nivel"] == "metadado"]
    if len(m) != 1 or int(m.iloc[0]["pagina"]) != 3:
        falhas.append(Falha("varejo_metadado", TABELA, "esperada 1 linha de metadado do critério, p. 3"))
    return falhas


def validar(diretorio: Path) -> list[Falha]:
    caminho = diretorio / f"{TABELA}.parquet"
    if not caminho.exists():
        return [Falha("tabela_ausente", TABELA, f"{caminho} não existe (rode extract de {ID})")]
    return validar_tabela(pq.read_table(caminho).to_pandas())


FONTE = Fonte(id=ID, arquivos=(ARQUIVO, ARQ_MANUAL), extrair=extrair, validar=validar)
