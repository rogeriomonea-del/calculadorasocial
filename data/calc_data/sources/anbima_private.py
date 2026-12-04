"""ANBIMA, Estatísticas de Private (consolidado Out/26) → `liquidez_private.parquet`.

Fonte: `anbima_private_consolidado_2026-10.xlsx` (abas "Pág. 1 - Volume Financeiro", em R$ milhões, e
"Pág. 2 - Número de contas"; mês de referência na célula N5 das duas abas: "Out/26"). Linhas da tabela:

- volume total (aba Volume, D8), convertido para R$;
- número de contas total (aba Contas, D8; nota 1: "não representa o número de CPFs");
- número de CPFs distintos (aba Contas, D86, "7. NÚMERO DE CONTAS EXCLUSIVAS [4]"; nota 4: "O número
  de contas exclusivas é o total de CPFs distintos.");
- a definição do segmento (Manual de preenchimento Private r06, p. 3, item 2.1) como linha de metadado
  (`valor` nulo, texto em `trecho`).

Universo: instituições aderentes ao Código de Distribuição; o manual (p. 3) diz que os arquivos abarcam
clientes pessoas físicas E jurídicas do segmento Private, então o volume e as contas incluem PJ; o número
de CPFs distintos é só de pessoas físicas. O corte (capacidade financeira de no mínimo R$ 5 milhões,
individual ou por grupo econômico) é capacidade, não saldo investido na instituição.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import openpyxl  # type: ignore[import-untyped]
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

from calc_data.erros import LayoutInesperado
from calc_data.fonte import Arquivo, Falha, Fonte
from calc_data.log import evento

ID = "anbima_private"
TABELA = "liquidez_private"
DATASET = "ANBIMA_PRIVATE_2026_10"
FONTE_ID = "ANBIMA_PRIVATE_2026_10"
ANO_REF = 2026
MES_REF = "2026-10"
_UP = "https://data-strapi.prd.anbima.com.br/uploads/"
ARQUIVO = Arquivo(
    "anbima_private_consolidado_2026-10.xlsx", _UP + "Estatistica_de_Private_202610_c9f5afde1f.xlsx", FONTE_ID
)
ARQ_MANUAL = Arquivo(
    "anbima_manual_formularios_private_r06.pdf",
    _UP + "Manual_de_preenchimento_Formularios_Distribuicao_Private_r06_9fe5552955.pdf",
    "ANBIMA_MANUAL_PRIVATE_R06",
)
ABA_VOL = "Pág. 1 - Volume Financeiro"
ABA_CONTAS = "Pág. 2 - Número de contas"
MILHAO = 1_000_000
ESPERADO_CPFS = 212_368
ESPERADO_CONTAS = 867_314
TRECHO_DEFINICAO = (
    "o serviço de Private, de acordo com a definição do Código de Distribuição de Produtos de "
    "Investimento, compreende a distribuição de produtos de investimento para os investidores que "
    "tenham capacidade financeira de no mínimo 5 milhões de reais, individual ou coletivamente "
    "(por grupo econômico)."
)
NOTA_CONTAS = (
    "nota 1 da aba Contas: 'O número de contas não representa o número de CPFs. Cada cliente pode ter "
    "aplicações em mais do que um produto ou mais do que uma instituição'"
)
NOTA_CPFS = "nota 4 da aba Contas: 'O número de contas exclusivas é o total de CPFs distintos.'"
COLUNAS: tuple[str, ...] = (
    "dataset_id",
    "ano_ref",
    "fonte",
    "url",
    "localizacao",
    "mes_ref",
    "indicador",
    "rotulo",
    "valor",
    "unidade",
    "conta_e_cpf",
    "pagina",
    "trecho",
    "notas",
)


def _ancora(ws: Any, ref: str, esperado: str) -> None:
    v = ws[ref].value
    if v is None or " ".join(str(v).split()) != esperado:
        raise LayoutInesperado(f"{ws.title}!{ref}: esperado {esperado!r}, veio {v!r}")


def _numero(ws: Any, ref: str) -> float:
    v = ws[ref].value
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        raise LayoutInesperado(f"{ws.title}!{ref}: esperado número, veio {v!r}")
    return float(v)


def _linha(
    ind: str, rot: str, valor: float | None, unid: str, loc: str, cpf: bool, nota: str, **extra: Any
) -> dict[str, Any]:
    return {
        "dataset_id": DATASET,
        "ano_ref": ANO_REF,
        "fonte": FONTE_ID,
        "url": ARQUIVO.url,
        "localizacao": loc,
        "mes_ref": MES_REF,
        "indicador": ind,
        "rotulo": rot,
        "valor": valor,
        "unidade": unid,
        "conta_e_cpf": cpf,
        "pagina": None,
        "trecho": None,
        "notas": nota,
        **extra,
    }


def private(caminho: Path) -> pd.DataFrame:
    livro = openpyxl.load_workbook(caminho, read_only=False, data_only=True)
    try:
        vol, con = livro[ABA_VOL], livro[ABA_CONTAS]
        for ws in (vol, con):
            _ancora(ws, "N5", "Out/26")
            _ancora(ws, "D7", "TOTAL")
        _ancora(vol, "C8", "TOTAL")
        _ancora(vol, "C5", "Consolidado da Indústria - Volume Financeiro (R$ milhões)")
        _ancora(con, "C8", "TOTAL [1]")
        _ancora(con, "C86", "7. NÚMERO DE CONTAS EXCLUSIVAS [4]")
        _ancora(con, "C104", "1 " + NOTA_CONTAS.split("'")[1])
        _ancora(con, "C107", "4 O número de contas exclusivas é o total de CPFs distintos.")
        volume = _numero(vol, "D8") * MILHAO
        contas = _numero(con, "D8")
        cpfs = _numero(con, "D86")
    finally:
        livro.close()
    linhas = [
        _linha(
            "volume_total",
            "TOTAL (volume financeiro do Private)",
            volume,
            "BRL",
            f"{ABA_VOL}!D8",
            False,
            "planilha em R$ milhões, convertido x 1.000.000; inclui pessoas físicas e jurídicas do Private",
        ),
        _linha("contas_total", "TOTAL de contas", contas, "contas", f"{ABA_CONTAS}!D8", False, NOTA_CONTAS),
        _linha(
            "cpfs_distintos",
            "Número de contas exclusivas = CPFs distintos",
            cpfs,
            "cpfs",
            f"{ABA_CONTAS}!D86",
            True,
            f"{NOTA_CPFS}; só pessoas físicas",
        ),
        _linha(
            "definicao_do_segmento",
            "Private: capacidade financeira de no mínimo R$ 5 milhões",
            None,
            "texto",
            "Manual de preenchimento Private r06, p. 3, item 2.1",
            False,
            "critério de capacidade financeira (individual ou por grupo econômico), não saldo investido na "
            "instituição; arquivo local " + ARQ_MANUAL.nome,
            pagina=3,
            trecho=TRECHO_DEFINICAO,
        ),
    ]
    linhas[3]["url"] = ARQ_MANUAL.url
    return pd.DataFrame(linhas, columns=list(COLUNAS))


def extrair_de(caminho: Path, staging_dir: Path) -> list[str]:
    t = private(caminho)
    staging_dir.mkdir(parents=True, exist_ok=True)
    pq.write_table(pa.Table.from_pandas(t, preserve_index=False), staging_dir / f"{TABELA}.parquet")
    evento("tabela_gravada", fonte=ID, tabela=TABELA, linhas=len(t))
    return [TABELA]


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    return extrair_de(raw_dir / ARQUIVO.nome, staging_dir)


def validar_tabela(t: pd.DataFrame) -> list[Falha]:
    falhas = []
    por = t.set_index("indicador")
    val: dict[str, float] = {str(k): float(v) for k, v in por["valor"].items() if pd.notna(v)}
    if set(por.index) != {"volume_total", "contas_total", "cpfs_distintos", "definicao_do_segmento"}:
        return [Falha("private_indicadores", TABELA, f"indicadores {sorted(por.index)}")]
    if int(val["cpfs_distintos"]) != ESPERADO_CPFS:
        falhas.append(Falha("private_cpfs", TABELA, f"{val['cpfs_distintos']}; esperado {ESPERADO_CPFS}"))
    if int(val["contas_total"]) != ESPERADO_CONTAS:
        falhas.append(Falha("private_contas", TABELA, f"{val['contas_total']}; esperado {ESPERADO_CONTAS}"))
    if val["cpfs_distintos"] > val["contas_total"]:
        falhas.append(Falha("private_cpfs_le_contas", TABELA, "CPFs distintos acima do número de contas"))
    d = por.loc["definicao_do_segmento"]
    if d["pagina"] != 3 or "5 milhões" not in str(d["trecho"]):
        falhas.append(
            Falha("private_definicao", TABELA, "definição sem página 3 ou sem o trecho dos R$ 5 milhões")
        )
    if set(t["mes_ref"]) != {MES_REF}:
        falhas.append(Falha("private_mes_ref", TABELA, f"mes_ref {sorted(set(t['mes_ref']))}"))
    return falhas


def validar(diretorio: Path) -> list[Falha]:
    caminho = diretorio / f"{TABELA}.parquet"
    if not caminho.exists():
        return [Falha("tabela_ausente", TABELA, f"{caminho} não existe (rode extract de {ID})")]
    return validar_tabela(pq.read_table(caminho).to_pandas())


FONTE = Fonte(id=ID, arquivos=(ARQUIVO, ARQ_MANUAL), extrair=extrair, validar=validar)
