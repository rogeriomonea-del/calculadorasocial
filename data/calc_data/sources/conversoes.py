"""Conversões de moeda e preço: IPCA encadeado (SGS 433), câmbio PTAX (SGS 3694) e PPC (WDI).

Tabelas auxiliares gravadas em staging (todas com `dataset_id, ano_ref, fonte, url, localizacao`):

- `ipca_indice`: por mês, `variacao_pct` da SGS 433 e `numero_indice` encadeado, base dez/1993 = 100.
- `ipca_anual`: por ano, `indice_medio` (média dos 12 índices mensais do ano; nula em ano
  incompleto), `meses`, `completo` (12 meses) e `variacao_dez_dez_pct` (dez/dez; nula sem os dois dezembros).
- `cambio`: PTAX média anual (R$/US$) da SGS 3694; o ano 2025 é conferido com a média dos
  valores diários da SGS 1 (dólar venda) de 2025 (`media_diaria_sgs1`, `dias_sgs1`).
- `ppc`: fator PA.NUS.PRVT.PP do WDI (moeda local por US$ internacional), BRA e USA, todos os
  anos do arquivo (anos sem valor na fonte ficam com `fator_ppc` nulo), com `lastupdated`.
"""

from __future__ import annotations

import json
import re
from itertools import pairwise
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import pyarrow.parquet as pq

from calc_data.erros import LayoutInesperado
from calc_data.fonte import Arquivo, Falha, Fonte
from calc_data.log import evento

ID = "conversoes"
URL_SGS = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.{codigo}/dados?formato=json"
URL_WDI = "https://api.worldbank.org/v2/country/BRA;USA/indicator/PA.NUS.PRVT.PP?format=json&per_page=500"
ANO_CONFERENCIA_SGS1 = 2025

ARQ_IPCA = Arquivo("bcb_sgs_433.json", URL_SGS.format(codigo=433), "BCB_SGS")
ARQ_CAMBIO = Arquivo("bcb_sgs_3694.json", URL_SGS.format(codigo=3694), "BCB_SGS")
ARQ_DOLAR_DIARIO = Arquivo(
    f"bcb_sgs_1_{ANO_CONFERENCIA_SGS1}.json",
    URL_SGS.format(codigo=1)
    + f"&dataInicial=01/01/{ANO_CONFERENCIA_SGS1}&dataFinal=31/12/{ANO_CONFERENCIA_SGS1}",
    "BCB_SGS",
)
ARQ_PPC = Arquivo("wb_pa_nus_prvt_pp.json", URL_WDI, "WB_WDI_PPP")

# Nome oficial no SGS (www3.bcb.gov.br/sgspub, consulta da série 3694, conferido em 2026-12-01).
NOME_SGS_3694 = "Taxa de câmbio - Livre - Dólar americano (venda) - Média de período - anual"
INDICADOR_PPC = "PA.NUS.PRVT.PP"
PAISES_PPC = ("BRA", "USA")

PRIMEIRO_MES_IPCA = (1980, 1)
BASE_IPCA = (1993, 12)
ROTULO_BASE_IPCA = "dez/1993=100"

DS_IPCA = "BCB_SGS_433"
DS_CAMBIO = "BCB_SGS_3694"
DS_PPC = "WB_WDI_PA_NUS_PRVT_PP"
FONTE_IPCA = "IBGE (via Banco Central SGS 433)"
FONTE_CAMBIO = "Banco Central do Brasil (SGS 3694)"
FONTE_PPC = "World Bank (WDI)"

ANOS_CAMBIO_EXIGIDOS = range(2021, 2026)
TABELAS = ("ipca_indice", "ipca_anual", "cambio", "ppc")

DATA = re.compile(r"^(\d{2})/(\d{2})/(\d{4})$")
NUMERO = re.compile(r"^-?\d+(\.\d+)?$")
CHAVES_SGS = ["data", "valor"]


# --- leitura com âncoras ---------------------------------------------------------------------


def _ler_json(caminho: Path) -> Any:
    try:
        return json.loads(caminho.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        raise LayoutInesperado(f"{caminho.name}: esperado JSON, veio texto inválido ({e})") from e


def _itens_sgs(caminho: Path, serie: str) -> list[tuple[int, int, int, float]]:
    """Itens `{"data": "dd/mm/aaaa", "valor": "n.nn"}` da API do SGS -> (dia, mes, ano, valor)."""
    dados = _ler_json(caminho)
    if not isinstance(dados, list) or not dados:
        raise LayoutInesperado(
            f"{serie}: esperada uma lista não vazia de itens data/valor, veio {type(dados).__name__} "
            f"({str(dados)[:80]})"
        )
    itens = []
    for i, item in enumerate(dados):
        if not isinstance(item, dict) or sorted(item) != CHAVES_SGS:
            chaves = sorted(item) if isinstance(item, dict) else type(item).__name__
            raise LayoutInesperado(
                f"{serie} item {i}: esperadas as chaves {CHAVES_SGS} (data, valor), veio {chaves}"
            )
        m = DATA.match(str(item["data"]))
        if m is None:
            raise LayoutInesperado(f"{serie} item {i}: data '{item['data']}' fora do formato dd/mm/aaaa")
        valor = str(item["valor"])
        if not NUMERO.match(valor):
            raise LayoutInesperado(f"{serie} item {i} ({item['data']}): valor '{valor}' não é número decimal")
        itens.append((int(m.group(1)), int(m.group(2)), int(m.group(3)), float(valor)))
    return itens


def ler_sgs_433(caminho: Path) -> pd.DataFrame:
    """SGS 433 mensal: um item por mês, dia 01, de 01/1980 em diante, sem lacuna -> ano, mes, variacao_pct."""
    itens = _itens_sgs(caminho, "SGS 433")
    for i, (dia, mes, ano, _) in enumerate(itens):
        if dia != 1:
            raise LayoutInesperado(
                f"SGS 433 item {i}: data {dia:02d}/{mes:02d}/{ano} fora do formato dd/mm/aaaa com dia 01"
            )
    primeiro = (itens[0][2], itens[0][1])
    if primeiro != PRIMEIRO_MES_IPCA:
        raise LayoutInesperado(
            f"SGS 433: primeiro mês esperado 01/1980, veio {primeiro[1]:02d}/{primeiro[0]}"
        )
    for (_, m0, a0, _), (_, m1, a1, _) in pairwise(itens):
        if a1 * 12 + m1 != a0 * 12 + m0 + 1:
            esperado = (a0 + m0 // 12, m0 % 12 + 1)
            raise LayoutInesperado(
                f"SGS 433: lacuna ou desordem nos meses: depois de {m0:02d}/{a0} veio {m1:02d}/{a1}, "
                f"esperado {esperado[1]:02d}/{esperado[0]}"
            )
    for _, mes, ano, v in itens:
        if v <= -100:
            raise LayoutInesperado(f"SGS 433 {mes:02d}/{ano}: variação {v}% <= -100%")
    return pd.DataFrame(
        {
            "ano": [a for _, _, a, _ in itens],
            "mes": [m for _, m, _, _ in itens],
            "variacao_pct": [v for _, _, _, v in itens],
        }
    )


def ler_sgs_3694(caminho: Path) -> pd.DataFrame:
    """SGS 3694 anual: um item por ano, data 01/01/aaaa, anos contíguos -> ano, brl_por_usd."""
    itens = _itens_sgs(caminho, "SGS 3694")
    for i, (dia, mes, ano, _) in enumerate(itens):
        if (dia, mes) != (1, 1):
            raise LayoutInesperado(
                f"SGS 3694 item {i}: esperada data 01/01/aaaa, veio {dia:02d}/{mes:02d}/{ano}"
            )
    anos = [a for _, _, a, _ in itens]
    for a0, a1 in pairwise(anos):
        if a1 != a0 + 1:
            raise LayoutInesperado(
                f"SGS 3694: lacuna ou desordem nos anos: depois de {a0} veio {a1}, esperado {a0 + 1}"
            )
    return pd.DataFrame({"ano": anos, "brl_por_usd": [v for _, _, _, v in itens]})


def media_sgs1(caminho: Path, ano: int) -> tuple[float, int]:
    """Média dos valores diários da SGS 1 (dólar venda) no ano; exige o ano inteiro (jan a dez)."""
    itens = _itens_sgs(caminho, "SGS 1")
    fora = [f"{d:02d}/{m:02d}/{a}" for d, m, a, _ in itens if a != ano]
    if fora:
        raise LayoutInesperado(f"SGS 1: esperadas só datas de {ano}, vieram {len(fora)} fora: {fora[:3]}")
    dias = [(m, d) for d, m, _, _ in itens]
    if dias != sorted(set(dias)):
        raise LayoutInesperado(f"SGS 1 {ano}: datas fora de ordem ou repetidas")
    if dias[0][0] != 1 or dias[-1][0] != 12:
        raise LayoutInesperado(
            f"SGS 1 {ano}: esperado o ano inteiro (jan a dez), veio de {dias[0][1]:02d}/{dias[0][0]:02d} "
            f"a {dias[-1][1]:02d}/{dias[-1][0]:02d}"
        )
    valores = [v for _, _, _, v in itens]
    return float(np.mean(valores)), len(valores)


def ler_ppc(caminho: Path) -> tuple[pd.DataFrame, str]:
    """Resposta da API v2 do World Bank (PA.NUS.PRVT.PP) -> (tabela pais/ano/fator_ppc, lastupdated)."""
    dados = _ler_json(caminho)
    if not (isinstance(dados, list) and len(dados) == 2 and isinstance(dados[0], dict)):
        raise LayoutInesperado(
            f"WDI: esperada lista [cabeçalho, linhas], veio {type(dados).__name__} ({str(dados)[:80]})"
        )
    cab, linhas = dados
    faltam = [c for c in ("page", "pages", "total", "lastupdated") if c not in cab]
    if faltam:
        raise LayoutInesperado(f"WDI: cabeçalho sem {faltam}; veio {sorted(cab)}")
    if cab["pages"] != 1:
        raise LayoutInesperado(f"WDI: esperado pages == 1 (resposta inteira), veio pages == {cab['pages']}")
    if not isinstance(linhas, list) or cab["total"] != len(linhas):
        n = len(linhas) if isinstance(linhas, list) else type(linhas).__name__
        raise LayoutInesperado(f"WDI: cabeçalho diz total == {cab['total']}, vieram {n} linhas")
    registros = []
    for i, r in enumerate(linhas):
        indicador = (r.get("indicator") or {}).get("id")
        if indicador != INDICADOR_PPC:
            raise LayoutInesperado(
                f"WDI linha {i}: esperado indicator.id == {INDICADOR_PPC}, veio {indicador}"
            )
        pais = r.get("countryiso3code")
        if pais not in PAISES_PPC:
            raise LayoutInesperado(f"WDI linha {i}: esperado countryiso3code BRA ou USA, veio {pais}")
        data = str(r.get("date"))
        if not re.fullmatch(r"\d{4}", data):
            raise LayoutInesperado(f"WDI linha {i}: esperado date com 4 dígitos, veio {data}")
        valor = r.get("value")
        if valor is not None and not isinstance(valor, int | float):
            raise LayoutInesperado(f"WDI linha {i} ({pais} {data}): esperado número ou null, veio {valor!r}")
        registros.append(
            {
                "pais": pais,
                "ano": int(data),
                "fator_ppc": None if valor is None else float(valor),
                "indicador_nome": r["indicator"].get("value"),
            }
        )
    t = pd.DataFrame(registros, columns=["pais", "ano", "fator_ppc", "indicador_nome"])
    if set(t["pais"]) != set(PAISES_PPC):
        raise LayoutInesperado(
            f"WDI: esperados os países {list(PAISES_PPC)}, vieram {sorted(set(t['pais']))}"
        )
    if t.duplicated(["pais", "ano"]).any():
        raise LayoutInesperado("WDI: (país, ano) repetido na resposta")
    return t.sort_values(["pais", "ano"]).reset_index(drop=True), str(cab["lastupdated"])


# --- cálculo -------------------------------------------------------------------------------


def indice_mensal(variacoes: pd.DataFrame) -> pd.DataFrame:
    """Encadeia as variações mensais; base dez/1993 = 100."""
    t = variacoes.copy()
    produto = np.cumprod(1.0 + t["variacao_pct"].to_numpy(dtype="float64") / 100.0)
    na_base = (t["ano"] == BASE_IPCA[0]) & (t["mes"] == BASE_IPCA[1])
    if na_base.sum() != 1:
        raise LayoutInesperado("SGS 433: a série não contém o mês-base 12/1993")
    t["numero_indice"] = produto / produto[na_base.to_numpy()][0] * 100.0
    t["base_indice"] = ROTULO_BASE_IPCA
    return t


def ipca_anual(indice: pd.DataFrame) -> pd.DataFrame:
    """Por ano: índice médio (nulo se o ano não tem 12 meses), nº de meses, completo e dez/dez."""
    g = indice.groupby("ano", sort=True)
    t = pd.DataFrame(
        {
            "indice_medio": g["numero_indice"].mean(),
            "meses": g["mes"].count().astype("int64"),
        }
    )
    t["completo"] = t["meses"] == 12
    t["indice_medio"] = t["indice_medio"].where(t["completo"])
    dezembro = indice[indice["mes"] == 12].set_index("ano")["numero_indice"]
    anterior = dezembro.reindex(t.index - 1).to_numpy()
    atual = dezembro.reindex(t.index).to_numpy()
    t["variacao_dez_dez_pct"] = (atual / anterior - 1.0) * 100.0
    t["base_indice"] = ROTULO_BASE_IPCA
    return t.reset_index()


# --- extração ------------------------------------------------------------------------------


def _rastro(t: pd.DataFrame, dataset_id: str, fonte: str, url: str, localizacao: list[str]) -> pd.DataFrame:
    frente = pd.DataFrame(
        {
            "dataset_id": dataset_id,
            "ano_ref": t["ano"].astype("int64").to_numpy(),
            "fonte": fonte,
            "url": url,
            "localizacao": localizacao,
        }
    )
    return pd.concat([frente, t.reset_index(drop=True)], axis=1)


def _gravar(t: pd.DataFrame, staging_dir: Path, nome: str) -> str:
    staging_dir.mkdir(parents=True, exist_ok=True)
    t.to_parquet(staging_dir / f"{nome}.parquet", index=False)
    evento("tabela_gravada", fonte=ID, tabela=nome, linhas=len(t))
    return nome


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    variacoes = ler_sgs_433(raw_dir / ARQ_IPCA.nome)
    cambio = ler_sgs_3694(raw_dir / ARQ_CAMBIO.nome)
    media, dias = media_sgs1(raw_dir / ARQ_DOLAR_DIARIO.nome, ANO_CONFERENCIA_SGS1)
    ppc, lastupdated = ler_ppc(raw_dir / ARQ_PPC.nome)

    indice = indice_mensal(variacoes)
    tab_indice = _rastro(
        indice,
        DS_IPCA,
        FONTE_IPCA,
        ARQ_IPCA.url,
        [f"SGS 433, 01/{m:02d}/{a}" for a, m in zip(indice["ano"], indice["mes"], strict=True)],
    )
    anual = ipca_anual(indice)
    tab_anual = _rastro(
        anual,
        DS_IPCA,
        FONTE_IPCA,
        ARQ_IPCA.url,
        [
            f"SGS 433, {a} (índice encadeado {ROTULO_BASE_IPCA}, {n} meses)"
            for a, n in zip(anual["ano"], anual["meses"], strict=True)
        ],
    )

    cambio["nome_serie"] = NOME_SGS_3694
    no_ano = cambio["ano"] == ANO_CONFERENCIA_SGS1
    cambio["media_diaria_sgs1"] = np.where(no_ano, media, np.nan)
    cambio["dias_sgs1"] = pd.array([dias if x else pd.NA for x in no_ano], dtype="Int64")
    loc_cambio = [
        f"SGS 3694, 01/01/{a}"
        + (
            f"; conferido com a média de {dias} valores diários da SGS 1 em {a}"
            if a == ANO_CONFERENCIA_SGS1
            else ""
        )
        for a in cambio["ano"]
    ]
    tab_cambio = _rastro(cambio, DS_CAMBIO, FONTE_CAMBIO, ARQ_CAMBIO.url, loc_cambio)
    evento("cambio_conferido_sgs1", ano=ANO_CONFERENCIA_SGS1, media_sgs1=media, dias=dias)

    ppc["unidade"] = "moeda local por US$ internacional"
    ppc["lastupdated"] = lastupdated
    tab_ppc = _rastro(
        ppc,
        DS_PPC,
        FONTE_PPC,
        URL_WDI,
        [f"{INDICADOR_PPC}, {p}, {a}" for p, a in zip(ppc["pais"], ppc["ano"], strict=True)],
    )
    evento("ppc_lido", linhas=len(ppc), sem_valor=int(ppc["fator_ppc"].isna().sum()), lastupdated=lastupdated)

    return [
        _gravar(tab_indice, staging_dir, "ipca_indice"),
        _gravar(tab_anual, staging_dir, "ipca_anual"),
        _gravar(tab_cambio, staging_dir, "cambio"),
        _gravar(tab_ppc, staging_dir, "ppc"),
    ]


# --- validação -----------------------------------------------------------------------------


def _falhas_ipca(t: pd.DataFrame) -> list[Falha]:
    falhas = []
    nao_positivo = t[~(t["numero_indice"] > 0)]
    if len(nao_positivo):
        meses = [f"{m:02d}/{a}" for a, m in zip(nao_positivo["ano"], nao_positivo["mes"], strict=True)]
        falhas.append(Falha("ipca_indice_positivo", "ipca_indice", f"índice nulo ou <= 0 em {meses[:3]}"))
    seq = (t["ano"] * 12 + t["mes"] - 1).to_numpy()
    primeiro = PRIMEIRO_MES_IPCA[0] * 12 + PRIMEIRO_MES_IPCA[1] - 1
    if len(seq) == 0 or seq[0] != primeiro or (np.diff(seq) != 1).any():
        saltos = [
            f"{int(seq[i]) % 12 + 1:02d}/{int(seq[i]) // 12}" for i in np.flatnonzero(np.diff(seq) != 1)
        ]
        falhas.append(
            Falha(
                "ipca_indice_sem_lacuna",
                "ipca_indice",
                f"meses não contíguos desde 01/1980; saltos após {saltos[:3]}",
            )
        )
    return falhas


def _falhas_ipca_anual(t: pd.DataFrame) -> list[Falha]:
    """`completo` <=> 12 meses <=> `indice_medio` preenchido."""
    completo = t["meses"] == 12
    ruins = t[(t["completo"] != completo) | (t["indice_medio"].notna() != completo)]
    if ruins.empty:
        return []
    anos = [
        f"{a} ({m} meses, completo={c}, indice_medio={i})"
        for a, m, c, i in ruins[["ano", "meses", "completo", "indice_medio"]].itertuples(index=False)
    ]
    return [
        Falha(
            "ipca_anual_incompleto",
            "ipca_anual",
            f"esperado completo = 12 meses e indice_medio nulo só em ano incompleto: {anos[:3]}",
        )
    ]


def _falhas_cambio(t: pd.DataFrame) -> list[Falha]:
    falhas = []
    ptax = {int(a): float(v) for a, v in zip(t["ano"], t["brl_por_usd"], strict=True)}
    faltam = [a for a in ANOS_CAMBIO_EXIGIDOS if not ptax.get(a, 0.0) > 0]
    if faltam:
        falhas.append(Falha("cambio_2021_2025", "cambio", f"sem PTAX média anual positiva em {faltam}"))
    medias = {int(a): float(v) for a, v in zip(t["ano"], t["media_diaria_sgs1"], strict=True)}
    ano = ANO_CONFERENCIA_SGS1
    if ano in ptax:
        media = medias[ano]
        if np.isnan(media) or round(media, 4) != ptax[ano]:
            falhas.append(
                Falha(
                    "cambio_sgs1",
                    f"cambio|{ano}",
                    f"SGS 3694 = {ptax[ano]}; média diária SGS 1 = {media} (a 4 casas deveriam ser iguais)",
                )
            )
    return falhas


def _falhas_ppc(t: pd.DataFrame) -> list[Falha]:
    bra = t[(t["pais"] == "BRA") & (t["ano"] == 2021) & t["fator_ppc"].notna()]
    if len(bra) != 1:
        return [Falha("ppc_bra_2021", "ppc", f"esperada 1 linha BRA 2021 com fator_ppc, vieram {len(bra)}")]
    return []


def validar(diretorio: Path) -> list[Falha]:
    tabelas: dict[str, pd.DataFrame] = {}
    falhas: list[Falha] = []
    for nome in TABELAS:
        caminho = diretorio / f"{nome}.parquet"
        if not caminho.exists():
            falhas.append(Falha("tabela_ausente", nome, f"{caminho} não existe (rode fetch/extract de {ID})"))
        else:
            tabelas[nome] = pq.read_table(caminho).to_pandas()
    if "ipca_indice" in tabelas:
        falhas += _falhas_ipca(tabelas["ipca_indice"])
    if "ipca_anual" in tabelas:
        falhas += _falhas_ipca_anual(tabelas["ipca_anual"])
    if "cambio" in tabelas:
        falhas += _falhas_cambio(tabelas["cambio"])
    if "ppc" in tabelas:
        falhas += _falhas_ppc(tabelas["ppc"])
    return falhas


FONTE = Fonte(
    id=ID,
    arquivos=(ARQ_IPCA, ARQ_CAMBIO, ARQ_DOLAR_DIARIO, ARQ_PPC),
    extrair=extrair,
    validar=validar,
)
