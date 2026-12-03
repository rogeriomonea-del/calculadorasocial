"""As faixas mais altas de rendimento total do IRPF (faixas_irpf.parquet), lidas sob demanda do release.

Cada número servido vem da tabela; o que se calcula é só participação, acumulado e a soma das células
suprimidas (total da Tab11 menos a soma publicada).
"""

from pathlib import Path
from typing import Any

import pyarrow.parquet as pq

from app.erros import ErroAPI
from app.schemas.faixas_irpf import FaixasTopo, FaixaTopo, FonteFaixas, Lacuna, SalarioMinimo

N_FAIXAS = 8
DATASET_TAB11 = "RFB_GN_AC2024_TAB11"
_COLUNAS = [
    "dataset_id", "ano_ref", "url", "recorte_geo", "faixa", "ordem", "limite_inf_sm", "limite_sup_sm",
    "aberta", "salario_minimo_brl_mes", "salario_minimo_fonte", "limite_inf_brl_ano", "limite_sup_brl_ano",
    "limite_brl_aproximado", "texto_cabecalho_faixa", "n_declarantes", "suprimido", "n_celulas_suprimidas",
]  # fmt: skip
_COLUNAS_TAB11 = ["dataset_id", "recorte_geo", "variavel", "n_declarantes"]


def _milhar(n: int) -> str:
    return f"{n:,}".replace(",", ".")


def _pct(x: float) -> str:
    return f"{x * 100:.2f}".replace(".", ",") + "%"


def _total_tab11(pasta: Path) -> int:
    t = pq.read_table(pasta / "benchmarks_irpf.parquet", columns=_COLUNAS_TAB11).to_pylist()
    totais = {
        r["n_declarantes"]
        for r in t
        if r["dataset_id"] == DATASET_TAB11
        and r["recorte_geo"] == "Brasil"
        and r["variavel"] == "rendimento_total"
    }
    if len(totais) != 1:
        raise ErroAPI("sem_dados", "o release não tem o total de declarantes (Tab11)", 404)
    return int(totais.pop())


def faixas_topo(pasta: Path) -> FaixasTopo:
    caminho = pasta / "faixas_irpf.parquet"
    if not caminho.is_file():
        raise ErroAPI("sem_dados", "este release não tem as faixas de rendimento do IRPF", 404)
    linhas: list[dict[str, Any]] = [
        r for r in pq.read_table(caminho, columns=_COLUNAS).to_pylist() if r["recorte_geo"] == "Brasil"
    ]
    linhas.sort(key=lambda r: r["ordem"], reverse=True)
    total = _total_tab11(pasta)
    publicados = sum(r["n_declarantes"] for r in linhas)
    suprimidas = sum(r["n_celulas_suprimidas"] for r in linhas)
    topo = linhas[:N_FAIXAS]

    faixas: list[FaixaTopo] = []
    acumulado = 0
    for r in topo:
        acumulado += r["n_declarantes"]
        faixas.append(
            FaixaTopo(
                faixa=r["faixa"],
                limite_inf_sm=r["limite_inf_sm"],
                limite_sup_sm=r["limite_sup_sm"],
                limite_inf_brl_ano=r["limite_inf_brl_ano"],
                limite_sup_brl_ano=r["limite_sup_brl_ano"],
                declarantes=r["n_declarantes"],
                participacao=r["n_declarantes"] / total,
                acumulado_desde_o_topo=acumulado / total,
                aberta=r["aberta"],
                suprimido=r["suprimido"],
                n_celulas_suprimidas=r["n_celulas_suprimidas"],
            )
        )
    mais_alta = topo[0]
    ano = int(mais_alta["ano_ref"])
    sm = mais_alta["salario_minimo_brl_mes"]
    lacunas = [
        Lacuna(
            codigo="faixa_aberta",
            texto=(
                f"A faixa mais alta ({mais_alta['faixa'].lower()} salários mínimos) não tem teto publicado: "
                "a Receita não informa até quanto vai o rendimento de quem está nela."
            ),
        )
    ]
    if suprimidas:
        lacunas.append(
            Lacuna(
                codigo="celulas_suprimidas",
                texto=(
                    f"A Receita suprimiu {suprimidas} célula(s) da tabela (por UF e tipo de formulário) para "
                    f"proteger o sigilo. Elas somam {_milhar(total - publicados)} declarante(s), a diferença "
                    f"entre o total ({_milhar(total)}) e a soma publicada ({_milhar(publicados)}); "
                    "as faixas aqui contam só o que foi publicado."
                ),
            )
        )
    lacunas.append(
        Lacuna(
            codigo="posicao_na_faixa_nao_observada",
            texto=(
                "Dentro de cada faixa a posição é interpolada: a fonte só diz quantos declarantes há na "
                "faixa, não como se distribuem entre o piso e o teto dela."
            ),
        )
    )
    n_topo = mais_alta["n_declarantes"]
    lacunas.append(
        Lacuna(
            codigo="poucos_declarantes",
            texto=(
                f"A faixa mais alta tem {_milhar(n_topo)} declarantes em {_milhar(total)} "
                f"({_pct(n_topo / total)}): cada um pesa 1/{_milhar(n_topo)} da faixa."
            ),
        )
    )
    if mais_alta["limite_brl_aproximado"]:
        lacunas.append(
            Lacuna(
                codigo="conversao_brl_inferida",
                texto=(
                    "Os limites em R$/ano são o salário mínimo mensal x 12 x o limite em salários mínimos. "
                    "A planilha da Receita não diz que a faixa usa o salário mínimo mensal; "
                    "a conversão é inferida."
                ),
            )
        )
    return FaixasTopo(
        faixas=faixas,
        fonte=FonteFaixas(
            id=mais_alta["dataset_id"],
            titulo=mais_alta["texto_cabecalho_faixa"],
            url=mais_alta["url"],
            ano=ano,
        ),
        total_declarantes=total,
        salario_minimo=(
            None if sm is None else SalarioMinimo(valor=sm, fonte=mais_alta["salario_minimo_fonte"], ano=ano)
        ),
        lacunas=lacunas,
    )
