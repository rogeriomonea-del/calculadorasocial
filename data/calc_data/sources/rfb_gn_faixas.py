"""Faixas de rendimento total do IRPF (Grandes Números DIRPF 2025, AC 2024) → `faixas_irpf.parquet`.

Lê a Tab8 (tipo de formulário x UF x faixa de rendimentos totais em salários mínimos). A Tab19
(Brasil x faixa) não traz a quantidade de declarantes, só valores de rendimento por tipo, por isso
não serve para contar quem está em cada faixa.

- Uma linha por célula da Tab8 (952), como publicada. Contagem "x" (suprimida pela RFB) →
  `n_declarantes` nulo e `suprimido = True`; as somas da célula são mantidas.
- Uma linha Brasil por faixa (`tipo_formulario = "total"`): soma das 56 células da faixa (27 UFs +
  Exterior, Completo + Simplificado). `n_declarantes` é a soma das contagens PUBLICADAS; se alguma
  célula da faixa é "x", `suprimido = True` e `n_celulas_suprimidas` diz quantas (o valor exato da
  faixa fica desconhecido; nunca se reconstrói a célula suprimida).

Limites da faixa: em salários mínimos, como no rótulo publicado ("Até 1/2", "De 80 a 160", "Mais de
320"; esta última aberta, sem teto). Em R$/ano (`limite_*_brl_ano`): salário mínimo mensal de 2024 da
SGS 1619 do Banco Central x 12 x limite em salários mínimos. O cabeçalho da Tab8 diz só "faixa de
rendimentos totais em salários mínimos" (guardado em `texto_cabecalho_faixa`); não diz que o salário
mínimo é o mensal. Por isso a conversão é inferida e as linhas levam `limite_brl_aproximado = True`.
Regra do salário mínimo: o valor que vigorou em 2024; se a série tiver mais de um valor em 2024 a
extração falha (a regra de qual vale precisaria de decisão).

Conferência (`validar`): por tipo de formulário e UF, a soma das faixas da Tab8 fecha com a Tab11
(contagem e somas); onde há célula "x", a soma publicada fica abaixo da Tab11 por pelo menos uma
pessoa por célula suprimida. A Tab8 não tem linha de total: o total é a Tab11 da mesma planilha.
"""

from __future__ import annotations

import json
import re
from collections import defaultdict
from collections.abc import Sequence
from fractions import Fraction
from pathlib import Path
from typing import Any

import openpyxl  # type: ignore[import-untyped]
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

from calc_data.erros import LayoutInesperado
from calc_data.fonte import Arquivo, Falha, Fonte
from calc_data.log import evento
from calc_data.sources import rfb_grandes_numeros as gn

ID = "rfb_gn_faixas"
TABELA = "faixas_irpf"
DATASET = "RFB_GN_AC2024_TAB8"
TOTAL = "total"
MESES = 12
TOL_SOMA = 1.0  # R$
FAIXA = "faixa_de_rendim_tributavel_mais_trib_exclusiva_mais_isentos_em_sal_minimos"
FAIXAS_SM: tuple[str, ...] = (
    "Até 1/2", "De 1/2 a 1", "De 1 a 2", "De 2 a 3", "De 3 a 5", "De 5 a 7", "De 7 a 10", "De 10 a 15",
    "De 15 a 20", "De 20 a 30", "De 30 a 40", "De 40 a 60", "De 60 a 80", "De 80 a 160", "De 160 a 240",
    "De 240 a 320", "Mais de 320",
)  # fmt: skip
SOMAS: tuple[str, ...] = (*gn.VARIAVEIS,)
SGS_SM = 1619
ARQ_SM = Arquivo(
    "bcb_sgs_1619_2024.json",
    f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{SGS_SM}/dados?formato=json"
    "&dataInicial=01/01/2024&dataFinal=31/12/2024",
    "BCB_SGS",
)
FONTE_SM = f"Banco Central do Brasil (SGS {SGS_SM}, salário mínimo, R$/mês)"
NOTA_SM = (
    "limites em salários mínimos como publicados; limite em R$/ano = salário mínimo mensal de 2024 "
    f"(SGS {SGS_SM}) x 12 x limite em salários mínimos: conversão por SM mensal x 12, inferida "
    "(o cabeçalho da Tab8 não diz que o salário mínimo é o mensal)"
)
DATA_SGS = re.compile(r"^(\d{2})/(\d{2})/(\d{4})$")

TAB8 = gn.Aba(
    "Tab8",
    "Tabela 8 - Resumo das declarações por tipo de formulário, UF e faixa de rendimentos totais em "
    "salários mínimos. Valores em R$",
    76,
    (
        ("A", "tipo_formulario", gn.FORMULARIOS),
        ("B", "uf", gn.UFS_RFB),
        ("C", FAIXA, frozenset(FAIXAS_SM)),
    ),
    gn.TAB3.numericas,  # mesmas letras e cabeçalhos da Tab3 (D, E, M, V, BC, BA)
    952,
)

COLUNAS: tuple[str, ...] = (
    "dataset_id", "ano_ref", "fonte", "url", "localizacao", "pais", "recorte_geo", "tipo_formulario",
    "faixa", "ordem", "limite_inf_sm", "limite_sup_sm", "aberta",
    "salario_minimo_brl_mes", "salario_minimo_fonte",
    "limite_inf_brl_ano", "limite_sup_brl_ano", "limite_brl_aproximado", "texto_cabecalho_faixa",
    "n_declarantes", "suprimido", "n_celulas_suprimidas", *SOMAS, "moeda", "base_preco", "notas",
)  # fmt: skip


def limites(rotulo: str) -> tuple[float, float | None]:
    """'Até 1/2' -> (0, 0.5); 'De 80 a 160' -> (80, 160); 'Mais de 320' -> (320, None)."""
    if rotulo.startswith("Até "):
        return 0.0, float(Fraction(rotulo[4:]))
    if rotulo.startswith("Mais de "):
        return float(Fraction(rotulo[8:])), None
    if rotulo.startswith("De ") and " a " in rotulo:
        inf, sup = rotulo[3:].split(" a ")
        return float(Fraction(inf)), float(Fraction(sup))
    raise LayoutInesperado(f"rótulo de faixa não reconhecido: {rotulo!r}")


def ler_salario_minimo(caminho: Path) -> float:
    """SGS 1619 de 2024: 12 itens mensais (dia 01, jan a dez/2024) com o mesmo valor -> R$/mês."""
    try:
        dados = json.loads(caminho.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        raise LayoutInesperado(f"{caminho.name}: esperado JSON, veio texto inválido ({e})") from e
    if not isinstance(dados, list) or len(dados) != 12:
        raise LayoutInesperado(f"SGS {SGS_SM}: esperados 12 itens mensais de 2024, veio {str(dados)[:80]}")
    valores = set()
    for mes, item in enumerate(dados, start=1):
        if not isinstance(item, dict) or sorted(item) != ["data", "valor"]:
            raise LayoutInesperado(f"SGS {SGS_SM} item {mes}: esperadas as chaves data e valor")
        m = DATA_SGS.match(str(item["data"]))
        if m is None or m.groups() != ("01", f"{mes:02d}", "2024"):
            raise LayoutInesperado(
                f"SGS {SGS_SM} item {mes}: data {item['data']!r}, esperado 01/{mes:02d}/2024"
            )
        try:
            valores.add(float(item["valor"]))
        except ValueError as e:
            raise LayoutInesperado(f"SGS {SGS_SM} item {mes}: valor {item['valor']!r} não numérico") from e
    if len(valores) != 1 or min(valores) <= 0:
        raise LayoutInesperado(f"SGS {SGS_SM}: o salário mínimo não é único em 2024: {sorted(valores)}")
    return valores.pop()


def _linha(
    recorte: str,
    formulario: str,
    faixa: str,
    n: int | None,
    sup: int,
    somas: dict[str, float],
    loc: str,
    nota: str,
    sm: float,
) -> dict[str, Any]:
    inf_sm, sup_sm = limites(faixa)
    return {
        "dataset_id": DATASET,
        "ano_ref": gn.ANO_REF,
        "fonte": gn.FONTE_ID,
        "url": gn.ARQUIVO.url,
        "localizacao": loc,
        "pais": "BRA",
        "recorte_geo": recorte,
        "tipo_formulario": formulario,
        "faixa": faixa,
        "ordem": FAIXAS_SM.index(faixa) + 1,
        "limite_inf_sm": inf_sm,
        "limite_sup_sm": sup_sm,
        "aberta": sup_sm is None,
        "salario_minimo_brl_mes": sm,
        "salario_minimo_fonte": FONTE_SM,
        "limite_inf_brl_ano": inf_sm * sm * MESES,
        "limite_sup_brl_ano": None if sup_sm is None else sup_sm * sm * MESES,
        "limite_brl_aproximado": True,
        "texto_cabecalho_faixa": TAB8.titulo,
        "n_declarantes": n,
        "suprimido": sup > 0,
        "n_celulas_suprimidas": sup,
        **{v: somas[v] for v in SOMAS},
        "moeda": "BRL",
        "base_preco": gn.BASE_FLUXO,
        "notas": nota,
    }


def faixas(tab8: Sequence[gn.Registro], sm: float) -> pd.DataFrame:
    linhas: list[dict[str, Any]] = []
    por_faixa: dict[str, list[gn.Registro]] = defaultdict(list)
    for r in tab8:
        c = r.categorias
        somas = {**r.somas, gn.RENDIMENTO_TOTAL: sum(r.somas[p] for p in gn.PARTES_TOTAL)}
        nota = NOTA_SM if r.n is not None else f"contagem suprimida na fonte ('{gn.SIGILO}'); {NOTA_SM}"
        loc = f"{TAB8.nome}!A{r.linha}:BC{r.linha}"
        linhas.append(
            _linha(c["uf"], c["tipo_formulario"], c[FAIXA], r.n, int(r.n is None), somas, loc, nota, sm)
        )
        por_faixa[c[FAIXA]].append(r)
    for faixa in FAIXAS_SM:
        regs = por_faixa[faixa]
        sup = sum(1 for r in regs if r.n is None)
        n = sum(r.n for r in regs if r.n is not None)
        somas = {v: sum(r.somas[v] for r in regs) for v in gn.CONCEITOS}
        somas[gn.RENDIMENTO_TOTAL] = sum(somas[p] for p in gn.PARTES_TOTAL)
        celulas = "+".join(f"D{r.linha}" for r in regs)
        nota = (
            f"Brasil = soma das {len(regs)} células da Tab8 desta faixa "
            "(UFs + Exterior, Completo + Simplificado)"
        )
        if sup:
            nota += (
                f"; {sup} célula(s) com contagem suprimida ('{gn.SIGILO}'): "
                "n_declarantes soma só as publicadas"
            )
        linhas.append(
            _linha(
                gn.BRASIL, TOTAL, faixa, n, sup, somas, f"{TAB8.nome}!({celulas})", f"{nota}; {NOTA_SM}", sm
            )
        )
    t = pd.DataFrame(linhas, columns=list(COLUNAS))
    t["n_declarantes"] = t["n_declarantes"].astype("Int64")
    for col in ("limite_sup_sm", "limite_sup_brl_ano"):
        t[col] = t[col].astype("float64")
    return t


def extrair_de(
    caminho: Path, staging_dir: Path, linhas_tab8: int = TAB8.linhas, caminho_sm: Path | None = None
) -> list[str]:
    sm = ler_salario_minimo(caminho_sm or caminho.parent / ARQ_SM.nome)
    livro = openpyxl.load_workbook(caminho, read_only=True, data_only=True)
    try:
        tab8 = gn.ler_aba(livro, TAB8, linhas_tab8)
    finally:
        livro.close()
    evento("gn_tab8_lida", linhas=len(tab8), contagem_suprimida=sum(1 for r in tab8 if r.n is None))
    t = faixas(tab8, sm)
    staging_dir.mkdir(parents=True, exist_ok=True)
    pq.write_table(pa.Table.from_pandas(t, preserve_index=False), staging_dir / f"{TABELA}.parquet")
    evento("tabela_gravada", fonte=ID, tabela=TABELA, linhas=len(t))
    return [TABELA]


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    return extrair_de(raw_dir / gn.ARQUIVO.nome, staging_dir)


def _limites_brl(br: pd.DataFrame) -> list[Falha]:
    """Limites em R$/ano = limite em SM x salário mínimo mensal x 12, em cada faixa Brasil."""
    falhas = []
    for rotulo, r in br.iterrows():
        li, ls = limites(str(rotulo))
        sm = float(r["salario_minimo_brl_mes"])
        esperado = (li * sm * MESES, None if ls is None else ls * sm * MESES)
        topo = None if pd.isna(r["limite_sup_brl_ano"]) else float(r["limite_sup_brl_ano"])
        obtido = (float(r["limite_inf_brl_ano"]), topo)
        if obtido != esperado:
            falhas.append(Falha("faixas_brl", str(rotulo), f"limites R$ {obtido}; esperado {esperado}"))
    return falhas


def _brasil(t: pd.DataFrame) -> list[Falha]:
    """Cada linha Brasil é a soma das células da faixa; contagem soma só as publicadas."""
    falhas = []
    cel = t[t["recorte_geo"] != gn.BRASIL]
    br = t[t["recorte_geo"] == gn.BRASIL].set_index("faixa")
    por_faixa = {
        str(r["faixa"]): {str(k): v for k, v in r.items()} for r in br.reset_index().to_dict("records")
    }
    for faixa, g in cel.groupby("faixa"):
        b = por_faixa[str(faixa)]
        n_pub = int(g["n_declarantes"].dropna().sum())
        sup = int(g["n_declarantes"].isna().sum())
        if (
            int(b["n_declarantes"]) != n_pub
            or int(b["n_celulas_suprimidas"]) != sup
            or bool(b["suprimido"]) != (sup > 0)
        ):
            falhas.append(
                Falha(
                    "faixas_brasil",
                    str(faixa),
                    f"Brasil n={b['n_declarantes']}; células somam {n_pub} ({sup} 'x')",
                )
            )
        for v in SOMAS:
            if abs(float(g[v].sum()) - float(b[v])) > TOL_SOMA:
                falhas.append(Falha("faixas_brasil", f"{faixa}|{v}", f"Brasil {b[v]}; células {g[v].sum()}"))
    if set(br.index) == set(FAIXAS_SM):
        falhas += _limites_brl(br)
    if set(br.index) != set(FAIXAS_SM):
        falhas.append(
            Falha("faixas_brasil", TABELA, f"faixas Brasil {sorted(br.index)} != {sorted(FAIXAS_SM)}")
        )
    return falhas


def _contra_tab11(t: pd.DataFrame, diretorio: Path) -> list[Falha]:
    """Por formulário e UF, as faixas da Tab8 fecham com a Tab11 (em benchmarks_irpf, soma e média)."""
    caminho = diretorio / f"{gn.TABELA}.parquet"
    if not caminho.exists():
        return []
    b = pq.read_table(caminho).to_pandas()
    b = b[(b["dataset_id"] == gn.DATASET_TAB11) & (b["recorte_geo"] != gn.BRASIL)]
    n11 = b[b["variavel"] == gn.RENDIMENTO_TOTAL].set_index("recorte_geo")["n_declarantes"]
    s11 = b.set_index(["recorte_geo", "variavel"])["soma"]
    cel = t[t["recorte_geo"] != gn.BRASIL]
    falhas = []
    for uf, g in cel.groupby("recorte_geo"):
        pub, sup, total = int(g["n_declarantes"].dropna().sum()), int(g["suprimido"].sum()), int(n11[uf])
        ok = pub == total if sup == 0 else pub + sup <= total
        if not ok:
            falhas.append(
                Falha(
                    "faixas_tab11", f"{uf}|n_declarantes", f"Tab8 publica {pub} ({sup} 'x'); Tab11 = {total}"
                )
            )
        for v in SOMAS:
            if abs(float(g[v].sum()) - float(s11[(uf, v)])) > TOL_SOMA:
                falhas.append(Falha("faixas_tab11", f"{uf}|{v}", f"Tab8 {g[v].sum()}; Tab11 {s11[(uf, v)]}"))
    return falhas


def validar(diretorio: Path) -> list[Falha]:
    caminho = diretorio / f"{TABELA}.parquet"
    if not caminho.exists():
        return [Falha("tabela_ausente", TABELA, f"{caminho} não existe (rode fetch/extract de {ID})")]
    t = pq.read_table(caminho).to_pandas()
    falhas = _brasil(t) + _contra_tab11(t, diretorio)
    zeros = t[t["suprimido"] & (t["recorte_geo"] != gn.BRASIL) & t["n_declarantes"].notna()]
    if not zeros.empty:
        falhas.append(Falha("faixas_suprimido", TABELA, f"{len(zeros)} célula(s) suprimida(s) com contagem"))
    return falhas


FONTE = Fonte(id=ID, arquivos=(gn.ARQUIVO, ARQ_SM), extrair=extrair, validar=validar)
