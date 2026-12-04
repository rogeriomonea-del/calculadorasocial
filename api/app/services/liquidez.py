"""A régua de patrimônio em investimentos: tabelas de liquidez lidas sob demanda do release.

Cada número servido vem de uma tabela; o que se calcula aqui é divisão, soma e a escolha de linhas. No Brasil
não há distribuição de pessoas por saldo investido: a régua brasileira são marcos e referências. Só os EUA têm
percentil (SCF), e ele é calculado pelo mesmo motor que as camadas usam.
"""

import math
import re
from pathlib import Path
from typing import Any

import pyarrow.parquet as pq

from app.engine.camadas._comum import (
    Indisponivel,
    buscar,
    fator_de_moeda,
    montar,
    para_dezembro,
    para_dolar,
    posicionar,
)
from app.engine.dados import Dados
from app.engine.tipos import Filtros, Resultado
from app.erros import ErroAPI
from app.schemas.liquidez import (
    BensPorTipo,
    BrasilLiquidez,
    CentilRenda,
    ConversaoLiquidez,
    ConversaoMoeda,
    CriterioAltaRenda,
    DistribuicaoEUA,
    EUALiquidez,
    FinanceirosPorCentil,
    FonteLiquidez,
    ItemComparacaoLiquidez,
    Lacuna,
    LinhaVarejo,
    Liquidez,
    Marco,
    PercentilEUA,
    ReferenciaItem,
    RespostaComparacaoLiquidez,
    SegmentosVarejo,
    TipoDeAplicacao,
)
from app.schemas.posicao import Perfil
from app.services.grandes_fortunas import usd

ARQ_PRIVATE = "liquidez_private.parquet"
ARQ_VAREJO = "liquidez_varejo.parquet"
ARQ_RAIO_X = "raio_x_investidor.parquet"
ARQ_CENTIL = "financeiros_centil.parquet"
ARQ_BENS = "bens_por_tipo.parquet"
ARQUIVOS = (ARQ_PRIVATE, ARQ_VAREJO, ARQ_RAIO_X, ARQ_CENTIL, ARQ_BENS, "distribuicoes.parquet")

DS_FIN = "FED_SCF_2025_MICRO_FIN"
DS_LIQ = "FED_SCF_2025_MICRO_LIQ"
EUA = "Estados Unidos"
PERCENTIS_EUA = (10, 25, 50, 75, 90, 95, 99)
MODOS = ("ppc", "cambio")
CODIGO_CENTIL_TOPO = (110, 120)  # 0,1% e 0,01% do topo
DS_RENDA_RB4 = "RFB_CENTIS_AC2024_RB4"

TITULO_PRIVATE = "ANBIMA, Estatísticas de Distribuição de Produtos de Investimento: Private"
TITULO_VAREJO = "ANBIMA, Estatísticas de Distribuição de Produtos de Investimento: Varejo"
TITULO_RAIO_X = "ANBIMA/Datafolha, Raio X do Investidor Brasileiro, 8ª edição"
TITULO_CENTIL = "Receita Federal, centis de renda (RB4) com bens e direitos financeiros, IRPF"
TITULO_BENS = "Receita Federal, Grandes Números do IRPF, bens e direitos por tipo (Tab20)"
AVISO_CUSTO = "O valor é o declarado em 31/12 ao custo de aquisição, não o de mercado."

SEM_INVESTIMENTOS = "Informe seus investimentos para ver isto"
AVISO_MEDIA = (
    "É a média, não a mediana: a média é puxada para cima por poucos saldos muito altos, então a maioria "
    "dos declarantes tem menos que ela."
)
AVISO_RECEITA = (
    "A Receita ordena os declarantes por renda (RB4), não por patrimônio: é a média de quem tem aquela "
    "renda, não a sua posição. A coluna 'Financeiros' não é definida na planilha."
)


# ---------- leitura ----------


def _ler(pasta: Path, arquivo: str) -> list[dict[str, Any]]:
    caminho = pasta / arquivo
    if not caminho.is_file():
        raise ErroAPI("sem_dados", f"este release não tem {arquivo}", 404)
    linhas: list[dict[str, Any]] = pq.read_table(caminho).to_pylist()
    if not linhas:
        raise ErroAPI("sem_dados", f"{arquivo} está vazio neste release", 404)
    return linhas


def tem_tabelas(pasta: Path) -> bool:
    return all((pasta / a).is_file() for a in ARQUIVOS)


def _int(x: Any) -> int | None:
    return None if x is None else int(float(x))


def _bool(x: Any) -> bool:
    return str(x).lower() == "true"


def _fonte(linha: dict[str, Any], titulo: str, periodo: str) -> FonteLiquidez:
    return FonteLiquidez(
        id=linha["dataset_id"],
        titulo=titulo,
        url=linha["url"],
        ano_ref=int(linha["ano_ref"]),
        periodo=periodo,
    )


def _indicador(linhas: list[dict[str, Any]], nome: str, arquivo: str) -> dict[str, Any]:
    achadas = [r for r in linhas if r["indicador"] == nome]
    if len(achadas) != 1:
        raise ErroAPI("sem_dados", f"{arquivo} não tem exatamente uma linha {nome}", 404)
    return achadas[0]


# ---------- formatação em pt-BR ----------


def num(x: float, casas: int = 0) -> str:
    return f"{x:,.{casas}f}".replace(",", "X").replace(".", ",").replace("X", ".")


def brl(x: float) -> str:
    """Reais por inteiro, sem abreviar (os valores aqui são saldos que a pessoa confere)."""
    return f"R$ {num(x)}"


def _vezes(x: float) -> str:
    return num(x, 2) if x < 10 else num(x, 1) if x < 1000 else num(x)


def _pct(x: float) -> str:
    return f"{num(x, 1)}%"


def _rotulo_p(p: float) -> str:
    texto = f"{p:.6f}".rstrip("0").rstrip(".")
    return "P" + texto.replace(".", ",")


# ---------- Brasil ----------


def _marcos(pasta: Path) -> list[Marco]:
    raio = _ler(pasta, ARQ_RAIO_X)
    privado = _ler(pasta, ARQ_PRIVATE)
    pop = _indicador(raio, "populacao_16_mais", ARQ_RAIO_X)
    investe_pct = _indicador(raio, "investe_pct", ARQ_RAIO_X)
    investe_pessoas = _indicador(raio, "investe_pessoas", ARQ_RAIO_X)
    poupanca = _indicador(raio, "so_poupanca_pct", ARQ_RAIO_X)
    diversifica = _indicador(raio, "perfil_diversifica_pct", ARQ_RAIO_X)
    cpfs = _indicador(privado, "cpfs_distintos", ARQ_PRIVATE)
    volume = _indicador(privado, "volume_total", ARQ_PRIVATE)
    contas = _indicador(privado, "contas_total", ARQ_PRIVATE)
    definicao = _indicador(privado, "definicao_do_segmento", ARQ_PRIVATE)

    populacao = float(pop["valor"])
    implicita = float(investe_pessoas["valor"]) / (float(investe_pct["valor"]) / 100)
    f_raio = _fonte(investe_pct, TITULO_RAIO_X, str(investe_pct["ano_ref"]))
    universo_raio = str(investe_pct["universo"])
    achado = re.search(r"(\d+)\s+milh(?:ões|ão)\s+de\s+reais", str(definicao["trecho"]))
    if achado is None:
        raise ErroAPI("sem_dados", "a definição do segmento Private não traz o piso em reais", 404)
    piso = float(achado.group(1)) * 1e6
    soma_perfis = float(poupanca["valor"]) + float(diversifica["valor"])
    pessoas_privado = float(cpfs["valor"])

    investe = Marco(
        codigo="investe",
        rotulo="Pessoas que investem em produtos financeiros (inclui poupança)",
        limiar_brl=None,
        pessoas=float(investe_pessoas["valor"]),
        fracao_da_populacao_adulta=float(investe_pct["valor"]) / 100,
        aproximado=_bool(investe_pessoas["aproximado"]),
        universo=universo_raio,
        fonte=f_raio,
        pagina=_int(investe_pct["pagina"]),
        trecho=investe_pct["trecho"],
        avisos=[
            f"O número de pessoas é aproximado, como a fonte o publica "
            f"(p. {_int(investe_pessoas['pagina'])}).",
            f"Inclui quem só tem poupança: os perfis Caderneta ({num(float(poupanca['valor']))}%) e "
            f"Diversifica ({num(float(diversifica['valor']))}%) somam {num(soma_perfis)}%.",
            "Pesquisa por entrevista (dados de 2024): é o que as pessoas declaram, sem saldo.",
        ],
    )
    so_poupanca = Marco(
        codigo="so_poupanca",
        rotulo="Pessoas com investimentos apenas na poupança (Perfil Caderneta)",
        limiar_brl=None,
        pessoas=None,
        fracao_da_populacao_adulta=float(poupanca["valor"]) / 100,
        aproximado=_bool(poupanca["aproximado"]),
        universo=universo_raio,
        fonte=_fonte(poupanca, TITULO_RAIO_X, str(poupanca["ano_ref"])),
        pagina=_int(poupanca["pagina"]),
        trecho=poupanca["trecho"],
        avisos=["Faz parte dos que investem: o perfil é definido pela pesquisa."],
    )
    fracao_private = pessoas_privado / populacao
    private = Marco(
        codigo="private",
        rotulo=str(definicao["rotulo"]),
        limiar_brl=piso,
        pessoas=pessoas_privado,
        fracao_da_populacao_adulta=fracao_private,
        aproximado=True,
        universo="pessoas físicas (CPFs distintos) do segmento Private das instituições da ANBIMA",
        fonte=_fonte(cpfs, TITULO_PRIVATE, str(cpfs["mes_ref"])),
        pagina=_int(definicao["pagina"]),
        trecho=definicao["trecho"],
        avisos=[
            f"Fração aproximada: {num(pessoas_privado)} CPFs ({privado[0]['mes_ref']}) divididos por "
            f"{num(populacao)} pessoas de 16 anos ou mais (população do Raio X, p. {_int(pop['pagina'])}; "
            f"a conta implícita pessoas ÷ percentual do Raio X dá {num(implicita)}). "
            "Datas diferentes (2026 e 2024) e a população do Raio X é arredondada.",
            "O critério é capacidade financeira (individual ou por grupo econômico) avaliada pela "
            "instituição, não saldo investido nela.",
            f"O volume do segmento ({brl(float(volume['valor']))}) e as {num(float(contas['valor']))} contas "
            "incluem pessoas jurídicas; os CPFs, não. Contas não são pessoas.",
        ],
    )
    return [investe, so_poupanca, private]


def _varejo(pasta: Path) -> SegmentosVarejo:
    linhas = _ler(pasta, ARQ_VAREJO)
    dados = [r for r in linhas if r["nivel"] != "metadado"]
    meta = [r for r in linhas if r["nivel"] == "metadado"]
    saidas = []
    for r in dados:
        contas = _int(r["contas"])
        volume = None if r["volume_brl"] is None else float(r["volume_brl"])
        medio = volume / contas if volume is not None and contas else None
        saidas.append(
            LinhaVarejo(
                segmento=r["segmento"],
                produto=r["produto"],
                nivel=r["nivel"],
                volume_brl=volume,
                contas=contas,
                volume_medio_por_conta_brl=medio,
                contas_sao_cpfs=_bool(r["contas_sao_cpfs"]),
                dupla_contagem=_bool(r["dupla_contagem"]),
            )
        )
    criterio = (
        CriterioAltaRenda(trecho=meta[0]["trecho"], pagina=_int(meta[0]["pagina"]), nota=meta[0]["notas"])
        if meta
        else None
    )
    return SegmentosVarejo(
        fonte=_fonte(linhas[0], TITULO_VAREJO, str(linhas[0]["mes_ref"])),
        linhas=saidas,
        criterio_de_alta_renda=criterio,
        avisos=[
            "Volume médio por conta é volume ÷ contas: por conta, não por pessoa.",
            "Conta não é CPF: a mesma pessoa tem várias contas, e os grupos de produto têm dupla contagem.",
        ],
    )


def _centil(r: dict[str, Any]) -> CentilRenda:
    return CentilRenda(
        codigo_centil=int(r["codigo_centil"]),
        centil_inf=float(r["centil_inf"]),
        centil_sup=float(r["centil_sup"]),
        limite_superior_renda_brl=float(r["limite_sup_rb4_brl"]),
        media_aplicacoes_por_declarante_brl=float(r["media_financeiros_por_contribuinte_brl"]),
        n_declarantes=int(r["n_contribuintes"]),
    )


def _financeiros(pasta: Path) -> FinanceirosPorCentil:
    linhas = _ler(pasta, ARQ_CENTIL)
    cem = sorted(
        (r for r in linhas if _bool(r["soma_nos_100_centis"])), key=lambda r: int(r["codigo_centil"])
    )
    if [int(r["codigo_centil"]) for r in cem] != list(range(1, 101)):
        raise ErroAPI("sem_dados", f"{ARQ_CENTIL} não tem os centis 1 a 100", 404)
    topo = [r for r in linhas if int(r["codigo_centil"]) in CODIGO_CENTIL_TOPO]
    todos = [*cem, *(r for r in linhas if not _bool(r["soma_nos_100_centis"]))]
    return FinanceirosPorCentil(
        fonte=_fonte(linhas[0], TITULO_CENTIL, "31/12/2024"),
        centis=[_centil(r) for r in cem],
        topo=[_centil(r) for r in sorted(topo, key=lambda r: int(r["codigo_centil"]))],
        avisos=[
            "Os centis são de renda (RB4), não de patrimônio; só declarantes de IR.",
            "A média é saldo ÷ declarantes do centil: média, não mediana.",
            *({AVISO_CUSTO} if _custo(todos) else ()),
        ],
    )


def _custo(linhas: list[dict[str, Any]]) -> bool:
    return any("custo de aquisição" in str(r.get("notas")) for r in linhas)


def _bens(pasta: Path) -> BensPorTipo:
    linhas = _ler(pasta, ARQ_BENS)
    return BensPorTipo(
        fonte=_fonte(linhas[0], TITULO_BENS, "31/12/2024"),
        itens=[
            TipoDeAplicacao(
                grupo_codigo=r["grupo_codigo"],
                grupo=r["grupo"],
                tipo_codigo=r["tipo_codigo"],
                tipo=r["tipo"],
                valor_brasil_brl=float(r["valor_brasil_brl"]),
                valor_exterior_brl=float(r["valor_exterior_brl"]),
                valor_total_brl=float(r["valor_total_brl"]),
            )
            for r in linhas
        ],
        avisos=[
            "Soma de todos os declarantes: não diz quantas pessoas têm cada tipo.",
            *([AVISO_CUSTO] if _custo(linhas) else []),
        ],
    )


# ---------- EUA ----------


def _fracao_zero(pasta: Path, dataset_id: str) -> float | None:
    """Fração de famílias com valor zero, citada nas notas das linhas da distribuição (WGT)."""
    achadas = {
        m.group(1)
        for r in pq.read_table(pasta / "distribuicoes.parquet").to_pylist()
        if r["dataset_id"] == dataset_id and r["faixa_idade"] == "total"
        for m in [re.search(r"([\d.]+)% das familias da celula tem valor zero", str(r["notas"]))]
        if m
    }
    if len(achadas) != 1:
        return None
    return float(achadas.pop()) / 100


def _conversoes(dados: Dados, base: int | None) -> dict[str, tuple[int, float, str]]:
    saida = {}
    for modo in MODOS:
        try:
            saida[modo] = fator_de_moeda(base, modo, dados)
        except Indisponivel:
            continue
    return saida


def _eua(pasta: Path, dados: Dados, dataset_id: str, codigo: str, rotulo: str) -> DistribuicaoEUA:
    d = dados.distribuicao(dataset_id, recorte_geo=EUA)
    if d is None:
        raise ErroAPI("sem_dados", f"este release não tem {dataset_id}", 404)
    base = int(re.search(r"\d{4}", d.base_preco).group())  # type: ignore[union-attr]
    taxas = _conversoes(dados, base)
    por_p = dict(d.limiares)
    percentis = []
    for p in PERCENTIS_EUA:
        if float(p) not in por_p:
            raise ErroAPI("sem_dados", f"{dataset_id} não tem o limiar P{p}", 404)
        v = por_p[float(p)]
        percentis.append(
            PercentilEUA(percentil=p, valor_usd=v, valor_brl={m: v * t[1] for m, t in taxas.items()})
        )
    return DistribuicaoEUA(
        codigo=codigo,
        rotulo=rotulo,
        universo=d.universo,
        unidade=d.unidade,
        fonte=FonteLiquidez(
            id=d.fonte.dataset_id,
            titulo="Federal Reserve Board, Survey of Consumer Finances 2025, Summary Extract",
            url=d.fonte.url,
            ano_ref=d.fonte.ano_ref,
            periodo=str(d.fonte.ano_ref),
        ),
        base_preco=d.base_preco,
        fracao_de_familias_com_zero=_fracao_zero(pasta, dataset_id),
        percentis=percentis,
        avisos=[
            "Percentis de famílias americanas, não de pessoas: não há equivalente brasileiro.",
            "Cada valor é o limite superior do percentil (o menor valor com peso acumulado igual ou maior).",
            "Em R$: sem deflação, nos preços de 2025 da fonte; PPC de consumo privado ou câmbio médio anual.",
        ],
    )


def _eua_todos(pasta: Path, dados: Dados) -> EUALiquidez:
    fin = _eua(pasta, dados, DS_FIN, "FIN", "Ativos financeiros por família")
    liq = _eua(pasta, dados, DS_LIQ, "LIQ", "Contas de transação por família")
    fin.avisos.append("FIN inclui contas de aposentadoria (e contas, CDs, fundos, ações, títulos e outros).")
    liq.avisos.append(
        "LIQ são só contas de transação: conta corrente, poupança, money market, call e pré-pagas."
    )
    taxas = _conversoes(dados, 2025)
    return EUALiquidez(
        fin=fin,
        liq=liq,
        conversoes=[
            ConversaoMoeda(modo=m, ano=ano, taxa=taxa, descricao=frase)
            for m, (ano, taxa, frase) in taxas.items()
        ],
    )


# ---------- lacunas ----------


def _lacunas(pasta: Path) -> list[Lacuna]:
    custo = _custo(_ler(pasta, ARQ_CENTIL)) or _custo(_ler(pasta, ARQ_BENS))
    lacunas = [
        Lacuna(
            codigo="sem_distribuicao_publica",
            texto="Não há no Brasil tabela pública de pessoas por faixa de saldo investido: por isso a régua "
            "brasileira é feita de marcos e referências, não de percentil.",
        ),
        Lacuna(
            codigo="contas_nao_sao_pessoas",
            texto="O varejo da ANBIMA conta contas, não pessoas: uma pessoa tem várias contas e os grupos "
            "de produto têm dupla contagem.",
        ),
        Lacuna(
            codigo="alta_renda_sem_piso",
            texto="O critério de alta renda no varejo é definido por cada instituição: não há piso uniforme.",
        ),
        Lacuna(
            codigo="private_inclui_pj_no_volume",
            texto="O volume e as contas do segmento Private incluem pessoas jurídicas; os CPFs distintos "
            "contam só pessoas físicas.",
        ),
        Lacuna(
            codigo="receita_ordena_por_renda",
            texto="A tabela da Receita ordena os declarantes por renda, não por patrimônio: é a média de "
            "quem tem aquela renda, não a posição de quem tem aquele saldo.",
        ),
    ]
    if custo:
        lacunas.append(
            Lacuna(
                codigo="declarado_ao_custo",
                texto="Os valores da Receita são os declarados em 31/12 ao custo de aquisição, "
                "não de mercado.",
            )
        )
    lacunas.append(
        Lacuna(
            codigo="fgc_nao_obtido",
            texto="O censo de depósitos por faixa de valor do FGC existe, mas não pôde ser obtido "
            "automaticamente e não está nesta régua.",
        )
    )
    return lacunas


def liquidez(pasta: Path, dados: Dados) -> Liquidez:
    if not tem_tabelas(pasta):
        raise ErroAPI("sem_dados", "este release não tem as tabelas de liquidez", 404)
    return Liquidez(
        brasil=BrasilLiquidez(
            marcos=_marcos(pasta),
            segmentos_varejo=_varejo(pasta),
            financeiros_por_centil_de_renda=_financeiros(pasta),
            bens_por_tipo=_bens(pasta),
        ),
        eua=_eua_todos(pasta, dados),
        lacunas=_lacunas(pasta),
    )


# ---------- comparação ----------


def _indisponivel(codigo: str, motivo: str) -> ItemComparacaoLiquidez:
    return ItemComparacaoLiquidez(
        codigo=codigo,
        disponivel=False,
        valor=None,
        unidade=None,
        rotulo=None,
        explicacao=None,
        referencia=None,
        motivo=motivo,
        avisos=[],
    )


def _marco(liq: Liquidez, codigo: str) -> Marco:
    return next(m for m in liq.brasil.marcos if m.codigo == codigo)


def _centil_de_renda(
    perfil: Perfil, liq: Liquidez, dados: Dados, filtros: Filtros
) -> tuple[CentilRenda, str]:
    """O centil de renda RB4 do usuário entre declarantes, pela mesma rotina da camada br_irpf; na cauda
    aberta, a subdivisão do topo que começa no último limiar publicado."""
    assert perfil.renda_pessoal_mensal is not None
    d = buscar(dados, DS_RENDA_RB4, filtros, recorte_geo="Brasil")
    r = posicionar(
        "Brasil", perfil.renda_pessoal_mensal * 12, d, filtros, dados, conversoes=("renda mensal x 12",)
    ).resultado
    if not r.disponivel:
        raise Indisponivel(r.motivo or "sem posição de renda")
    fin = liq.brasil.financeiros_por_centil_de_renda
    if r.cauda_aberta and r.faixa is not None:
        topo = [c for c in fin.topo if c.centil_inf == r.faixa[0]]
        if topo:
            c = topo[0]
            return c, f"no topo, entre {_rotulo_p(c.centil_inf)} e P100"
        return fin.centis[-1], "centil 100"
    if r.percentil is None:
        raise Indisponivel("a renda informada não tem posição pontual entre os declarantes")
    k = max(1, math.ceil(r.percentil))
    return fin.centis[k - 1], f"centil {k}"


def comparar(
    perfil: Perfil, liq: Liquidez, pasta: Path, dados: Dados, versao: str
) -> RespostaComparacaoLiquidez:
    codigos = (
        "meses_de_renda",
        "fatia_liquida",
        "vs_media_da_sua_renda",
        "vs_media_top1",
        "limiar_private",
        "eua_ativos_financeiros",
    )
    avisos = ["Valores do perfil tratados como R$ de hoje."]
    inv = perfil.investimentos
    if inv is None:
        return RespostaComparacaoLiquidez(
            release=versao,
            conversao=None,
            itens=[_indisponivel(c, SEM_INVESTIMENTOS) for c in codigos],
            avisos=avisos,
        )
    filtros = Filtros()
    itens = [
        _meses(perfil, inv),
        _fatia(perfil, inv),
        *_vs_receita(perfil, inv, liq, dados, filtros),
        _private(inv, liq),
    ]
    eua_item, conversao = _eua_item(inv, liq, dados, filtros)
    itens.append(eua_item)
    return RespostaComparacaoLiquidez(release=versao, conversao=conversao, itens=itens, avisos=avisos)


def _meses(perfil: Perfil, inv: float) -> ItemComparacaoLiquidez:
    codigo = "meses_de_renda"
    renda = perfil.renda_pessoal_mensal
    if renda is None:
        return _indisponivel(codigo, "Informe sua renda pessoal mensal para ver isto")
    if renda <= 0:
        return _indisponivel(codigo, "a renda pessoal é zero: não há meses de renda a cobrir")
    n = inv / renda
    unidade = "mês" if round(n, 1) == 1.0 else "meses"
    return ItemComparacaoLiquidez(
        codigo=codigo,
        disponivel=True,
        valor=n,
        unidade="meses",
        rotulo=None,
        explicacao=f"Seus investimentos ({brl(inv)}) cobrem {num(n, 1)} {unidade} da sua renda atual "
        f"({brl(renda)} por mês).",
        referencia=None,
        motivo=None,
        avisos=["Divisão simples, sem rendimento nem gastos."],
    )


def _fatia(perfil: Perfil, inv: float) -> ItemComparacaoLiquidez:
    codigo = "fatia_liquida"
    bens = perfil.bens
    if bens is None:
        return _indisponivel(codigo, "Informe seus bens para ver isto")
    if inv > bens:
        return _indisponivel(codigo, "investimentos maiores que os bens informados")
    if bens <= 0:
        return _indisponivel(codigo, "os bens informados são zero")
    pct = inv / bens * 100
    return ItemComparacaoLiquidez(
        codigo=codigo,
        disponivel=True,
        valor=pct,
        unidade="%",
        rotulo=None,
        explicacao=f"Seus investimentos ({brl(inv)}) são {_pct(pct)} dos seus bens ({brl(bens)}).",
        referencia=None,
        motivo=None,
        avisos=["Os bens são brutos (antes das dívidas) e incluem os investimentos."],
    )


def _linha_centil(liq: Liquidez, codigo: int) -> CentilRenda:
    todos = [
        *liq.brasil.financeiros_por_centil_de_renda.centis,
        *liq.brasil.financeiros_por_centil_de_renda.topo,
    ]
    return next(c for c in todos if c.codigo_centil == codigo)


def _vs_receita(
    perfil: Perfil, inv: float, liq: Liquidez, dados: Dados, filtros: Filtros
) -> list[ItemComparacaoLiquidez]:
    fin = liq.brasil.financeiros_por_centil_de_renda
    ano = fin.fonte.ano_ref
    try:
        deflacionado, frase = para_dezembro(inv, ano, filtros, dados)
    except Indisponivel as e:
        return [_indisponivel("vs_media_da_sua_renda", e.motivo), _indisponivel("vs_media_top1", e.motivo)]
    avisos = [
        AVISO_MEDIA,
        AVISO_RECEITA,
        f"Seus investimentos foram levados a preços de {frase} (IPCA) para comparar com o saldo declarado.",
        *([AVISO_CUSTO] if any(AVISO_CUSTO in a for a in fin.avisos) else []),
    ]

    def referencia(c: CentilRenda, desc: str) -> ReferenciaItem:
        return ReferenciaItem(
            descricao=desc,
            valor=c.media_aplicacoes_por_declarante_brl,
            unidade="R$ por declarante",
            fonte=fin.fonte,
        )

    topo = _linha_centil(liq, 100)
    top1 = ItemComparacaoLiquidez(
        codigo="vs_media_top1",
        disponivel=True,
        valor=deflacionado / topo.media_aplicacoes_por_declarante_brl,
        unidade="vezes",
        rotulo=None,
        explicacao=f"Entre os declarantes do 1% de maior renda, a média declarada em aplicações é "
        f"{brl(topo.media_aplicacoes_por_declarante_brl)}; você tem "
        f"{_vezes(deflacionado / topo.media_aplicacoes_por_declarante_brl)} vezes isso.",
        referencia=referencia(topo, "média de aplicações por declarante no centil 100 de renda"),
        motivo=None,
        avisos=avisos,
    )
    codigo = "vs_media_da_sua_renda"
    if perfil.renda_pessoal_mensal is None:
        return [_indisponivel(codigo, "Informe sua renda pessoal mensal para ver isto"), top1]
    try:
        c, onde = _centil_de_renda(perfil, liq, dados, filtros)
    except Indisponivel as e:
        return [_indisponivel(codigo, e.motivo), top1]
    media = c.media_aplicacoes_por_declarante_brl
    razao = deflacionado / media
    proprio = ItemComparacaoLiquidez(
        codigo=codigo,
        disponivel=True,
        valor=razao,
        unidade="vezes",
        rotulo=onde,
        explicacao=f"Entre declarantes com renda parecida com a sua ({onde} de renda), a média declarada em "
        f"aplicações é {brl(media)}; você tem {_vezes(razao)} vezes isso.",
        referencia=referencia(c, f"média de aplicações por declarante, {onde} de renda"),
        motivo=None,
        avisos=avisos,
    )
    return [proprio, top1]


def _private(inv: float, liq: Liquidez) -> ItemComparacaoLiquidez:
    m = _marco(liq, "private")
    assert m.limiar_brl is not None and m.pessoas is not None
    falta = max(0.0, m.limiar_brl - inv)
    if falta > 0:
        texto = (
            f"Faltam {brl(falta)} para o piso de {brl(m.limiar_brl)} usado para o segmento Private, "
            f"que reúne {num(m.pessoas)} CPFs."
        )
    else:
        texto = (
            f"Seus investimentos ({brl(inv)}) atingem o piso de {brl(m.limiar_brl)} usado para o segmento "
            f"Private, que reúne {num(m.pessoas)} CPFs."
        )
    return ItemComparacaoLiquidez(
        codigo="limiar_private",
        disponivel=True,
        valor=falta,
        unidade="R$",
        rotulo=None,
        explicacao=texto,
        referencia=ReferenciaItem(
            descricao="piso de capacidade financeira do segmento Private",
            valor=m.limiar_brl,
            unidade="R$",
            fonte=m.fonte,
        ),
        motivo=None,
        avisos=[
            "O critério é a capacidade financeira avaliada pela instituição (individual ou por grupo "
            "econômico), não só o saldo investido: atingir o valor não coloca ninguém no Private.",
            "Piso em reais de hoje; seus investimentos não foram deflacionados.",
        ],
    )


def _posicao_texto(r: Resultado) -> str:
    if r.cauda_aberta or r.rotulo:
        return str(r.rotulo)
    assert r.percentil is not None
    p = r.percentil
    return f"perto do percentil {num(p, 1) if p >= 99 else num(p)}"


def _eua_item(
    inv: float, liq: Liquidez, dados: Dados, filtros: Filtros
) -> tuple[ItemComparacaoLiquidez, ConversaoLiquidez | None]:
    codigo = "eua_ativos_financeiros"
    try:
        d = buscar(dados, DS_FIN, filtros, recorte_geo=EUA)
        dolares, ano, conv = para_dolar(inv, d, filtros, dados)
        _, taxa, frase = fator_de_moeda(ano, filtros.conversao_eua, dados)
    except Indisponivel as e:
        return _indisponivel(codigo, e.motivo), None
    r = montar("FIN", dolares, d, conv).resultado
    eua = liq.eua.fin
    texto = (
        f"Seus investimentos ({brl(inv)}) equivalem a {usd(dolares)}; entre as famílias americanas, "
        f"isso fica {_posicao_texto(r)} em ativos financeiros (FIN)."
    )
    item = ItemComparacaoLiquidez(
        codigo=codigo,
        disponivel=True,
        valor=r.percentil,
        unidade="percentil",
        rotulo=r.rotulo,
        explicacao=texto,
        referencia=ReferenciaItem(
            descricao="ativos financeiros das famílias americanas (SCF 2025)",
            valor=None,
            unidade=None,
            fonte=eua.fonte,
        ),
        motivo=None,
        avisos=[
            "FIN inclui contas de aposentadoria, que muita gente não conta como investimento.",
            "Universos de famílias americanas, não de pessoas, e de outro país: não existe percentil "
            "brasileiro de investimentos.",
            *conv,
            *r.avisos,
        ],
    )
    modo = filtros.conversao_eua
    return item, ConversaoLiquidez(modo=modo, ano=ano, taxa=taxa, descricao=frase)
