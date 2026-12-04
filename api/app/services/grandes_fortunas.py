"""A lista de bilionários da Forbes (bilionarios.parquet), lida sob demanda do release, e as comparações
diretas do perfil com ela.

Cada número servido vem da tabela; o que se calcula é só soma, mínimo e as razões das comparações.
Universos separados: não existe percentil nem posição do usuário na lista.
"""

import json
from pathlib import Path
from typing import Any

import pyarrow.parquet as pq

from app.engine.camadas._comum import Indisponivel, fator_de_moeda
from app.engine.conversoes import converter_moeda
from app.engine.dados import Dados
from app.erros import ErroAPI
from app.schemas.grandes_fortunas import (
    Bilionario,
    Complemento,
    Conversao,
    FonteGrandesFortunas,
    FortunasBrasil,
    FortunasMundo,
    GrandesFortunas,
    ItemComparacao,
    RespostaComparacao,
)
from app.schemas.grandes_fortunas import Referencia as ReferenciaItem
from app.schemas.posicao import Perfil

ARQUIVO = "bilionarios.parquet"
ARQUIVO_BRUTO = "forbes_bilionarios_2026.json"
N_MUNDO = 10
PAIS_BRASIL = "Brazil"
TITULO = "Forbes, World's Billionaires 2026 (lista anual de bilionários)"
BILHAO = 1e9
AVISOS = [
    "O patrimônio é uma ESTIMATIVA da revista Forbes na data de corte, não um valor declarado.",
    "A lista só inclui quem a Forbes identificou com patrimônio acima de US$ 1 bilhão: quem não está nela "
    "pode ter patrimônio igual ou maior.",
    "A nacionalidade é a registrada pela Forbes (countryOfCitizenship), não necessariamente a residência.",
]
AVISO_ESTIMATIVA = "Patrimônio dos bilionários estimado pela Forbes, não declarado."
AVISO_UNIVERSOS = (
    "Comparação direta de valores; o usuário não é posicionado dentro da lista nem há percentil: são "
    "universos diferentes."
)
CODIGOS = (
    "patrimonio_vs_menor_brasil",
    "patrimonio_vs_maior_brasil",
    "patrimonio_vs_maior_mundo",
    "anos_de_renda_para_1bi",
    "anos_de_renda_para_maior_brasil",
    "distancia_para_o_corte",
)


def _pessoa(r: dict[str, Any]) -> Bilionario:
    return Bilionario(
        rank=r["rank"],
        nome=r["nome"],
        patrimonio_usd=r["patrimonio_usd"],
        origem_da_fortuna=r["origem_da_fortuna"],
        pais=r["pais"],
    )


def _acesso(pasta: Path) -> str:
    try:
        manifesto = json.loads((pasta / "manifest.json").read_text(encoding="utf-8"))
        return str(manifesto["fontes"][ARQUIVO_BRUTO]["baixado_em"])[:10]
    except (OSError, KeyError, ValueError) as e:
        raise ErroAPI("sem_dados", "o release não registra a data de acesso da lista da Forbes", 404) from e


def grandes_fortunas(pasta: Path) -> GrandesFortunas:
    caminho = pasta / ARQUIVO
    if not caminho.is_file():
        raise ErroAPI("sem_dados", "este release não tem a lista de grandes fortunas", 404)
    linhas = pq.read_table(caminho).to_pylist()
    if not linhas:
        raise ErroAPI("sem_dados", "a lista de grandes fortunas do release está vazia", 404)
    linhas.sort(key=lambda r: (r["rank"], -r["patrimonio_usd"]))
    brasil = [r for r in linhas if r["pais"] == PAIS_BRASIL]
    if not brasil:
        raise ErroAPI("sem_dados", "a lista do release não tem brasileiros", 404)
    (corte,) = {r["data_corte"] for r in linhas}
    primeira = linhas[0]
    return GrandesFortunas(
        mundo=FortunasMundo(
            total_pessoas=len(linhas),
            patrimonio_total_usd=sum(r["patrimonio_usd"] for r in linhas),
            corte_minimo_usd=min(r["patrimonio_usd"] for r in linhas),
            top=[_pessoa(r) for r in linhas[:N_MUNDO]],
        ),
        brasil=FortunasBrasil(
            total_pessoas=len(brasil),
            patrimonio_total_usd=sum(r["patrimonio_usd"] for r in brasil),
            menor_usd=min(r["patrimonio_usd"] for r in brasil),
            top=[_pessoa(r) for r in brasil],
        ),
        data_corte=corte,
        fonte=FonteGrandesFortunas(
            id=primeira["dataset_id"],
            titulo=TITULO,
            url=primeira["url"],
            ano=int(primeira["ano_ref"]),
            acesso=_acesso(pasta),
        ),
        avisos=list(AVISOS),
    )


# ---------- formatação em pt-BR ----------


def _num(x: float, casas: int = 0) -> str:
    return f"{x:,.{casas}f}".replace(",", "X").replace(".", ",").replace("X", ".")


def _escala(x: float, simbolo: str) -> str:
    if x >= BILHAO:
        v = round(x / BILHAO, 1)
        return f"{simbolo} {_num(v, 1)} {'bilhão' if v == 1 else 'bilhões'}"
    if x >= 1e6:
        v = round(x / 1e6, 1)
        return f"{simbolo} {_num(v, 1)} {'milhão' if v == 1 else 'milhões'}"
    return f"{simbolo} {_num(x)}"


def usd(x: float) -> str:
    return _escala(x, "US$")


def brl(x: float) -> str:
    return _escala(x, "R$")


def _vezes(x: float) -> str:
    return _num(x, 2) if x < 10 else _num(x, 1) if x < 1000 else _num(x)


def _anos(x: float) -> str:
    return _num(x, 1) if x < 10 else _num(x)


# ---------- comparação ----------


def _indisponivel(codigo: str, motivo: str) -> ItemComparacao:
    return ItemComparacao(
        codigo=codigo,
        disponivel=False,
        valor=None,
        unidade=None,
        complemento=None,
        explicacao=None,
        referencia=None,
        motivo=motivo,
        avisos=[],
    )


def _referencia(p: Bilionario | None, patrimonio: float, descricao: str) -> ReferenciaItem:
    return ReferenciaItem(
        nome=None if p is None else p.nome,
        patrimonio_usd=patrimonio,
        rank=None if p is None else p.rank,
        descricao=descricao,
    )


def _conversao(dados: Dados, base: int) -> tuple[Conversao, float] | str:
    """A taxa que o release já usa em dólares: câmbio médio anual (PTAX, SGS 3694) do ano da lista ou, sem
    ele, do ano mais próximo (mesma função da camada eua_patrimonio, no modo câmbio)."""
    try:
        ano, taxa, _ = fator_de_moeda(base, "cambio", dados)
    except Indisponivel as e:
        return e.motivo
    fonte = f"Banco Central do Brasil (SGS 3694), câmbio livre, dólar americano (venda), média anual de {ano}"
    return Conversao(taxa=taxa, data=f"{ano} (média anual)", fonte=fonte), taxa


def comparar(perfil: Perfil, lista: GrandesFortunas, dados: Dados, versao: str) -> RespostaComparacao:
    avisos = [
        AVISO_ESTIMATIVA,
        AVISO_UNIVERSOS,
        f"Patrimônio dos bilionários na data de corte da lista ({lista.data_corte}).",
        "Valores do perfil tratados como R$ de hoje, sem deflação.",
    ]
    conv = _conversao(dados, lista.fonte.ano)
    if isinstance(conv, str):
        itens = [_indisponivel(c, conv) for c in CODIGOS]
        return RespostaComparacao(
            release=versao, data_corte=lista.data_corte, conversao=None, itens=itens, avisos=avisos
        )
    conversao, taxa = conv
    item_aviso = [
        AVISO_ESTIMATIVA,
        f"Conversão a R$ {_num(taxa, 4)} por US$, câmbio médio de {conversao.data}; "
        f"patrimônio dos bilionários em {lista.data_corte}.",
    ]
    mundo_1, br_1, br_ultimo = lista.mundo.top[0], lista.brasil.top[0], lista.brasil.top[-1]

    liquido_brl: float | None = None
    motivo_patr: str | None = None
    if perfil.bens is None:
        motivo_patr = "preencha bens para ver isto"
    else:
        liquido_brl = perfil.bens - (perfil.dividas or 0.0)
        if liquido_brl <= 0:
            motivo_patr = "o patrimônio líquido (bens menos dívidas) não é positivo"
            liquido_brl = None
    liquido_usd = None if liquido_brl is None else converter_moeda(liquido_brl, taxa)

    def vs(codigo: str, alvo: Bilionario, quem: str) -> ItemComparacao:
        if liquido_usd is None or liquido_brl is None:
            return _indisponivel(codigo, motivo_patr or "")
        razao = alvo.patrimonio_usd / liquido_usd
        meu = f"o seu patrimônio líquido ({brl(liquido_brl)}, ou {usd(liquido_usd)})"
        if razao >= 1:
            texto = (
                f"{alvo.nome}, {quem}, tem patrimônio estimado de {usd(alvo.patrimonio_usd)}: "
                f"equivale a {_vezes(razao)} vezes {meu}."
            )
        else:
            texto = (
                f"{meu[0].upper()}{meu[1:]} é maior que o de {alvo.nome}, {quem}, estimado em "
                f"{usd(alvo.patrimonio_usd)}: o dele equivale a {_vezes(razao)} do seu."
            )
        return ItemComparacao(
            codigo=codigo,
            disponivel=True,
            valor=razao,
            unidade="vezes",
            complemento=None,
            explicacao=texto,
            referencia=_referencia(alvo, alvo.patrimonio_usd, f"{alvo.nome}, {quem}"),
            motivo=None,
            avisos=item_aviso,
        )

    renda_anual_brl: float | None = None
    motivo_renda: str | None = None
    if perfil.renda_pessoal_mensal is None:
        motivo_renda = "preencha renda_pessoal_mensal para ver isto"
    elif perfil.renda_pessoal_mensal <= 0:
        motivo_renda = "a renda pessoal é zero: nenhum número de anos a alcançaria"
    else:
        renda_anual_brl = perfil.renda_pessoal_mensal * 12

    def anos(codigo: str, patrimonio_usd: float, alvo: Bilionario | None, descricao: str) -> ItemComparacao:
        if renda_anual_brl is None:
            return _indisponivel(codigo, motivo_renda or "")
        n = patrimonio_usd * taxa / renda_anual_brl
        quanto = (
            "US$ 1 bilhão"
            if alvo is None
            else f"o patrimônio estimado de {alvo.nome} ({usd(patrimonio_usd)})"
        )
        return ItemComparacao(
            codigo=codigo,
            disponivel=True,
            valor=n,
            unidade="anos",
            complemento=None,
            explicacao=(
                f"Com a sua renda pessoal de {brl(renda_anual_brl)} por ano, sem gastar nada e sem "
                f"rendimento, seriam necessários {_anos(n)} anos para somar {quanto}."
            ),
            referencia=_referencia(alvo, patrimonio_usd, descricao),
            motivo=None,
            avisos=item_aviso,
        )

    def distancia() -> ItemComparacao:
        codigo = "distancia_para_o_corte"
        if liquido_usd is None or liquido_brl is None:
            return _indisponivel(codigo, motivo_patr or "")
        corte_usd = lista.mundo.corte_minimo_usd
        corte_brl = corte_usd * taxa
        falta = max(0.0, corte_brl - liquido_brl)
        multiplo = corte_usd / liquido_usd
        if falta > 0:
            texto = (
                f"O menor patrimônio da lista é {usd(corte_usd)} ({brl(corte_brl)}); faltam {brl(falta)} ao "
                f"seu patrimônio líquido ({brl(liquido_brl)}), que teria de ser multiplicado por "
                f"{_vezes(multiplo)}."
            )
        else:
            texto = (
                f"O menor patrimônio da lista é {usd(corte_usd)} ({brl(corte_brl)}); o seu patrimônio "
                f"líquido ({brl(liquido_brl)}) já o alcança."
            )
        return ItemComparacao(
            codigo=codigo,
            disponivel=True,
            valor=falta,
            unidade="R$",
            complemento=Complemento(valor=multiplo, unidade="vezes o patrimônio líquido atual"),
            explicacao=texto,
            referencia=_referencia(None, corte_usd, "menor patrimônio da lista (corte mínimo)"),
            motivo=None,
            avisos=item_aviso,
        )

    itens = [
        vs("patrimonio_vs_menor_brasil", br_ultimo, "último brasileiro da lista"),
        vs("patrimonio_vs_maior_brasil", br_1, "primeiro brasileiro da lista"),
        vs("patrimonio_vs_maior_mundo", mundo_1, "primeiro do mundo na lista"),
        anos("anos_de_renda_para_1bi", BILHAO, None, "US$ 1 bilhão"),
        anos(
            "anos_de_renda_para_maior_brasil",
            br_1.patrimonio_usd,
            br_1,
            f"{br_1.nome}, o primeiro brasileiro da lista",
        ),
        distancia(),
    ]
    return RespostaComparacao(
        release=versao, data_corte=lista.data_corte, conversao=conversao, itens=itens, avisos=avisos
    )
