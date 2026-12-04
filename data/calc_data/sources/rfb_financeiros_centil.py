"""Saldo de aplicações financeiras por centil de renda RB4 (AC 2024) → `financeiros_centil.parquet`.

Lê a aba BRV de `rfb_centis_br_ac2024.xlsx` ("Tabela V", classificada por RB4, o conceito padrão da
calculadora). São 120 linhas de dados (linhas 8 a 127), mas NÃO são 120 centis independentes:

- linhas 8-107 (códigos 1..100): os 100 centis de renda; só estes somam o total do Brasil;
- linhas 108-117 (códigos 101..110): o centil 100 (top 1%) subdividido em 10 partes de 0,1 ponto
  percentual; o código 110 é o top 0,1%;
- linhas 118-127 (códigos 111..120): o código 110 (último décimo) subdividido em 10; o código 120 é
  o top 0,01%.

Somar as 120 linhas contaria o topo duas vezes (42.134.939 contribuintes em vez de 41.676.499).
`soma_nos_100_centis` marca as linhas que entram no total; a validação confere que as subdivisões
fecham exatamente com o centil que dividem.

Colunas lidas (cabeçalho = rótulo do grupo na linha 5 + rótulo da coluna na linha 6):
C "Quantidade de Contribu intes" (sic); E "RB4 / Limite superior de RB4 do Centil";
AS "Bens e Direitos / Total Bens e Direitos"; AV "Bens e Direitos / Financeiros";
BA "Bens e Direitos - Brasil / Financeiros - Brasil"; BF "Bens e Direitos - Exterior / Financeiros -
Exterior". A planilha NÃO define o que entra em "Financeiros" (a aba não tem notas): não diz se inclui
participações societárias, VGBL, cripto ou ouro. Os valores são em R$ a valor declarado em 31/12/2024
(custo de aquisição, não valor de mercado). O ranking é por renda, não por patrimônio: a média de
financeiros por centil não é monotônica e o centil não é a posição na riqueza financeira.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

from calc_data.erros import LayoutInesperado
from calc_data.fonte import Falha, Fonte
from calc_data.log import evento
from calc_data.sources import rfb_centis_br as cb
from calc_data.sources import rfb_grandes_numeros as gn

ID = "rfb_financeiros_centil"
TABELA = "financeiros_centil"
DATASET = "RFB_CENTIS_AC2024_RB4_FINANCEIROS"
FONTE_ID = cb.ARQUIVO.fonte_id
ANO_REF = 2024
ABA = "BRV"
CONCEITO = "RB4"
CENTIS_PUROS = 100
ESPERADO_CONTRIBUINTES = 41_676_499  # = Tab11 Brasil das Grandes Números e a soma 1..100 de todas as BR*
ESPERADO_FINANCEIROS = 10_365_918_295_015.83  # soma AV dos centis 1..100 (R$ 10,37 tri), lida do bruto
TOL_REAIS = 1.0
TOL_FINANCEIROS_REL = 1e-6
BASE_PRECO = gn.BASE_ESTOQUE
NIVEL_CENTIL = "centil"
NIVEL_DECIMO = "decimo_do_centil_100"  # códigos 101..110
NIVEL_CENTESIMO = "centesimo_do_decimo_final"  # códigos 111..120
ROTULOS = (
    "C: 'Quantidade de Contribu intes' (sic); E: 'RB4' / 'Limite superior de RB4 do Centil'; "
    "AS: 'Bens e Direitos' / 'Total Bens e Direitos'; AV: 'Bens e Direitos' / 'Financeiros'; "
    "BA: 'Bens e Direitos - Brasil' / 'Financeiros - Brasil'; "
    "BF: 'Bens e Direitos - Exterior' / 'Financeiros - Exterior'"
)
NOTA = (
    "o rótulo 'Financeiros' não é definido na planilha (sem notas na aba): não diz se inclui "
    "participações societárias, VGBL, cripto ou ouro; valor declarado em 31/12/2024, não de mercado; "
    "centis de RENDA (RB4), não de patrimônio; só declarantes de IR; a média é saldo / contribuintes do "
    "centil (contribuintes, não pessoas distintas de uma população); linhas com "
    "soma_nos_100_centis = False subdividem o centil 100 e não podem ser somadas com os centis 1..100"
)
COLUNAS: tuple[str, ...] = (
    "dataset_id", "ano_ref", "fonte", "url", "localizacao", "codigo_centil", "nivel", "centil_inf",
    "centil_sup", "soma_nos_100_centis", "n_contribuintes", "limite_sup_rb4_brl",
    "bens_direitos_total_brl", "financeiros_total_brl", "financeiros_brasil_brl",
    "financeiros_exterior_brl", "media_financeiros_por_contribuinte_brl", "rotulos_das_colunas", "moeda",
    "base_preco", "notas",
)  # fmt: skip
ANCORAS_EXTRA = {
    "AV6": "Financeiros",
    "BA6": "Financeiros - Brasil",
    "BF6": "Financeiros - Exterior",
    "AX5": "Bens e Direitos - Brasil",
    "BC5": "Bens e Direitos - Exterior",
}


def nivel(codigo: int) -> str:
    if codigo <= CENTIS_PUROS:
        return NIVEL_CENTIL
    return NIVEL_DECIMO if codigo <= 110 else NIVEL_CENTESIMO


def centis(caminho: Path) -> pd.DataFrame:
    """Uma linha por linha de dados da aba BRV (120), com âncoras de cabeçalho conferidas."""
    abas = cb.ler_abas(caminho, list(cb.CONCEITOS))
    linhas = abas[ABA]
    cb.exigir_ancoras(
        ABA, linhas, {**cb.ancoras_renda(CONCEITO, f"Tabela V - {cb.TITULO_AC2024}"), **ANCORAS_EXTRA}
    )
    saida: list[dict[str, Any]] = []
    for c, (n, r) in enumerate(cb.centis_de_renda(ABA, linhas), start=1):
        num = {col: float(cb.numero(ABA, r, n, col)) for col in ("C", "E", "AS", "AV", "BA", "BF")}
        lo, hi = cb.rfb_band(c)
        contrib = int(num["C"])
        if contrib <= 0:
            raise LayoutInesperado(f"{ABA}!C{n}: contribuintes não positivos ({contrib})")
        saida.append(
            {
                "dataset_id": DATASET,
                "ano_ref": ANO_REF,
                "fonte": FONTE_ID,
                "url": cb.ARQUIVO.url,
                "localizacao": f"{ABA}!B{n}:BF{n} (colunas C, E, AS, AV, BA, BF)",
                "codigo_centil": c,
                "nivel": nivel(c),
                "centil_inf": lo,
                "centil_sup": hi,
                "soma_nos_100_centis": c <= CENTIS_PUROS,
                "n_contribuintes": contrib,
                "limite_sup_rb4_brl": num["E"],
                "bens_direitos_total_brl": num["AS"],
                "financeiros_total_brl": num["AV"],
                "financeiros_brasil_brl": num["BA"],
                "financeiros_exterior_brl": num["BF"],
                "media_financeiros_por_contribuinte_brl": num["AV"] / contrib,
                "rotulos_das_colunas": ROTULOS,
                "moeda": "BRL",
                "base_preco": BASE_PRECO,
                "notas": NOTA,
            }
        )
    return pd.DataFrame(saida, columns=list(COLUNAS))


def extrair_de(caminho: Path, staging_dir: Path) -> list[str]:
    t = centis(caminho)
    staging_dir.mkdir(parents=True, exist_ok=True)
    pq.write_table(pa.Table.from_pandas(t, preserve_index=False), staging_dir / f"{TABELA}.parquet")
    evento("tabela_gravada", fonte=ID, tabela=TABELA, linhas=len(t))
    return [TABELA]


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    return extrair_de(raw_dir / cb.ARQUIVO.nome, staging_dir)


def _subdivisao(t: pd.DataFrame, pai: int, filhos: range) -> list[Falha]:
    """As 10 subdivisões de `pai` fecham exatamente com ele (contribuintes e valores em R$)."""
    p = t[t["codigo_centil"] == pai].iloc[0]
    f = t[t["codigo_centil"].isin(filhos)]
    falhas = []
    if int(f["n_contribuintes"].sum()) != int(p["n_contribuintes"]):
        falhas.append(
            Falha(
                "financeiros_subdivisao",
                f"{pai}|n_contribuintes",
                f"subdivisões somam {int(f['n_contribuintes'].sum())}; "
                f"código {pai} = {int(p['n_contribuintes'])}",
            )
        )
    for col in (
        "bens_direitos_total_brl",
        "financeiros_total_brl",
        "financeiros_brasil_brl",
        "financeiros_exterior_brl",
    ):
        if abs(float(f[col].sum()) - float(p[col])) > TOL_REAIS * len(f):
            falhas.append(
                Falha(
                    "financeiros_subdivisao",
                    f"{pai}|{col}",
                    f"subdivisões somam {f[col].sum()}; código {pai} = {p[col]}",
                )
            )
    return falhas


def validar_tabela(t: pd.DataFrame) -> list[Falha]:
    falhas: list[Falha] = []
    if sorted(t["codigo_centil"]) != list(range(1, 121)):
        return [Falha("financeiros_codigos", TABELA, "esperados os códigos 1..120, um de cada")]
    puros = t[t["soma_nos_100_centis"]]
    if sorted(puros["codigo_centil"]) != list(range(1, CENTIS_PUROS + 1)):
        falhas.append(
            Falha("financeiros_marca_soma", TABELA, "soma_nos_100_centis deve marcar os códigos 1..100")
        )
    n = int(puros["n_contribuintes"].sum())
    if n != ESPERADO_CONTRIBUINTES:
        falhas.append(
            Falha(
                "financeiros_total_contribuintes",
                TABELA,
                f"centis 1..100 somam {n}; esperado {ESPERADO_CONTRIBUINTES}",
            )
        )
    fin = float(puros["financeiros_total_brl"].sum())
    if abs(fin - ESPERADO_FINANCEIROS) > ESPERADO_FINANCEIROS * TOL_FINANCEIROS_REL:
        falhas.append(
            Falha(
                "financeiros_total_saldo",
                TABELA,
                f"centis 1..100 somam R$ {fin:,.2f}; esperado R$ {ESPERADO_FINANCEIROS:,.2f}",
            )
        )
    falhas += _subdivisao(t, 100, range(101, 111)) + _subdivisao(t, 110, range(111, 121))
    dif = (t["financeiros_total_brl"] - t["financeiros_brasil_brl"] - t["financeiros_exterior_brl"]).abs()
    if (dif > TOL_REAIS).any():
        falhas.append(
            Falha(
                "financeiros_brasil_mais_exterior",
                TABELA,
                f"{int((dif > TOL_REAIS).sum())} linha(s) com AV != BA + BF",
            )
        )
    media = t["financeiros_total_brl"] / t["n_contribuintes"]
    if ((media - t["media_financeiros_por_contribuinte_brl"]).abs() > 1e-6).any():
        falhas.append(Falha("financeiros_media", TABELA, "média diferente de saldo / contribuintes"))
    return falhas


def _contra_grandes_numeros(t: pd.DataFrame, diretorio: Path) -> list[Falha]:
    """Se a tabela das Grandes Números está no diretório: contribuintes e bens batem com a Tab11 Brasil."""
    caminho = diretorio / f"{gn.TABELA}.parquet"
    if not caminho.exists():
        return []
    b = pq.read_table(caminho).to_pandas()
    b = b[(b["dataset_id"] == gn.DATASET_TAB11) & (b["recorte_geo"] == gn.BRASIL)]
    puros = t[t["soma_nos_100_centis"]]
    falhas = []
    n11 = b.loc[b["variavel"] == "bens_e_direitos", "n_declarantes"]
    s11 = b.loc[b["variavel"] == "bens_e_direitos", "soma"]
    if len(n11) == 1 and int(n11.iloc[0]) != int(puros["n_contribuintes"].sum()):
        falhas.append(
            Falha(
                "financeiros_vs_tab11",
                "n_contribuintes",
                f"centis somam {int(puros['n_contribuintes'].sum())}; Tab11 Brasil {int(n11.iloc[0])}",
            )
        )
    if len(s11) == 1 and abs(float(puros["bens_direitos_total_brl"].sum()) - float(s11.iloc[0])) > 100:
        falhas.append(
            Falha(
                "financeiros_vs_tab11",
                "bens_direitos",
                f"centis somam {puros['bens_direitos_total_brl'].sum()}; Tab11 Brasil {s11.iloc[0]}",
            )
        )
    return falhas


def validar(diretorio: Path) -> list[Falha]:
    caminho = diretorio / f"{TABELA}.parquet"
    if not caminho.exists():
        return [Falha("tabela_ausente", TABELA, f"{caminho} não existe (rode extract de {ID})")]
    t = pq.read_table(caminho).to_pandas()
    return validar_tabela(t) + _contra_grandes_numeros(t, diretorio)


FONTE = Fonte(id=ID, arquivos=(cb.ARQUIVO,), extrair=extrair, validar=validar)
