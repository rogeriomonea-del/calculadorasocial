"""SCF 2025 (Federal Reserve): percentis de patrimônio líquido, renda usual, ativos financeiros e
liquidez das famílias dos EUA.

Fonte: Summary Extract público (`scfp2025excel.zip` → `SCFP2025.csv`), uma linha por
família x implicate (5 imputações; `Y1 = 10*YY1 + implicate`). `WGT` já vem dividido por 5
(`bulletin.macro.txt`: `WGT=X42001/5`), então a soma sobre as 5 imputações empilhadas dá o
número de famílias. Dólares de 2025: patrimônio no ano da pesquisa; a renda (de 2024) já vem
corrigida para dólares de 2025 pelo CPI-U-RS (`CPILAG` do macro).

Método: percentil ponderado por `WGT` sobre as 5 imputações empilhadas (menor valor cujo peso
acumulado alcança p% do total). Patrimônio negativo é preservado.

Cauda: um percentil só é gravado se pelo menos 30 famílias distintas (`YY1`) da célula têm valor
ACIMA do limiar; no patrimônio, também pelo menos 30 com valor ABAIXO OU IGUAL ao limiar. Os demais
não são gravados; `scf_celulas` registra, por dataset x faixa (linha com `implicate` nulo), os
percentis disponíveis, os omitidos e o motivo.

Variáveis: `NETWORTH` → `net_worth`; `NORMINC` (renda "usual") → `usual_family_income`, o
conceito da Tabela A.2 do relatório (os cortes de `INCOME`, renda do ano anterior, não batem).
`FIN` → `financial_assets` e `LIQ` → `transaction_accounts`, definidos no `bulletin.macro.txt`
(https://www.federalreserve.gov/econres/files/bulletin.macro.txt):
`LIQ = CHECKING+SAVING+MMA+CALL+PREPAID` e
`FIN = LIQ+CDS+NMMF+STOCKS+BOND+RETQLIQ+SAVBND+CASHLI+OTHMA+OTHFIN` (inclui contas de aposentadoria).
São estoques como o patrimônio (mesma regra de cauda, nos dois lados); famílias com valor zero
entram como zero e a fração delas (ponderada por WGT) vai em `scf_celulas.fracao_zero` e nas notas.
"""

from __future__ import annotations

import zipfile
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

from calc_data.erros import LayoutInesperado
from calc_data.fonte import Arquivo, Falha, Fonte
from calc_data.log import evento
from calc_data.schema import COLUNAS_STAGING, gravar_distribuicao, ler_distribuicoes

ID = "scf_2025"
URL = "https://www.federalreserve.gov/econres/files/scfp2025excel.zip"
NOME_ZIP = "scfp2025excel.zip"
MEMBRO_CSV = "SCFP2025.csv"
FONTE_ID = "FED_SCF_2025"
DS_NW = "FED_SCF_2025_MICRO_NW"
DS_INC = "FED_SCF_2025_MICRO_INC"
DS_FIN = "FED_SCF_2025_MICRO_FIN"
DS_LIQ = "FED_SCF_2025_MICRO_LIQ"
DATASETS: tuple[str, ...] = (DS_NW, DS_INC, DS_FIN, DS_LIQ)
ESTOQUES: tuple[str, ...] = (DS_NW, DS_FIN, DS_LIQ)
URL_MACRO = "https://www.federalreserve.gov/econres/files/bulletin.macro.txt"
ANO = 2025
N_IMPLICATES = 5
TABELA_CELULAS = "scf_celulas"

COLUNAS_OBRIGATORIAS: tuple[str, ...] = (
    "YY1",
    "Y1",
    "WGT",
    "AGE",
    "AGECL",
    "NETWORTH",
    "NORMINC",
    "FIN",
    "LIQ",
)
# AGECL do bulletin.macro.txt: 1+(AGE>=35)+(AGE>=45)+(AGE>=55)+(AGE>=65)+(AGE>=75)
FAIXAS_AGECL: dict[int, str] = {1: "<35", 2: "35-44", 3: "45-54", 4: "55-64", 5: "65-74", 6: "75+"}
LIMITES_AGECL: tuple[int, ...] = (35, 45, 55, 65, 75)
PERCENTIS: tuple[float, ...] = (*(float(p) for p in range(1, 100)), 99.5, 99.9)
TOLERANCIA_RELATIVA = 1e-9  # ruído de ponto flutuante na soma acumulada dos pesos

# Tabela A.2 do scf26.pdf (linhas verificadas FED_SCF_2025_NW_CUT / _INC_CUT do pacote);
# o relatório arredonda a centenas de dólares.
A2_NW: dict[float, float] = {25.0: 27900.0, 50.0: 215900.0, 75.0: 812800.0, 90.0: 2539200.0}
A2_INC: dict[float, float] = {
    20.0: 40100.0,
    40.0: 66800.0,
    50.0: 84200.0,
    60.0: 103600.0,
    80.0: 174400.0,
    90.0: 248500.0,
}
TOLERANCIA_A2 = 0.005
# Percentis ponderados por WGT (5 implicates empilhados) conferidos contra cálculo independente do
# mesmo CSV (docs/verificacoes/liquidez-fontes.md, seção 8), US$ de 2025.
REF_FIN: dict[float, float] = {50.0: 41000.0, 90.0: 1225990.0, 99.0: 9518450.0}
REF_LIQ: dict[float, float] = {50.0: 8000.0, 90.0: 119200.0, 99.0: 950000.0}
TOLERANCIA_REF = 1e-6
MIN_FAMILIAS_CAUDA = 30
MOTIVO_ACIMA = f"menos de {MIN_FAMILIAS_CAUDA} famílias acima do corte"
MOTIVO_ABAIXO = f"menos de {MIN_FAMILIAS_CAUDA} famílias abaixo ou iguais ao corte"


def _serie(dataset_id: str) -> dict[str, str]:
    """Campos fixos de cada dataset (iguais aos das linhas FED_SCF_2025_*_CUT do pacote)."""
    if dataset_id == DS_NW:
        return {
            "coluna": "NETWORTH",
            "variavel": "net_worth",
            "outro_recorte": "NA",
            "periodicidade": "estoque",
            "rotulo": "patrimonio liquido (NETWORTH)",
            "moeda_nota": "US$ de 2025",
        }
    if dataset_id == DS_FIN:
        return {
            "coluna": "FIN",
            "variavel": "financial_assets",
            "outro_recorte": "NA",
            "periodicidade": "estoque",
            "rotulo": (
                "ativos financeiros totais (FIN: contas, CDs, fundos, acoes, titulos, contas de "
                f"aposentadoria e outros; definicao em {URL_MACRO})"
            ),
            "moeda_nota": "US$ de 2025",
        }
    if dataset_id == DS_LIQ:
        return {
            "coluna": "LIQ",
            "variavel": "transaction_accounts",
            "outro_recorte": "NA",
            "periodicidade": "estoque",
            "rotulo": (
                "contas de transacao (LIQ = CHECKING+SAVING+MMA+CALL+PREPAID: conta corrente, poupanca, "
                f"money market, call, pre-pagas; definicao em {URL_MACRO})"
            ),
            "moeda_nota": "US$ de 2025",
        }
    return {
        "coluna": "NORMINC",
        "variavel": "usual_family_income",
        "outro_recorte": "pre_tax",
        "periodicidade": "anual",
        "rotulo": "renda familiar usual antes de impostos (NORMINC)",
        "moeda_nota": "renda usual de 2024 em US$ de 2025",
    }


def percentil_ponderado(valores: np.ndarray, pesos: np.ndarray, percentis: Sequence[float]) -> np.ndarray:
    """Para cada p, o menor valor cujo peso acumulado (valores em ordem) alcança p% do peso total."""
    ordem = np.argsort(valores, kind="mergesort")
    v = np.asarray(valores, dtype=float)[ordem]
    acumulado = np.cumsum(np.asarray(pesos, dtype=float)[ordem])
    total = acumulado[-1]
    alvos = np.asarray(percentis, dtype=float) / 100.0 * total * (1 - TOLERANCIA_RELATIVA)
    idx = np.minimum(np.searchsorted(acumulado, alvos, side="left"), len(v) - 1)
    resultado: np.ndarray = v[idx]
    return resultado


def _agecl_esperada(age: pd.Series) -> pd.Series:
    esperada = pd.Series(1, index=age.index)
    for limite in LIMITES_AGECL:
        esperada += (age >= limite).astype(int)
    return esperada


def ler_extract(caminho_zip: Path) -> pd.DataFrame:
    """Lê as colunas usadas do `SCFP2025.csv`, validando o layout antes; nada é descartado."""
    with zipfile.ZipFile(caminho_zip) as z:
        membros = z.namelist()
        if membros != [MEMBRO_CSV]:
            raise LayoutInesperado(f"{caminho_zip.name}: esperado só o membro {[MEMBRO_CSV]}, veio {membros}")
        with z.open(MEMBRO_CSV) as f:
            cabecalho = list(pd.read_csv(f, nrows=0).columns)
        faltando = [c for c in COLUNAS_OBRIGATORIAS if c not in cabecalho]
        if faltando:
            raise LayoutInesperado(
                f"{MEMBRO_CSV}: colunas esperadas {list(COLUNAS_OBRIGATORIAS)}; ausentes {faltando} "
                f"(cabeçalho com {len(cabecalho)} colunas, começa por {cabecalho[:5]})"
            )
        with z.open(MEMBRO_CSV) as f:
            df = pd.read_csv(f, usecols=list(COLUNAS_OBRIGATORIAS))
    _validar_ancoras(df)
    evento(
        "scf_lido",
        registros=len(df),
        familias=int(df["YY1"].nunique()),
        soma_wgt=float(df["WGT"].sum()),
        colunas=len(cabecalho),
    )
    return df


def _validar_ancoras(df: pd.DataFrame) -> None:
    nulos = {c: int(n) for c, n in df.isna().sum().items() if n}
    if nulos:
        raise LayoutInesperado(f"{MEMBRO_CSV}: esperado nenhum valor nulo; nulos por coluna: {nulos}")
    for c in COLUNAS_OBRIGATORIAS:
        if not pd.api.types.is_numeric_dtype(df[c]):
            raise LayoutInesperado(f"{MEMBRO_CSV}: coluna {c} deveria ser numérica, veio {df[c].dtype}")
    nao_positivos = int((df["WGT"] <= 0).sum())
    if nao_positivos:
        raise LayoutInesperado(
            f"{MEMBRO_CSV}: esperado WGT > 0 em todas as linhas; {nao_positivos} com WGT <= 0"
        )
    implicate = df["Y1"] % 10
    incoerentes = int(((df["Y1"] // 10) != df["YY1"]).sum() + (~implicate.between(1, N_IMPLICATES)).sum())
    if incoerentes:
        raise LayoutInesperado(
            f"{MEMBRO_CSV}: esperado Y1 = 10*YY1 + implicate (1..{N_IMPLICATES}); "
            f"{incoerentes} linhas fora disso"
        )
    # implicate já está em 1..5: 5 linhas com 5 implicates distintos = exatamente {1..5}
    por_familia = implicate.groupby(df["YY1"]).agg(["size", "nunique"])
    errados = por_familia[(por_familia["size"] != N_IMPLICATES) | (por_familia["nunique"] != N_IMPLICATES)]
    if len(errados):
        raise LayoutInesperado(
            f"{MEMBRO_CSV}: esperado {N_IMPLICATES} implicates (1..{N_IMPLICATES}) por família; "
            f"{len(errados)} família(s) diferente(s), ex. YY1={errados.index[0]} com "
            f"{int(errados['size'].iloc[0])} linhas"
        )
    agecl_errada = int((_agecl_esperada(df["AGE"]) != df["AGECL"]).sum())
    if agecl_errada:
        raise LayoutInesperado(
            f"{MEMBRO_CSV}: esperado AGECL = classe de AGE (<35, 35-44, ..., 75+); "
            f"{agecl_errada} linhas divergem"
        )


def _celulas_por_faixa(df: pd.DataFrame) -> list[tuple[str, int | None, pd.DataFrame]]:
    """(faixa_idade, AGECL ou None, recorte) para o total e as 6 classes de idade."""
    vazias = [FAIXAS_AGECL[k] for k in FAIXAS_AGECL if not (df["AGECL"] == k).any()]
    if vazias:
        raise LayoutInesperado(
            f"{MEMBRO_CSV}: esperadas famílias nas 6 classes AGECL; sem famílias em {vazias}"
        )
    return [("total", None, df)] + [(faixa, k, df[df["AGECL"] == k]) for k, faixa in FAIXAS_AGECL.items()]


@dataclass(frozen=True)
class Cobertura:
    """Limiares de uma célula e quais deles têm famílias suficientes além do corte."""

    valores: np.ndarray  # limiar de cada p de PERCENTIS
    acima_ok: np.ndarray  # bool: >= min_familias famílias distintas com valor > limiar
    abaixo_ok: np.ndarray  # bool: >= min_familias com valor <= limiar (sempre True fora do patrimônio)

    @property
    def disponivel(self) -> np.ndarray:
        resultado: np.ndarray = self.acima_ok & self.abaixo_ok
        return resultado


def cobertura(g: pd.DataFrame, ds: str, min_familias: int = MIN_FAMILIAS_CAUDA) -> Cobertura:
    """Limiares P1..P99.9 da célula `g` e a regra das `min_familias` famílias distintas (YY1)."""
    coluna = _serie(ds)["coluna"]
    valores = percentil_ponderado(g[coluna].to_numpy(float), g["WGT"].to_numpy(float), PERCENTIS)
    por_familia = g.groupby("YY1")[coluna]
    maximos = np.sort(por_familia.max().to_numpy(float))  # família acima do corte: algum implicate > v
    minimos = np.sort(por_familia.min().to_numpy(float))  # abaixo ou igual: algum implicate <= v
    acima = len(maximos) - np.searchsorted(maximos, valores, side="right")
    abaixo = np.searchsorted(minimos, valores, side="right")
    abaixo_ok = abaixo >= min_familias if ds in ESTOQUES else np.ones(len(valores), dtype=bool)
    return Cobertura(valores, acima >= min_familias, abaixo_ok)


def fracao_zero(g: pd.DataFrame, coluna: str) -> float:
    """Fração das famílias (ponderada por WGT, imputações empilhadas) com valor exatamente zero."""
    return float(g.loc[g[coluna] == 0, "WGT"].sum() / g["WGT"].sum())


def _localizacao(coluna: str, agecl: int | None) -> str:
    filtro = "todas as familias" if agecl is None else f"AGECL={agecl}"
    return f"{NOME_ZIP}:{MEMBRO_CSV} coluna {coluna}, peso WGT, 5 implicates empilhados (Y1), {filtro}"


def distribuicoes(df: pd.DataFrame, min_familias: int = MIN_FAMILIAS_CAUDA) -> pd.DataFrame:
    """Linhas `limite_superior` P1..P99, P99.5, P99.9 por dataset x faixa de idade (tipos de staging),
    só dos percentis que passam a regra das `min_familias` famílias além do corte."""
    linhas: list[dict[str, object]] = []
    for ds in DATASETS:
        s = _serie(ds)
        for faixa, agecl, g in _celulas_por_faixa(df):
            cob = cobertura(g, ds, min_familias)
            populacao = (
                "Familias residentes EUA" if agecl is None else f"Familias com pessoa de referencia {faixa}"
            )
            verificacao = (
                "verificado: calculado do Summary Extract SCF 2025; P50, P90 e P99 gerais conferidos "
                "contra calculo independente do mesmo CSV (docs/verificacoes/liquidez-fontes.md)"
                if ds in (DS_FIN, DS_LIQ)
                else "verificado: calculado do Summary Extract SCF 2025; cortes gerais conferidos "
                "com a Tabela A.2 do scf26.pdf (docs/verificacoes/scf_2025.md)"
            )
            zeros = (
                f"; {fracao_zero(g, s['coluna']):.2%} das familias da celula tem valor zero (WGT)"
                if ds in (DS_FIN, DS_LIQ)
                else ""
            )
            for p, v, ok in zip(PERCENTIS, cob.valores, cob.disponivel, strict=True):
                if not ok:
                    continue
                linhas.append(
                    {
                        "dataset_id": ds,
                        "nivel_fonte": "3",
                        "orgao": "Federal Reserve Board",
                        "documento": "Survey of Consumer Finances 2025, Summary Extract Public Data",
                        "url": URL,
                        "localizacao": _localizacao(s["coluna"], agecl),
                        "ano_ref": ANO,
                        "pais": "USA",
                        "recorte_geo": "Estados Unidos",
                        "unidade_analise": "familia",
                        "populacao_coberta": populacao,
                        "variavel_ordenacao": s["variavel"],
                        "variavel": s["variavel"],
                        "estatistica": "limite_superior",
                        "percentil_inf": 0.0,
                        "percentil_sup": p,
                        "faixa_idade": faixa,
                        "sexo": "total",
                        "outro_recorte": None if s["outro_recorte"] == "NA" else s["outro_recorte"],
                        "valor": float(v),
                        "moeda": "USD",
                        "base_preco": "constante_2025",
                        "periodicidade": s["periodicidade"],
                        "notas": (
                            f"Limiar P{p:g} de {s['rotulo']}: percentil ponderado por WGT sobre as 5 "
                            "imputacoes empilhadas (menor valor com peso acumulado >= p); "
                            f"{s['moeda_nota']}{zeros}"
                        ),
                        "verificacao": verificacao,
                    }
                )
    t = pd.DataFrame(linhas, columns=list(COLUNAS_STAGING))
    t["ano_ref"] = t["ano_ref"].astype("int64")
    for c in ("valor", "percentil_inf", "percentil_sup"):
        t[c] = t[c].astype("float64")
    return t


def celulas(df: pd.DataFrame, min_familias: int = MIN_FAMILIAS_CAUDA) -> pd.DataFrame:
    """n de famílias (não ponderado) e soma de WGT por dataset x faixa de idade x implicate, mais uma
    linha por dataset x faixa (implicate nulo) com as imputações empilhadas e a cobertura dos percentis."""
    implicate = df["Y1"] % 10
    linhas: list[dict[str, object]] = []
    for ds in DATASETS:
        coluna = _serie(ds)["coluna"]
        for faixa, agecl, g in _celulas_por_faixa(df):
            cob = cobertura(g, ds, min_familias)
            disp = [p for p, ok in zip(PERCENTIS, cob.disponivel, strict=True) if ok]
            omitidos = [p for p, ok in zip(PERCENTIS, cob.disponivel, strict=True) if not ok]
            regras = ((MOTIVO_ABAIXO, cob.abaixo_ok), (MOTIVO_ACIMA, cob.acima_ok))
            motivos = [m for m, ok in regras if not ok.all()]
            linhas.append(
                {
                    "dataset_id": ds,
                    "ano_ref": ANO,
                    "fonte": FONTE_ID,
                    "url": URL,
                    "localizacao": _localizacao(coluna, agecl),
                    "faixa_idade": faixa,
                    "implicate": None,
                    "n_familias": int(g["YY1"].nunique()),
                    "peso": float(g["WGT"].sum()),
                    "n_percentis_disponiveis": len(disp),
                    "percentil_min_disponivel": min(disp) if disp else None,
                    "percentil_max_disponivel": max(disp) if disp else None,
                    "percentis_omitidos": ",".join(f"P{p:g}" for p in omitidos) or None,
                    "motivo": "; ".join(motivos) or None,
                    "fracao_zero": fracao_zero(g, coluna),
                }
            )
            for imp in range(1, N_IMPLICATES + 1):
                h = g[implicate.loc[g.index] == imp]
                linhas.append(
                    {
                        "dataset_id": ds,
                        "ano_ref": ANO,
                        "fonte": FONTE_ID,
                        "url": URL,
                        "localizacao": _localizacao(coluna, agecl).replace(
                            "5 implicates empilhados (Y1)", f"implicate {imp} (Y1 % 10)"
                        ),
                        "faixa_idade": faixa,
                        "implicate": imp,
                        "n_familias": int(h["YY1"].nunique()),
                        "peso": float(h["WGT"].sum()),
                    }
                )
    t = pd.DataFrame(linhas)
    t["implicate"] = t["implicate"].astype("Int64")
    t["n_percentis_disponiveis"] = t["n_percentis_disponiveis"].astype("Int64")
    for c in ("percentil_min_disponivel", "percentil_max_disponivel", "fracao_zero"):
        t[c] = t[c].astype("float64")
    return t


def extrair_de(caminho_zip: Path, staging_dir: Path, *, min_familias: int = MIN_FAMILIAS_CAUDA) -> list[str]:
    df = ler_extract(caminho_zip)
    tabela = distribuicoes(df, min_familias)
    nome = gravar_distribuicao(tabela, staging_dir, ID)
    evento("tabela_gravada", fonte=ID, tabela=nome, linhas=len(tabela))
    cel = celulas(df, min_familias)
    agregadas = cel[cel["implicate"].isna()]
    evento(
        "scf_percentis_omitidos",
        regra=f">= {min_familias} familias alem do corte",
        celulas={
            f"{r.dataset_id}|{r.faixa_idade}": {"omitidos": r.percentis_omitidos, "motivo": r.motivo}
            for r in agregadas.itertuples(index=False)
            if r.motivo is not None
        },
    )
    staging_dir.mkdir(parents=True, exist_ok=True)
    pq.write_table(pa.Table.from_pandas(cel, preserve_index=False), staging_dir / f"{TABELA_CELULAS}.parquet")
    evento("tabela_gravada", fonte=ID, tabela=TABELA_CELULAS, linhas=len(cel))
    return [nome, TABELA_CELULAS]


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    return extrair_de(raw_dir / NOME_ZIP, staging_dir)


def validar(diretorio: Path) -> list[Falha]:
    """Os quatro datasets presentes; cortes gerais de patrimônio e renda usual dentro de 0,5% da Tabela A.2;
    P50/P90/P99 de FIN e LIQ iguais aos do cálculo independente (REF_FIN, REF_LIQ)."""
    try:
        t = ler_distribuicoes(diretorio)
    except FileNotFoundError:
        t = pd.DataFrame(columns=["dataset_id", "faixa_idade", "estatistica", "percentil_sup", "valor"])
    falhas = []
    ausentes = [ds for ds in DATASETS if not (t["dataset_id"] == ds).any()]
    for ds in ausentes:
        falhas.append(
            Falha("tabela_ausente", ds, f"sem linhas de {ds} em {diretorio} (rode extract de {ID})")
        )
    t = t[(t["faixa_idade"] == "total") & (t["estatistica"] == "limite_superior")]
    referencias = (
        (DS_NW, A2_NW, TOLERANCIA_A2, "Tabela A.2"),
        (DS_INC, A2_INC, TOLERANCIA_A2, "Tabela A.2"),
        (DS_FIN, REF_FIN, TOLERANCIA_REF, "referencia independente"),
        (DS_LIQ, REF_LIQ, TOLERANCIA_REF, "referencia independente"),
    )
    for ds, ref, tolerancia, origem in referencias:
        if ds in ausentes:
            continue
        serie = t[t["dataset_id"] == ds].set_index("percentil_sup")["valor"]
        for p, esperado in ref.items():
            chave = f"{ds}|total|P{p:g}"
            if p not in serie.index:
                falhas.append(Falha("scf_tabela_a2", chave, f"P{p:g} ausente; {origem} = {esperado:.0f}"))
                continue
            obtido = float(serie.loc[p])
            desvio = obtido / esperado - 1
            if abs(desvio) > tolerancia:
                falhas.append(
                    Falha(
                        "scf_tabela_a2",
                        chave,
                        f"P{p:g}: microdados = {obtido:.0f}, {origem} = {esperado:.0f} "
                        f"(desvio {desvio:+.2%}, tolerância {tolerancia:.1%})",
                    )
                )
    return falhas


FONTE = Fonte(
    id=ID,
    arquivos=(Arquivo(nome=NOME_ZIP, url=URL, fonte_id=FONTE_ID),),
    extrair=extrair,
    validar=validar,
    datasets=DATASETS,
)
