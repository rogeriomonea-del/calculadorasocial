"""Distribuição global de bem-estar: 1000-bin do PIP (Banco Mundial), US$ PPP 2021 por dia.

Lê o CSV (809 MB) direto com DuckDB, sem pandas, e grava duas tabelas auxiliares:

- `mundo_cdf`: por ano, a CDF global ponderada por população; para p = 0,1 ... 99,9 o valor é o
  menor `welf` de bin nacional cuja população acumulada (ordenada por `welf`) atinge p% da população
  mundial. É o QUANTIL em p (ao menos p% da população tem `welf` <= valor e menos de p% tem
  `welf` < valor): `estatistica = limite_superior`. A resolução é a da fonte: cada limiar é a média
  de um bin nacional de 0,1% (coluna `resolucao`).
- `mundo_paises`: por país-ano, população, média ponderada e `media_bin_p10`...`media_bin_p99`, a
  média do bin nacional que cruza o percentil (fica até ~2% abaixo do limite superior no topo).

As duas tabelas declaram `moeda`, `base_preco`, `unidade` (do valor) e `unidade_pop` (de `pop`).

A coluna `pop` vem em milhões de pessoas (conferido contra `reporting_pop` do PIP). Os anos que o
PIP trata como projeção/nowcast vêm do `estimate_type` do agregado mundial (`pip-grp`, WLD) na mesma
versão do arquivo.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import duckdb
import pandas as pd
import pyarrow.parquet as pq

from calc_data.erros import LayoutInesperado
from calc_data.fonte import Arquivo, Falha, Fonte
from calc_data.log import evento

ID = "mundo_1000bin"
FONTE_ID = "WB_1000BIN"
DATASET_ID = "WB_PIP_1000BIN_2021PPP"
VINTAGE = "20260922_2021_01_02_PROD"
NOME_CSV = f"GlobalDist1000bins_1990_2026_{VINTAGE}.csv"
URL_CSV = f"https://datacatalogfiles.worldbank.org/ddh-published/0064304/DR0094423/{NOME_CSV}"
NOME_JSON = f"pip_grp_wld_{VINTAGE}.json"
URL_JSON = (
    "https://api.worldbank.org/pip/v1/pip-grp?country=WLD&year=all&povline=3&group_by=wb"
    f"&version={VINTAGE}&format=json"
)

CABECALHO: tuple[str, ...] = (
    "year",
    "code",
    "region_name",
    "region_code",
    "quantile",
    "welf",
    "pop",
    "pipvintage",
)
TIPOS_CSV: dict[str, str] = {
    "year": "INTEGER",
    "code": "VARCHAR",
    "region_name": "VARCHAR",
    "region_code": "VARCHAR",
    "quantile": "INTEGER",
    "welf": "DOUBLE",
    "pop": "DOUBLE",
    "pipvintage": "VARCHAR",
}
N_BINS = 1000
PERCENTIS_NACIONAIS: tuple[int, ...] = (10, 25, 50, 75, 90, 99)
# Os bins de um país-ano têm a mesma população a menos de ~4e-10 (relativo); sem tolerância, a soma
# acumulada de 500 bins pode ficar um ulp abaixo de 50% e o limiar pularia para o bin seguinte.
TOLERANCIA_REL = 1e-9
# Unidade de `pop`: milhões. Tolerância relativa na conferência com `reporting_pop` do PIP.
POP_POR_UNIDADE = 1e6
TOLERANCIA_POP_PIP = 1e-6
TIPOS_ESTIMATIVA = frozenset({"actual", "projection", "nowcast"})
CHAVES_JSON = ("region_code", "reporting_year", "reporting_pop", "estimate_type")

# Validação: população mundial em milhões (âncoras +-5%) e países que o produto exige em todo ano.
POP_ANCORAS: dict[int, float] = {1990: 5300.0, 2024: 8100.0}
POP_ANCORA_TOLERANCIA = 0.05
PAISES_OBRIGATORIOS: tuple[str, ...] = ("BRA", "USA")

TABELA_CDF = "mundo_cdf"
TABELA_PAISES = "mundo_paises"

# Colunas constantes que declaram o que é cada número; `validar` exige todas com estes valores.
UNIDADES: dict[str, str] = {
    "moeda": "USD_PPP2021",
    "base_preco": "PPP_2021",
    "unidade": "por_pessoa_por_dia",
    "unidade_pop": "milhoes",
}
# o valor em p é o quantil em p (limiar), não a média de um bin global; ver docs/verificacoes/mundo_1000bin.md
ESTATISTICA_CDF = "limite_superior"
RESOLUCAO_CDF = (
    "limiares mundiais em passos de 0,1 ponto percentual; cada limiar é a média de um bin nacional de "
    "0,1% (resolução da fonte)"
)
CONSTANTES: dict[str, dict[str, str]] = {
    TABELA_CDF: {**UNIDADES, "estatistica": ESTATISTICA_CDF, "resolucao": RESOLUCAO_CDF},
    TABELA_PAISES: UNIDADES,
}
COLUNAS_BIN: tuple[str, ...] = tuple(f"media_bin_p{p}" for p in PERCENTIS_NACIONAIS)


def _literal(texto: str) -> str:
    return "'" + texto.replace("'", "''") + "'"


def checar_cabecalho(caminho: Path) -> None:
    with caminho.open(encoding="utf-8", newline="") as f:
        primeira = f.readline().rstrip("\r\n")
    veio = tuple(primeira.split(","))
    if veio != CABECALHO:
        raise LayoutInesperado(f"{caminho.name}: cabeçalho esperado {list(CABECALHO)}, veio {list(veio)}")


def ler_tipos_estimativa(caminho: Path) -> dict[int, tuple[str, int]]:
    """{ano: (estimate_type, reporting_pop)} do agregado mundial do pip-grp."""
    dados: Any = json.loads(caminho.read_text(encoding="utf-8"))
    if not isinstance(dados, list) or not dados:
        raise LayoutInesperado(f"{caminho.name}: esperada lista não vazia de registros, veio {type(dados)}")
    tipos: dict[int, tuple[str, int]] = {}
    for r in dados:
        if not isinstance(r, dict) or any(c not in r for c in CHAVES_JSON):
            raise LayoutInesperado(f"{caminho.name}: registro sem as chaves {list(CHAVES_JSON)}: {r}")
        if r["region_code"] != "WLD":
            raise LayoutInesperado(f"{caminho.name}: esperado region_code 'WLD', veio {r['region_code']!r}")
        if r["estimate_type"] not in TIPOS_ESTIMATIVA:
            raise LayoutInesperado(
                f"{caminho.name}: estimate_type esperado em {sorted(TIPOS_ESTIMATIVA)}, "
                f"veio {r['estimate_type']!r} ({r['reporting_year']})"
            )
        ano = int(r["reporting_year"])
        if ano in tipos:
            raise LayoutInesperado(f"{caminho.name}: ano {ano} repetido")
        tipos[ano] = (str(r["estimate_type"]), int(r["reporting_pop"]))
    return tipos


def _carregar(con: duckdb.DuckDBPyConnection, caminho: Path) -> None:
    colunas = ", ".join(f"{_literal(c)}: {_literal(t)}" for c, t in TIPOS_CSV.items())
    try:
        con.execute(
            f"""create temp table bins as select * from read_csv({_literal(str(caminho))},
                header=true, auto_detect=false, delim=',', quote='"', escape='"', columns={{{colunas}}})"""
        )
    except duckdb.Error as e:
        raise LayoutInesperado(f"{caminho.name}: o DuckDB não leu o CSV no layout esperado: {e}") from e


def _amostra(linhas: list[tuple[Any, ...]], n: int = 5) -> str:
    return "; ".join(" ".join(map(str, r)) for r in linhas[:n])


def _checar_bins(con: duckdb.DuckDBPyConnection, nome: str) -> None:
    nulos = con.execute(
        "select count(*) from bins where year is null or code is null or quantile is null"
        " or region_code is null"
    ).fetchall()[0][0]
    if nulos:
        raise LayoutInesperado(f"{nome}: {nulos} linha(s) com year/code/quantile/region_code nulo")
    incompletos = con.execute(
        f"""select code, year, count(*), count(distinct quantile), min(quantile), max(quantile)
            from bins group by code, year
            having count(*) <> {N_BINS} or count(distinct quantile) <> {N_BINS}
                or min(quantile) <> 1 or max(quantile) <> {N_BINS}
            order by code, year"""
    ).fetchall()
    if incompletos:
        lista = "; ".join(
            f"{c} {a}: {n} quantis ({d} distintos, {mi}..{ma})" for c, a, n, d, mi, ma in incompletos
        )
        raise LayoutInesperado(
            f"{nome}: esperados os quantis 1..{N_BINS} uma vez por país-ano; "
            f"{len(incompletos)} país-ano(s) diferem: {lista}"
        )
    regioes = con.execute(
        "select code, year from bins group by code, year having count(distinct region_code) > 1 order by all"
    ).fetchall()
    if regioes:
        raise LayoutInesperado(f"{nome}: país-ano com mais de um region_code: {_amostra(regioes)}")
    for cond, desc in (("welf is null or welf < 0", "welf >= 0"), ("pop is null or pop <= 0", "pop > 0")):
        ruins = con.execute(
            f"select code, year, quantile, welf, pop from bins where {cond} order by code, year, quantile"
        ).fetchall()
        if ruins:
            raise LayoutInesperado(
                f"{nome}: esperado {desc} em toda linha; {len(ruins)} linha(s) violam: {_amostra(ruins)}"
            )
    vintages = [v for (v,) in con.execute("select distinct pipvintage from bins order by 1").fetchall()]
    if vintages != [VINTAGE]:
        raise LayoutInesperado(f"{nome}: pipvintage esperado [{VINTAGE!r}], veio {vintages}")


def _gravar(con: duckdb.DuckDBPyConnection, consulta: str, destino: Path) -> int:
    tabela = con.sql(consulta).to_arrow_table()
    destino.parent.mkdir(parents=True, exist_ok=True)
    pq.write_table(tabela, destino, compression="zstd")
    return int(tabela.num_rows)


def _tipos_por_ano(con: duckdb.DuckDBPyConnection, json_: Path) -> None:
    tipos = ler_tipos_estimativa(json_)
    pops = con.execute("select year, sum(pop) from bins group by year order by year").fetchall()
    faltando = [a for a, _ in pops if a not in tipos]
    if faltando:
        raise LayoutInesperado(f"{json_.name}: anos do CSV ausentes no pip-grp WLD: {faltando}")
    for ano, pop in pops:
        pip = tipos[ano][1]
        if abs(pop * POP_POR_UNIDADE - pip) > TOLERANCIA_POP_PIP * pip:
            raise LayoutInesperado(
                f"ano {ano}: soma de pop do CSV = {pop} milhões; reporting_pop do PIP = {pip} pessoas"
                f" (esperado CSV x {POP_POR_UNIDADE:g} = PIP)"
            )
    con.execute("create temp table tipos (ano integer, tipo_estimativa varchar, projecao boolean)")
    con.executemany(
        "insert into tipos values (?, ?, ?)",
        [(a, tipos[a][0], tipos[a][0] != "actual") for a, _ in pops],
    )


def _constantes(tabela: str) -> str:
    return ", ".join(f"{_literal(v)} as {c}" for c, v in CONSTANTES[tabela].items())


def _rastreio(localizacao: str) -> str:
    return (
        f"{_literal(DATASET_ID)} as dataset_id, cast(ano as bigint) as ano_ref,"
        f" {_literal(FONTE_ID)} as fonte, {_literal(URL_CSV)} as url, {localizacao} as localizacao"
    )


def _cdf(con: duckdb.DuckDBPyConnection) -> str:
    con.execute(
        """create temp table acum as select year, welf,
             sum(pop) over (partition by year order by welf, code, quantile
                            rows between unbounded preceding and current row) as cum
           from bins"""
    )
    con.execute(
        f"""create temp table alvos as
            select t.year, cast(r.k as double) / 10 as percentil,
                   cast(r.k as double) / 1000 * t.pop_total * (1 - {TOLERANCIA_REL}) as alvo,
                   t.pop_total, t.n_paises
            from (select year, sum(pop) as pop_total, count(distinct code) as n_paises
                  from bins group by year) t, range(1, {N_BINS}) r(k)"""
    )
    local = "'year=' || ano || ' (todos os ' || n_paises || ' paises, quantile=1..1000)'"
    return f"""select *, {_constantes(TABELA_CDF)}, {_rastreio(local)}
               from (select cast(a.year as bigint) as ano, a.percentil, c.welf as valor, a.pop_total,
                            cast(a.n_paises as bigint) as n_paises, t.projecao, t.tipo_estimativa
                     from alvos a asof join acum c on a.year = c.year and a.alvo <= c.cum
                     join tipos t on t.ano = a.year)
               order by ano, percentil"""


def _paises(con: duckdb.DuckDBPyConnection) -> str:
    con.execute(
        """create temp table acum_p as select year, code, welf,
             sum(pop) over (partition by year, code order by welf, quantile
                            rows between unbounded preceding and current row) as cum
           from bins"""
    )
    con.execute(
        """create temp table tot_p as
           select year, code, any_value(region_code) as region_code, sum(pop) as pop,
                  sum(welf * pop) / sum(pop) as media
           from bins group by year, code"""
    )
    ps = ", ".join(f"({p})" for p in PERCENTIS_NACIONAIS)
    con.execute(
        f"""create temp table lim_p as
            select a.year, a.code, a.p, c.welf
            from (select t.year, t.code, p.p, p.p / 100 * t.pop * (1 - {TOLERANCIA_REL}) as alvo
                  from tot_p t, (values {ps}) p(p)) a
            asof join acum_p c on a.year = c.year and a.code = c.code and a.alvo <= c.cum"""
    )
    pares = zip(PERCENTIS_NACIONAIS, COLUNAS_BIN, strict=True)
    colunas = ", ".join(f"max(l.welf) filter (where l.p = {p}) as {c}" for p, c in pares)
    local = "'code=' || code || ' year=' || ano || ' quantile=1..1000'"
    return f"""select ano, code, region_code, pop, media, {", ".join(COLUNAS_BIN)},
                      {_constantes(TABELA_PAISES)}, {_rastreio(local)}
               from (select cast(t.year as bigint) as ano, t.code, t.region_code, t.pop, t.media, {colunas}
                     from tot_p t join lim_p l on l.year = t.year and l.code = t.code
                     group by all)
               order by ano, code"""


def extrair_de(csv_: Path, json_: Path, staging_dir: Path) -> list[str]:
    checar_cabecalho(csv_)
    con = duckdb.connect()
    try:
        _carregar(con, csv_)
        _checar_bins(con, csv_.name)
        _tipos_por_ano(con, json_)
        gravadas = []
        for nome, consulta in ((TABELA_CDF, _cdf(con)), (TABELA_PAISES, _paises(con))):
            linhas = _gravar(con, consulta, staging_dir / f"{nome}.parquet")
            evento("tabela_gravada", fonte=ID, tabela=nome, linhas=linhas)
            gravadas.append(nome)
    finally:
        con.close()
    return gravadas


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    return extrair_de(raw_dir / NOME_CSV, raw_dir / NOME_JSON, staging_dir)


def _falhas_cdf(cdf: pd.DataFrame) -> list[Falha]:
    falhas = []
    esperados = [k / 10 for k in range(1, N_BINS)]
    for ano, g in cdf.groupby("ano", sort=True):
        g = g.sort_values("percentil")
        if g["percentil"].tolist() != esperados:
            falhas.append(
                Falha("mundo_cdf_percentis", str(ano), f"{len(g)} percentis; esperados 0.1..99.9 (999)")
            )
        quedas = g[g["valor"].diff() < 0]
        if len(quedas):
            p = quedas["percentil"].iloc[0]
            falhas.append(
                Falha("mundo_cdf_nao_decrescente", str(ano), f"{len(quedas)} queda(s); primeira em p={p}")
            )
    return falhas


def _falhas_pop(cdf: pd.DataFrame) -> list[Falha]:
    falhas = []
    pops = cdf.groupby("ano")["pop_total"].first().sort_index()
    for ano, ancora in POP_ANCORAS.items():
        if ano not in pops.index:
            falhas.append(Falha("mundo_pop_plausivel", str(ano), "ano ausente da mundo_cdf"))
        elif abs(pops[ano] - ancora) > POP_ANCORA_TOLERANCIA * ancora:
            falhas.append(
                Falha(
                    "mundo_pop_plausivel",
                    str(ano),
                    f"pop_total {pops[ano]:.1f} milhões; esperado {ancora:.0f} +-{POP_ANCORA_TOLERANCIA:.0%}",
                )
            )
    anteriores = pops.shift(1)
    for ano in pops.index[pops <= anteriores]:
        falhas.append(
            Falha(
                "mundo_pop_crescente",
                str(ano),
                f"pop_total {pops[ano]:.1f} <= {anteriores[ano]:.1f} do ano anterior",
            )
        )
    return falhas


def _falhas_paises(cdf: pd.DataFrame, paises: pd.DataFrame) -> list[Falha]:
    falhas = []
    presentes = set(zip(paises["code"], paises["ano"], strict=True))
    for ano in sorted(set(cdf["ano"])):
        for code in PAISES_OBRIGATORIOS:
            if (code, ano) not in presentes:
                falhas.append(
                    Falha("mundo_paises_presentes", f"{code} {ano}", "país ausente de mundo_paises")
                )
    limiares = paises[list(COLUNAS_BIN)].to_numpy()
    for i in (limiares[:, 1:] < limiares[:, :-1]).any(axis=1).nonzero()[0]:
        r = paises.iloc[i]
        falhas.append(
            Falha("mundo_paises_limiares", f"{r['code']} {r['ano']}", "media_bin_p10..p99 decrescem")
        )
    return falhas


def _falhas_colunas(tabelas: dict[str, pd.DataFrame]) -> list[Falha]:
    """Colunas de unidade com o valor constante esperado e, em `mundo_paises`, as `media_bin_p*`."""
    falhas = []
    exigidas = {nome: [*CONSTANTES[nome]] for nome in tabelas}
    exigidas[TABELA_PAISES] += COLUNAS_BIN
    for nome, colunas in exigidas.items():
        t = tabelas[nome]
        for c in colunas:
            esperado = CONSTANTES[nome].get(c)
            if c not in t.columns:
                falhas.append(Falha("mundo_colunas", f"{nome}.{c}", "coluna ausente"))
            elif esperado is not None and set(t[c]) != {esperado}:
                veio = sorted(map(str, set(t[c])))[:3]
                falhas.append(Falha("mundo_colunas", f"{nome}.{c}", f"esperado só '{esperado}', veio {veio}"))
    return falhas


def validar(diretorio: Path) -> list[Falha]:
    caminhos = {n: diretorio / f"{n}.parquet" for n in (TABELA_CDF, TABELA_PAISES)}
    ausentes = [n for n, c in caminhos.items() if not c.exists()]
    if ausentes:
        return [Falha("mundo_tabela_ausente", n, f"{caminhos[n]} não existe") for n in ausentes]
    tabelas = {n: pq.read_table(c).to_pandas() for n, c in caminhos.items()}
    falhas = _falhas_colunas(tabelas)
    if falhas:
        return falhas
    cdf, paises = tabelas[TABELA_CDF], tabelas[TABELA_PAISES]
    return _falhas_cdf(cdf) + _falhas_pop(cdf) + _falhas_paises(cdf, paises)


FONTE = Fonte(
    id=ID,
    arquivos=(
        Arquivo(nome=NOME_CSV, url=URL_CSV, fonte_id=FONTE_ID, grande=True),
        Arquivo(nome=NOME_JSON, url=URL_JSON, fonte_id=FONTE_ID),
    ),
    extrair=extrair,
    validar=validar,
)
