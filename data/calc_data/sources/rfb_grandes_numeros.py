"""Benchmarks do IRPF (Grandes Números DIRPF 2025, ano-calendário 2024) → `benchmarks_irpf.parquet`.

Só MÉDIAS por declarante (`estatistica = "media"`, `rotulo = "referência"`); nada aqui posiciona
ninguém. Cada linha traz a contagem de declarantes da célula (`n_declarantes`) e a soma publicada
(`soma`), de que a média é `soma / n_declarantes`.

- Tab3 (gênero x faixa etária x UF): uma média por célula publicada. Contagem "x" (suprimida pela
  RFB) → `n_declarantes` e `valor` nulos, `soma` preservada e nota.
- Brasil x gênero x faixa etária: a RFB não publica; é a soma das linhas da Tab3 do grupo
  (27 UFs + Exterior). Grupo com contagem suprimida em alguma UF → média nula.
- Tab11 (tipo de formulário x UF): total por UF (gênero e faixa = "total") somando Completo e
  Simplificado, e Brasil somando todas as linhas.

Variáveis: rendimentos tributáveis, sujeitos à tributação exclusiva, isentos e não tributáveis,
o total deles (o "rendimento total" das faixas da Tab8), bens e direitos, dívidas e ônus.
Rendimentos são fluxos do ano (`periodicidade = fluxo_anual`, `base_preco = corrente_2024`). Bens e
dívidas são estoques em 31/12/2024 a valor declarado, isto é, custo de aquisição
(`periodicidade = estoque_31dez`, `base_preco = valor_declarado_31dez2024`).
Inventário completo da planilha em `docs/verificacoes/rfb_grandes_numeros.md`.
"""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import openpyxl  # type: ignore[import-untyped]
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
from openpyxl.utils import column_index_from_string, get_column_letter  # type: ignore[import-untyped]

from calc_data.erros import LayoutInesperado
from calc_data.fonte import Arquivo, Falha, Fonte
from calc_data.log import evento
from calc_data.sources import ufs

ID = "rfb_grandes_numeros"
TABELA = "benchmarks_irpf"
FONTE_ID = "RFB_GN_AC2024"
ARQUIVO = Arquivo(
    "rfb_grandes_numeros_ac2024.xlsx",
    "https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/estudos/imposto-de-renda/"
    "estudos-por-ano/grandes-numeros-do-IRPF-2008-a-2025/"
    "grandes-numeros-do-irpf-2025-ano-calendario-2024-tabelas/@@download/file",
    FONTE_ID,
    grande=True,
)
ANO_REF = 2024
DATASET_TAB3 = "RFB_GN_AC2024_TAB3"
DATASET_TAB11 = "RFB_GN_AC2024_TAB11"
BRASIL = "Brasil"
EXTERIOR = "Exterior"
TOTAL = "total"
SIGILO = "x"
ESTATISTICA = "media"
ROTULO = "referência"
TOL_SOMA = 1.0  # R$; somas de centavos em float
TOL_MEDIA = 1e-9  # relativa

COLUNAS: tuple[str, ...] = (
    "dataset_id",
    "ano_ref",
    "fonte",
    "url",
    "localizacao",
    "pais",
    "recorte_geo",
    "faixa_idade",
    "sexo",
    "variavel",
    "estatistica",
    "valor",
    "n_declarantes",
    "soma",
    "moeda",
    "base_preco",
    "periodicidade",
    "rotulo",
    "notas",
)

GENEROS = {"Feminino": "feminino", "Masculino": "masculino", "Não declarado": "nao_declarado"}
FAIXAS = {
    "Até 18 anos": "0-18",
    "19 a 30 anos": "19-30",
    "31 a 40 anos": "31-40",
    "41 a 50 anos": "41-50",
    "51 a 60 anos": "51-60",
    "61 a 70 anos": "61-70",
    "71 a 80 anos": "71-80",
    "Acima de 80 anos": "81+",
    "Inválido": "invalida",
}
UFS_RFB = frozenset(
    {
        "Acre", "Alagoas", "Amapá", "Amazonas", "Bahia", "Ceará", "Distrito Federal", "Espírito Santo",
        "Goiás", "Maranhão", "Mato Grosso", "Mato Grosso do Sul", "Minas Gerais", "Pará", "Paraíba",
        "Paraná", "Pernambuco", "Piauí", "Rio de Janeiro", "Rio Grande do Norte", "Rio Grande do Sul",
        "Rondônia", "Roraima", "Santa Catarina", "São Paulo", "Sergipe", "Tocantins", EXTERIOR,
    }
)  # fmt: skip
FORMULARIOS = frozenset({"Completo", "Simplificado"})

QTDE = "qtde_contribuintes"
# variável de saída -> coluna da planilha (mesmo nome na Tab3 e na Tab11)
CONCEITOS: dict[str, str] = {
    "rendimento_tributavel": "rendimento_tributavel_total",
    "rendimento_tributacao_exclusiva": "rend_sujeitos_a_tribut_exclusiva",
    "rendimento_isento": "rend_isentos_e_nao_tributaveis",
    "bens_e_direitos": "bens_e_direitos",
    "dividas_e_onus": "dividas_e_onus",
}
RENDIMENTO_TOTAL = "rendimento_total"
PARTES_TOTAL = ("rendimento_tributavel", "rendimento_tributacao_exclusiva", "rendimento_isento")
ESTOQUES = ("bens_e_direitos", "dividas_e_onus")
VARIAVEIS: tuple[str, ...] = (*PARTES_TOTAL, RENDIMENTO_TOTAL, *ESTOQUES)
BASE_FLUXO = f"corrente_{ANO_REF}"
BASE_ESTOQUE = f"valor_declarado_31dez{ANO_REF}"
FLUXO = "fluxo_anual"
ESTOQUE = "estoque_31dez"
NOTA_ESTOQUE = f"estoque em 31/12/{ANO_REF} a valor declarado (custo de aquisição), não a valor de mercado"
NOTA_RENDIMENTO_TOTAL = (
    "inclui heranças e doações (isentos); não comparável ao RB4, que exclui transferências patrimoniais"
)
NOTAS_VARIAVEL: dict[str, str] = {
    RENDIMENTO_TOTAL: NOTA_RENDIMENTO_TOTAL,
    **dict.fromkeys(ESTOQUES, NOTA_ESTOQUE),
}
SEM_NOTA = "NA"


@dataclass(frozen=True)
class Aba:
    nome: str
    titulo: str  # texto exato de A1
    n_colunas: int  # cabeçalhos não vazios na linha 2, de A em diante
    categorias: tuple[tuple[str, str, frozenset[str]], ...]  # (letra, cabeçalho, valores aceitos)
    numericas: tuple[tuple[str, str], ...]  # (letra, cabeçalho): qtde + conceitos
    linhas: int  # linhas de dados (da 3 em diante)


TAB3 = Aba(
    "Tab3",
    "Tabela 3 - Resumo das declarações por gênero, faixa etária e UF. Valores em R$",
    76,
    (("A", "genero", frozenset(GENEROS)), ("B", "faixa_etaria", frozenset(FAIXAS)), ("C", "uf", UFS_RFB)),
    (
        ("D", QTDE),
        ("E", CONCEITOS["rendimento_tributavel"]),
        ("M", CONCEITOS["rendimento_tributacao_exclusiva"]),
        ("V", CONCEITOS["rendimento_isento"]),
        ("BC", CONCEITOS["bens_e_direitos"]),
        ("BA", CONCEITOS["dividas_e_onus"]),
    ),
    629,
)
TAB11 = Aba(
    "Tab11",
    "Tabela 11 - Resumo das declarações por tipo de formulário e UF. Valores em R$",
    75,
    (("A", "tipo_formulario", FORMULARIOS), ("B", "uf", UFS_RFB)),
    (
        ("C", QTDE),
        ("D", CONCEITOS["rendimento_tributavel"]),
        ("L", CONCEITOS["rendimento_tributacao_exclusiva"]),
        ("U", CONCEITOS["rendimento_isento"]),
        ("BB", CONCEITOS["bens_e_direitos"]),
        ("AZ", CONCEITOS["dividas_e_onus"]),
    ),
    56,
)


@dataclass(frozen=True)
class Registro:
    """Uma linha de dados da planilha."""

    linha: int  # número da linha no Excel
    categorias: dict[str, str]  # cabeçalho -> texto
    n: int | None  # None = contagem suprimida ("x")
    somas: dict[str, float]  # variável -> soma publicada
    letras: dict[str, str]  # variável (e QTDE) -> letra da coluna


def _texto(v: Any) -> str:
    return repr(v) if not isinstance(v, str) else f"'{v}'"


def _conferir_cabecalho(aba: Aba, titulo: Any, cabecalho: Sequence[Any]) -> None:
    if titulo != aba.titulo:
        raise LayoutInesperado(f"{aba.nome}!A1: esperado '{aba.titulo}', veio {_texto(titulo)}")
    preenchidas = [j for j, v in enumerate(cabecalho) if v is not None and str(v).strip()]
    if preenchidas != list(range(aba.n_colunas)):
        raise LayoutInesperado(
            f"{aba.nome} linha 2: esperadas {aba.n_colunas} colunas de cabeçalho contíguas (A..."
            f"{get_column_letter(aba.n_colunas)}), vieram {len(preenchidas)} "
            f"(última em {get_column_letter(preenchidas[-1] + 1) if preenchidas else '-'})"
        )
    for letra, nome, *_ in (*aba.categorias, *aba.numericas):
        veio = cabecalho[column_index_from_string(letra) - 1]
        if veio != nome:
            raise LayoutInesperado(f"{aba.nome}!{letra}2: esperado '{nome}', veio {_texto(veio)}")


def _numero(aba: Aba, celula: str, nome: str, v: Any) -> float:
    if isinstance(v, bool) or not isinstance(v, int | float):
        raise LayoutInesperado(f"{aba.nome}!{celula} ({nome}): esperado número, veio {_texto(v)}")
    return float(v)


def _registro(aba: Aba, linha: int, valores: Sequence[Any]) -> Registro:
    def cel(letra: str) -> Any:
        j = column_index_from_string(letra) - 1
        return valores[j] if j < len(valores) else None

    categorias = {}
    for letra, nome, aceitos in aba.categorias:
        v = cel(letra)
        if v not in aceitos:
            raise LayoutInesperado(
                f"{aba.nome}!{letra}{linha}: {nome} {_texto(v)} fora dos valores esperados {sorted(aceitos)}"
            )
        categorias[nome] = str(v)
    (letra_n, _), *conceitos = aba.numericas
    bruto = cel(letra_n)
    n: int | None
    if bruto == SIGILO:
        n = None
    else:
        q = _numero(aba, f"{letra_n}{linha}", QTDE, bruto)
        if q < 0 or not q.is_integer():
            raise LayoutInesperado(f"{aba.nome}!{letra_n}{linha} ({QTDE}): esperado inteiro >= 0 ou 'x'")
        n = int(q)
    por_coluna = {c: v for v, c in CONCEITOS.items()}
    somas = {por_coluna[nome]: _numero(aba, f"{letra}{linha}", nome, cel(letra)) for letra, nome in conceitos}
    letras = {QTDE: letra_n, **{por_coluna[nome]: letra for letra, nome in conceitos}}
    return Registro(linha, categorias, n, somas, letras)


def ler_aba(livro: Any, aba: Aba, linhas: int) -> list[Registro]:
    """Lê uma aba conferindo título, cabeçalho, nº de linhas e valores; layout diferente levanta."""
    if aba.nome not in livro.sheetnames:
        raise LayoutInesperado(f"aba '{aba.nome}' ausente; abas: {livro.sheetnames}")
    it = livro[aba.nome].iter_rows(values_only=True)
    primeira = next(it, ())
    _conferir_cabecalho(aba, primeira[0] if primeira else None, list(next(it, ())))
    dados: list[tuple[int, Sequence[Any]]] = []
    vazias: list[int] = []
    for i, valores in enumerate(it, start=3):
        if any(v is not None for v in valores):
            if vazias:
                raise LayoutInesperado(f"{aba.nome}: linha {vazias[0]} vazia antes da linha {i} com dados")
            dados.append((i, valores))
        elif dados:
            vazias.append(i)
    if len(dados) != linhas:
        raise LayoutInesperado(f"{aba.nome}: esperadas {linhas} linhas de dados, vieram {len(dados)}")
    registros = [_registro(aba, i, v) for i, v in dados]
    chaves = [tuple(r.categorias.values()) for r in registros]
    repetidas = sorted({c for c in chaves if chaves.count(c) > 1})
    if repetidas:
        raise LayoutInesperado(f"{aba.nome}: combinações repetidas {repetidas[:3]}")
    return registros


def _notas(nota: str, variavel: str) -> str:
    extra = NOTAS_VARIAVEL.get(variavel)
    if extra is None:
        return nota
    return extra if nota == SEM_NOTA else f"{nota}; {extra}"


def _linhas_saida(
    dataset: str,
    recorte: str,
    faixa: str,
    sexo: str,
    n: int | None,
    somas: dict[str, float],
    loc: dict[str, str],
    nota: str,
) -> list[dict[str, Any]]:
    """Uma linha por variável; `loc[v]` é a localização da média de `v`."""
    somas = {**somas, RENDIMENTO_TOTAL: sum(somas[p] for p in PARTES_TOTAL)}
    return [
        {
            "dataset_id": dataset,
            "ano_ref": ANO_REF,
            "fonte": FONTE_ID,
            "url": ARQUIVO.url,
            "localizacao": loc[v],
            "pais": "BRA",
            "recorte_geo": recorte,
            "faixa_idade": faixa,
            "sexo": sexo,
            "variavel": v,
            "estatistica": ESTATISTICA,
            "valor": somas[v] / n if n else None,
            "n_declarantes": n,
            "soma": somas[v],
            "moeda": "BRL",
            "base_preco": BASE_ESTOQUE if v in ESTOQUES else BASE_FLUXO,
            "periodicidade": ESTOQUE if v in ESTOQUES else FLUXO,
            "rotulo": ROTULO,
            "notas": _notas(nota, v),
        }
        for v in VARIAVEIS
    ]


def _loc_celula(aba: str, r: Registro) -> dict[str, str]:
    d = f"{aba}!{r.letras[QTDE]}{r.linha}"
    loc = {v: f"{aba}!{r.letras[v]}{r.linha}/{d}" for v in CONCEITOS}
    loc[RENDIMENTO_TOTAL] = "(" + "+".join(f"{aba}!{r.letras[p]}{r.linha}" for p in PARTES_TOTAL) + f")/{d}"
    return loc


def _loc_soma(aba: str, regs: Sequence[Registro]) -> dict[str, str]:
    """Localização de uma média sobre várias linhas: `SUM(E3:E30)` se contíguas, senão `(E3+E31)`."""
    linhas = [r.linha for r in regs]
    contiguas = len(linhas) > 2 and linhas == list(range(linhas[0], linhas[-1] + 1))

    def soma(letra: str) -> str:
        if contiguas:
            return f"SUM({letra}{linhas[0]}:{letra}{linhas[-1]})"
        return "(" + "+".join(f"{letra}{i}" for i in linhas) + ")"

    letras, q = regs[0].letras, regs[0].letras[QTDE]
    loc = {v: f"{aba}!{soma(letras[v])}/{soma(q)}" for v in CONCEITOS}
    loc[RENDIMENTO_TOTAL] = f"{aba}!(" + "+".join(soma(letras[p]) for p in PARTES_TOTAL) + f")/{soma(q)}"
    return loc


def _somar(regs: Iterable[Registro]) -> tuple[int | None, dict[str, float], list[str]]:
    regs = list(regs)
    suprimidas = [r.categorias["uf"] for r in regs if r.n is None]
    n = None if suprimidas else sum(r.n or 0 for r in regs)
    somas = {v: sum(r.somas[v] for r in regs) for v in CONCEITOS}
    return n, somas, suprimidas


def benchmarks(tab3: Sequence[Registro], tab11: Sequence[Registro]) -> pd.DataFrame:
    linhas: list[dict[str, Any]] = []
    nota_sup = f"contagem de declarantes suprimida na fonte ('{SIGILO}'): média não calculável"
    for r in tab3:
        c = r.categorias
        nota = nota_sup if r.n is None else SEM_NOTA
        linhas += _linhas_saida(
            DATASET_TAB3, c["uf"], FAIXAS[c["faixa_etaria"]], GENEROS[c["genero"]], r.n, r.somas,
            _loc_celula(TAB3.nome, r), nota,
        )  # fmt: skip
    grupos: dict[tuple[str, str], list[Registro]] = defaultdict(list)
    for r in tab3:
        grupos[(r.categorias["genero"], r.categorias["faixa_etaria"])].append(r)
    for (genero, faixa), regs in grupos.items():
        n, somas, suprimidas = _somar(regs)
        nota = (
            f"Brasil = soma das {len(regs)} linhas da Tab3 deste gênero e faixa (UFs + Exterior); "
            "a RFB não publica o total nacional por gênero x faixa etária"
        )
        if suprimidas:
            nota += (
                f"; contagem suprimida em {len(suprimidas)} UF(s) ({', '.join(suprimidas)}): "
                "média não calculável"
            )
        linhas += _linhas_saida(
            DATASET_TAB3, BRASIL, FAIXAS[faixa], GENEROS[genero], n, somas, _loc_soma(TAB3.nome, regs), nota
        )
    por_uf: dict[str, list[Registro]] = defaultdict(list)
    for r in tab11:
        por_uf[r.categorias["uf"]].append(r)
    for uf, regs in por_uf.items():
        n, somas, _ = _somar(regs)
        nota = "total da UF = Completo + Simplificado"
        linhas += _linhas_saida(DATASET_TAB11, uf, TOTAL, TOTAL, n, somas, _loc_soma(TAB11.nome, regs), nota)
    n, somas, _ = _somar(tab11)
    nota = f"Brasil = soma das {len(tab11)} linhas da Tab11 (UFs + Exterior, Completo + Simplificado)"
    linhas += _linhas_saida(DATASET_TAB11, BRASIL, TOTAL, TOTAL, n, somas, _loc_soma(TAB11.nome, tab11), nota)
    t = pd.DataFrame(linhas, columns=list(COLUNAS))
    t["n_declarantes"] = t["n_declarantes"].astype("Int64")
    t["valor"] = t["valor"].astype("float64")
    return t


def extrair_de(
    caminho: Path, staging_dir: Path, linhas_tab3: int = TAB3.linhas, linhas_tab11: int = TAB11.linhas
) -> list[str]:
    livro = openpyxl.load_workbook(caminho, read_only=True, data_only=True)
    try:
        tab3 = ler_aba(livro, TAB3, linhas_tab3)
        tab11 = ler_aba(livro, TAB11, linhas_tab11)
    finally:
        livro.close()
    suprimidas = sum(1 for r in tab3 if r.n is None)
    evento("gn_lido", tab3=len(tab3), tab3_contagem_suprimida=suprimidas, tab11=len(tab11))
    t = benchmarks(tab3, tab11)
    staging_dir.mkdir(parents=True, exist_ok=True)
    pq.write_table(pa.Table.from_pandas(t, preserve_index=False), staging_dir / f"{TABELA}.parquet")
    evento("tabela_gravada", fonte=ID, tabela=TABELA, linhas=len(t))
    return [TABELA]


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    return extrair_de(raw_dir / ARQUIVO.nome, staging_dir)


def _so_medias(t: pd.DataFrame) -> list[Falha]:
    fora = t[(t["estatistica"] != ESTATISTICA) | (t["rotulo"] != ROTULO)]
    if fora.empty:
        return []
    exemplos = ", ".join(fora["localizacao"].head(3))
    return [
        Falha("gn_so_medias", TABELA, f"{len(fora)} linha(s) que não são média de referência ({exemplos})")
    ]


def _medias(t: pd.DataFrame) -> list[Falha]:
    falhas = []
    for r in t.to_dict("records"):
        n, soma, valor = r["n_declarantes"], float(r["soma"]), r["valor"]
        esperado = soma / int(n) if not pd.isna(n) and int(n) > 0 else None
        if esperado is None:
            ok = bool(pd.isna(valor))
        else:
            ok = not pd.isna(valor) and abs(float(valor) - esperado) <= TOL_MEDIA * max(abs(esperado), 1.0)
        if not ok:
            falhas.append(Falha("gn_media", str(r["localizacao"]), f"valor {valor} != soma/n = {esperado}"))
    return falhas


def _brasil_tab3(t3: pd.DataFrame) -> list[Falha]:
    falhas = []
    chave = ["sexo", "faixa_idade", "variavel"]
    ufs_ = t3[t3["recorte_geo"] != BRASIL].groupby(chave)["soma"].sum()
    br = t3[t3["recorte_geo"] == BRASIL].set_index(chave)["soma"]
    for k in sorted(set(ufs_.index) | set(br.index)):
        a, b = ufs_.get(k), br.get(k)
        if a is None or b is None or abs(a - b) > TOL_SOMA:
            falhas.append(Falha("gn_brasil_tab3", "|".join(k), f"Brasil = {b}; soma das UFs = {a}"))
    return falhas


def _tab3_tab11(t3: pd.DataFrame, t11: pd.DataFrame) -> list[Falha]:
    """Por recorte (UFs, Exterior, Brasil) e variável, a Tab3 somada fecha com a Tab11."""
    falhas = []
    s3 = t3.groupby(["recorte_geo", "variavel"])["soma"].sum()
    s11 = t11.set_index(["recorte_geo", "variavel"])["soma"]
    for k in sorted(set(s3.index) | set(s11.index)):
        a, b = s3.get(k), s11.get(k)
        if a is None or b is None or abs(a - b) > TOL_SOMA:
            falhas.append(Falha("gn_tab3_tab11", "|".join(k), f"Tab3 somada = {a}; Tab11 = {b}"))
    n3 = t3[t3["variavel"] == RENDIMENTO_TOTAL].groupby("recorte_geo")["n_declarantes"]
    n11 = t11[t11["variavel"] == RENDIMENTO_TOTAL].set_index("recorte_geo")["n_declarantes"]
    for recorte, g in n3:
        if recorte == BRASIL or recorte not in n11.index:
            continue
        publicados, total = int(g.sum()), int(n11[recorte])
        ok = publicados <= total if g.isna().any() else publicados == total
        if not ok:
            falhas.append(
                Falha(
                    "gn_tab3_tab11",
                    f"{recorte}|n_declarantes",
                    f"Tab3 soma {publicados} declarantes publicados ({int(g.isna().sum())} célula(s) "
                    f"suprimida(s)); Tab11 = {total}",
                )
            )
    return falhas


def _nomes(t: pd.DataFrame, diretorio: Path) -> list[Falha]:
    tabela_ufs = ufs.ler_tabela(diretorio)
    if tabela_ufs is None:
        return []
    nomes = set(tabela_ufs["nome"])
    recortes = sorted(set(t["recorte_geo"]) - {BRASIL, EXTERIOR})
    return [
        Falha("gn_ufs", r, f"recorte '{r}' da RFB não é nome de UF em ufs.parquet")
        for r in recortes
        if r not in nomes
    ]


def validar(diretorio: Path) -> list[Falha]:
    caminho = diretorio / f"{TABELA}.parquet"
    if not caminho.exists():
        return [Falha("tabela_ausente", TABELA, f"{caminho} não existe (rode fetch/extract de {ID})")]
    t = pq.read_table(caminho).to_pandas()
    falhas = _so_medias(t) + _medias(t)
    t3 = t[t["dataset_id"] == DATASET_TAB3]
    t11 = t[t["dataset_id"] == DATASET_TAB11]
    falhas += _brasil_tab3(t3)
    falhas += _tab3_tab11(t3[t3["recorte_geo"] != BRASIL], t11[t11["recorte_geo"] != BRASIL])
    falhas += _tab3_tab11(t3[(t3["recorte_geo"] == BRASIL)], t11[t11["recorte_geo"] == BRASIL])
    return falhas + _nomes(t, diretorio)


FONTE = Fonte(id=ID, arquivos=(ARQUIVO,), extrair=extrair, validar=validar)
