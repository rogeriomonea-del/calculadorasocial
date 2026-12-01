"""Checagens genéricas da tabela de distribuições, testes-ouro e checagens próprias das fontes.

Cada checagem é uma função pura `(tabela) -> list[Falha]`.
"""

from __future__ import annotations

import re
from collections import Counter
from collections.abc import Callable, Mapping, Sequence
from pathlib import Path
from typing import Any

import pandas as pd
import pyarrow.parquet as pq

from calc_data.fonte import Falha, Fonte
from calc_data.ouro import CASOS, CasoOuro
from calc_data.schema import ler_distribuicoes
from calc_data.sources import base_pacote

CHAVE: tuple[str, ...] = (
    "dataset_id",
    "pais",
    "recorte_geo",
    "ano_ref",
    "variavel",
    "estatistica",
    "faixa_idade",
    "sexo",
    "outro_recorte",
    "percentil_inf",
    "percentil_sup",
)
SERIE: tuple[str, ...] = ("dataset_id", "pais", "recorte_geo", "ano_ref", "variavel", "faixa_idade", "sexo")
SERIE_RFB: tuple[str, ...] = ("dataset_id", "pais", "recorte_geo", "ano_ref", "faixa_idade", "sexo")
LIMITE = "limite_superior"
MAXIMOS_RFB = frozenset({"centil_rfb_100", "centil_rfb_110", "centil_rfb_120"})
ESTATISTICAS_COM_VALOR = ("limite_superior", "contagem", "soma", "media")
BASES_CONSTANTES = frozenset({"constante_2025_C-CPI-U", "PPP_2021"})
RASTREABILIDADE = ("dataset_id", "ano_ref", "orgao", "url", "localizacao")
CONCEITO_NACIONAL_AC2024 = re.compile(r"^RFB_CENTIS_AC2024_(RTB|RB\d+)$")
CONCEITOS_AC2024 = frozenset({"RTB", *(f"RB{i}" for i in range(1, 11))})
VARIAVEL_CONTAGEM_RFB = "contribuintes"
CENTIL_RFB = re.compile(r"^centil_rfb_(\d+)$")
ANO = re.compile(r"(?<!\d)(\d{4})(?!\d)")
MAX_EXEMPLOS = 3
SEXOS = frozenset({"total", "masculino", "feminino", "nao_declarado"})


def _txt(v: Any) -> str:
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return "NA"
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v)


def _chave(valores: Sequence[Any] | Any) -> str:
    if not isinstance(valores, tuple):
        valores = (valores,)
    return "|".join(_txt(v) for v in valores)


def _grupos(t: pd.DataFrame, colunas: Sequence[str]) -> Any:
    return t.groupby(list(colunas), dropna=False, sort=True)


def chave_unica(tabela: pd.DataFrame) -> list[Falha]:
    dup = tabela[tabela.duplicated(list(CHAVE), keep=False)]
    falhas = []
    for chave, g in _grupos(dup, CHAVE):
        locais = ", ".join(_txt(x) for x in g["localizacao"].head(MAX_EXEMPLOS))
        falhas.append(Falha("chave_unica", _chave(chave), f"{len(g)} linhas com a mesma chave ({locais})"))
    return falhas


def limiares_nao_decrescentes(tabela: pd.DataFrame) -> list[Falha]:
    t = tabela[(tabela["estatistica"] == LIMITE) & ~tabela["outro_recorte"].isin(MAXIMOS_RFB)]
    falhas = []
    for chave, g in _grupos(t, SERIE):
        g = g.sort_values(["percentil_sup", "percentil_inf"], kind="stable")
        valores = g["valor"].to_numpy()
        pcts = g["percentil_sup"].to_numpy()
        quedas = [i for i in range(1, len(valores)) if valores[i] < valores[i - 1]]
        if quedas:
            exemplos = "; ".join(
                f"P{_txt(pcts[i])}={_txt(valores[i])} < P{_txt(pcts[i - 1])}={_txt(valores[i - 1])}"
                for i in quedas[:MAX_EXEMPLOS]
            )
            falhas.append(
                Falha("limiares_nao_decrescentes", _chave(chave), f"{len(quedas)} decréscimo(s): {exemplos}")
            )
    return falhas


def valor_preenchido(tabela: pd.DataFrame) -> list[Falha]:
    t = tabela[tabela["estatistica"].isin(ESTATISTICAS_COM_VALOR) & tabela["valor"].isna()]
    falhas = []
    for (ds, est), g in _grupos(t, ("dataset_id", "estatistica")):
        locais = ", ".join(_txt(x) for x in g["localizacao"].head(MAX_EXEMPLOS))
        falhas.append(Falha("valor_preenchido", _chave((ds, est)), f"{len(g)} valor(es) nulo(s) em {locais}"))
    return falhas


def contagens_rfb(tabela: pd.DataFrame) -> list[Falha]:
    """Coerência das contagens de contribuintes das tabelas de centis da RFB.

    - toda série `contagem` de dataset RFB_* tem `variavel` = contribuintes;
    - centil 100 = soma de 101-110 e centil 110 = soma de 111-120;
    - na chave nacional do AC2024, os 11 conceitos (RTB, RB1..RB10) estão presentes e têm a
      mesma soma dos centis 1-100.
    """
    contagens = tabela[
        tabela["dataset_id"].fillna("").str.startswith("RFB_") & (tabela["estatistica"] == "contagem")
    ]
    falhas = []
    outras = contagens[contagens["variavel"] != VARIAVEL_CONTAGEM_RFB]
    for chave, g in _grupos(outras, (*SERIE_RFB, "variavel")):
        falhas.append(
            Falha(
                "contagens_rfb",
                _chave(chave),
                f"contagem com variavel '{_txt(chave[-1])}' ({len(g)} linhas); "
                f"esperada '{VARIAVEL_CONTAGEM_RFB}'",
            )
        )
    t = contagens[contagens["variavel"] == VARIAVEL_CONTAGEM_RFB]
    centil = t["outro_recorte"].fillna("").str.extract(CENTIL_RFB, expand=False)
    t = t.assign(_centil=pd.to_numeric(centil)).dropna(subset=["_centil"])
    nacionais: dict[tuple[Any, ...], dict[str, float]] = {}
    for chave, g in _grupos(t, SERIE_RFB):
        por_centil = g.groupby("_centil")["valor"].sum()
        for topo, de, ate in ((100, 101, 110), (110, 111, 120)):
            if topo not in por_centil.index:
                falhas.append(Falha("contagens_rfb", _chave(chave), f"centil_rfb_{topo} ausente"))
                continue
            soma = float(por_centil[(por_centil.index >= de) & (por_centil.index <= ate)].sum())
            if soma != float(por_centil[topo]):
                falhas.append(
                    Falha(
                        "contagens_rfb",
                        _chave(chave),
                        f"soma dos centis {de}-{ate} = {_txt(soma)} != centil_rfb_{topo} = "
                        f"{_txt(float(por_centil[topo]))}",
                    )
                )
        ds = chave[0]
        if CONCEITO_NACIONAL_AC2024.match(str(ds)):
            resto = chave[1:]
            soma_1_100 = float(por_centil[(por_centil.index >= 1) & (por_centil.index <= 100)].sum())
            nacionais.setdefault(resto, {})[str(ds)] = soma_1_100
    for resto, por_conceito in nacionais.items():
        conceitos = {ds.removeprefix("RFB_CENTIS_AC2024_") for ds in por_conceito}
        if conceitos != CONCEITOS_AC2024:
            ausentes = ", ".join(sorted(CONCEITOS_AC2024 - conceitos)) or "nenhum"
            extras = ", ".join(sorted(conceitos - CONCEITOS_AC2024)) or "nenhum"
            falhas.append(
                Falha(
                    "contagens_rfb",
                    _chave(("RFB_CENTIS_AC2024_*", *resto)),
                    f"conceitos nacionais diferentes dos 11 (RTB, RB1..RB10): "
                    f"ausentes {ausentes}; inesperados {extras}",
                )
            )
        if len(set(por_conceito.values())) > 1:
            detalhe = ", ".join(f"{ds}={_txt(v)}" for ds, v in sorted(por_conceito.items()))
            falhas.append(
                Falha(
                    "contagens_rfb",
                    _chave(("RFB_CENTIS_AC2024_*", *resto)),
                    f"soma dos centis 1-100 difere entre conceitos: {detalhe}",
                )
            )
    return falhas


def moeda_ano_coerentes(tabela: pd.DataFrame) -> list[Falha]:
    falhas = []
    limites = tabela[tabela["estatistica"] == LIMITE]
    for ds, g in _grupos(limites, ("dataset_id",)):
        moedas = sorted(_txt(m) for m in g["moeda"].unique())
        if len(moedas) > 1:
            falhas.append(
                Falha("moeda_ano_coerentes", _chave(ds), f"limite_superior em mais de uma moeda: {moedas}")
            )
    bases = tabela[tabela["base_preco"].notna() & ~tabela["base_preco"].isin(BASES_CONSTANTES)]
    for (ds, ano, base), g in _grupos(bases, ("dataset_id", "ano_ref", "base_preco")):
        anos = {int(a) for a in ANO.findall(str(base))}
        if anos and anos != {int(ano)}:
            falhas.append(
                Falha(
                    "moeda_ano_coerentes",
                    _chave((ds, ano)),
                    f"base_preco '{base}' cita ano diferente do ano_ref {ano} ({len(g)} linhas)",
                )
            )
    return falhas


def testes_ouro(tabela: pd.DataFrame, casos: Sequence[CasoOuro] = CASOS) -> list[Falha]:
    limites = tabela[tabela["estatistica"] == LIMITE]
    falhas = []
    for c in casos:
        chave = _chave(
            (c.dataset_id, c.pais, c.recorte_geo, c.ano_ref, c.variavel, f"P{_txt(c.percentil_sup)}")
        )
        casam = limites[
            (limites["dataset_id"] == c.dataset_id)
            & (limites["pais"] == c.pais)
            & (limites["recorte_geo"] == c.recorte_geo)
            & (limites["ano_ref"] == c.ano_ref)
            & (limites["variavel"] == c.variavel)
            & (limites["percentil_sup"] == c.percentil_sup)
        ]
        if len(casam) != 1:
            falhas.append(Falha("testes_ouro", chave, f"{len(casam)} linhas casam com o caso (esperada 1)"))
        elif float(casam["valor"].iloc[0]) != c.valor:
            falhas.append(
                Falha(
                    "testes_ouro",
                    chave,
                    f"valor {_txt(float(casam['valor'].iloc[0]))} != esperado {_txt(c.valor)}",
                )
            )
    return falhas


def rastreabilidade(tabela: pd.DataFrame) -> list[Falha]:
    falhas = []
    for coluna in RASTREABILIDADE:
        nulos = tabela[tabela[coluna].isna()]
        for ds, g in _grupos(nulos, ("dataset_id",)):
            falhas.append(Falha("rastreabilidade", _chave(ds), f"{len(g)} linha(s) com {coluna} nulo"))
    return falhas


def vocabulario_sexo(tabela: pd.DataFrame) -> list[Falha]:
    """`sexo` está em {total, masculino, feminino, nao_declarado} ou é nulo."""
    t = tabela[tabela["sexo"].notna() & ~tabela["sexo"].isin(SEXOS)]
    falhas = []
    for chave, g in _grupos(t, ("dataset_id", "sexo")):
        falhas.append(
            Falha(
                "vocabulario_sexo",
                _chave(chave),
                f"{len(g)} linha(s) com sexo fora de {sorted(SEXOS)}",
            )
        )
    return falhas


CHECAGENS: tuple[Callable[[pd.DataFrame], list[Falha]], ...] = (
    chave_unica,
    limiares_nao_decrescentes,
    valor_preenchido,
    contagens_rfb,
    moeda_ano_coerentes,
    testes_ouro,
    rastreabilidade,
    vocabulario_sexo,
)


def validar_tabela(tabela: pd.DataFrame, casos: Sequence[CasoOuro] = CASOS) -> list[Falha]:
    falhas: list[Falha] = []
    for checagem in CHECAGENS:
        falhas.extend(testes_ouro(tabela, casos) if checagem is testes_ouro else checagem(tabela))
    return falhas


def datasets_declarados(diretorio: Path, fontes: Mapping[str, Fonte]) -> list[Falha]:
    """Cada `distribuicoes/<fonte>.parquet` só tem dataset_ids declarados em `datasets` pela fonte.

    A fonte-andaime `base_pacote` é isenta; arquivos de fontes não registradas e o layout de
    release (`distribuicoes.parquet` único) não são checados.
    """
    falhas = []
    for fonte in fontes.values():
        caminho = diretorio / "distribuicoes" / f"{fonte.id}.parquet"
        if fonte.id == base_pacote.ID or not caminho.exists():
            continue
        ids = pq.read_table(caminho, columns=["dataset_id"]).column("dataset_id").to_pylist()
        contagem = Counter(_txt(i) for i in ids)
        for ds in sorted(set(contagem) - set(fonte.datasets)):
            falhas.append(
                Falha(
                    "datasets_declarados",
                    _chave((fonte.id, ds)),
                    f"{contagem[ds]} linha(s) de dataset_id não declarado em {fonte.id}.datasets",
                )
            )
    return falhas


def validar_diretorio(
    diretorio: Path, fontes: Mapping[str, Fonte], casos: Sequence[CasoOuro] = CASOS
) -> list[Falha]:
    """Checagens genéricas sobre `distribuicoes`, `datasets_declarados` e `validar` de cada fonte."""
    falhas = validar_tabela(ler_distribuicoes(diretorio), casos)
    falhas.extend(datasets_declarados(diretorio, fontes))
    for fonte in fontes.values():
        if fonte.validar is not None:
            falhas.extend(fonte.validar(diretorio))
    return falhas


def contar_series(tabela: pd.DataFrame) -> int:
    """Número de séries de `limite_superior` (mesma definição de série da monotonicidade)."""
    t = tabela[tabela["estatistica"] == LIMITE]
    return len(t.drop_duplicates(list(SERIE)))
