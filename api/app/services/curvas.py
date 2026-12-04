"""Curvas (percentil, valor) de cada camada, para gráficos: funções puras sobre o Release.

O cache usa a versão do release na chave. As linhas-máximo da RFB nunca aparecem: as distribuições do
Release só têm limiares.
"""

from dataclasses import dataclass, replace
from functools import lru_cache

from app.engine.camadas._comum import Indisponivel, ano_base, fator_de_moeda
from app.engine.camadas.mundo_bem_estar import AVISO_RESOLUCAO
from app.engine.conversoes import converter_limiares
from app.engine.tipos import Distribuicao
from app.erros import ErroAPI
from app.schemas.comum import Fonte
from app.schemas.distribuicoes import Distribuicoes, Ponto, Serie, SerieIndisponivel
from app.services.release import Release

# parâmetros de consulta que cada camada aceita (além de ano e pontos, que valem para todas)
PARAMETROS: dict[str, frozenset[str]] = {
    "benchmarks": frozenset(),
    "br_condicional": frozenset({"uf", "sexo", "faixa_etaria"}),
    "br_irpf": frozenset({"uf", "conceito"}),
    "br_patrimonio_fiscal": frozenset(),
    "br_populacao_pc": frozenset({"uf"}),
    "br_populacao_pessoal": frozenset({"uf"}),
    "eua_patrimonio": frozenset({"faixa_etaria"}),
    "eua_renda": frozenset(),
    "mundo_bem_estar": frozenset({"pais"}),
}
OBRIGATORIOS: dict[str, tuple[str, ...]] = {"br_condicional": ("sexo", "faixa_etaria", "uf")}
# camadas cujas séries estão em R$ ou US$ e aceitam moeda (o mundo está em US$ PPC 2021 por dia)
for _c in ("br_condicional", "br_irpf", "br_patrimonio_fiscal", "br_populacao_pc", "br_populacao_pessoal",
           "eua_patrimonio", "eua_renda"):  # fmt: skip
    PARAMETROS[_c] = PARAMETROS[_c] | {"moeda", "conversao"}
_MOEDAS = {"brl": "BRL", "usd": "USD"}
_TABELA_FATOR = {"ppc": "WB_WDI_PA_NUS_PRVT_PP", "cambio": "BCB_SGS_3694"}

_EUA = "Estados Unidos"
_MUNDO = "WB_PIP_1000BIN_2021PPP"
_PIP = "WB_PIP_PERCENTILES_2021PPP"
_PRESERVADOS = (50.0, 90.0, 99.0)


@dataclass(frozen=True)
class Consulta:
    ano: int | None = None
    uf: str | None = None
    sexo: str | None = None
    faixa_etaria: str | None = None
    conceito: str | None = None
    pais: str | None = None
    moeda: str | None = None
    conversao: str | None = None
    pontos: int = 200


@dataclass(frozen=True)
class _Alvo:
    rotulo: str
    dataset_id: str
    recorte_geo: str = "Brasil"
    pais: str | None = None
    faixa_idade: str = "total"
    sexo: str = "total"
    ano: int | None = None
    celula: str | None = None  # tabela de células (pnadc_celulas, scf_celulas) a conferir antes
    de_parametro: bool = False  # recorte pedido em uf, sexo ou faixa_etaria (não a série geral da camada)


def distribuicoes(release: Release, camada: str, consulta: Consulta) -> Distribuicoes:
    return _distribuicoes(release, release.versao, camada, consulta)


@lru_cache(maxsize=512)
def _distribuicoes(release: Release, versao: str, camada: str, consulta: Consulta) -> Distribuicoes:
    series: list[Serie] = []
    indisponiveis: list[SerieIndisponivel] = []
    alvos = _alvos(release, camada, consulta)
    pedidos = [a for a in alvos if isinstance(a, _Alvo) and a.de_parametro]
    if pedidos and not any(_existe(release, a) for a in pedidos):
        # a faixa etária, o sexo ou a UF não existe em nenhuma série da camada (em nenhum ano)
        mensagem = "faixa etária, sexo ou UF sem nenhuma série nesta camada"
        raise ErroAPI("recorte_inexistente", mensagem, 404, camada=camada)
    for alvo in alvos:
        if isinstance(alvo, SerieIndisponivel):
            indisponiveis.append(alvo)
            continue
        serie = _serie(release, alvo, consulta.pontos, consulta.moeda, consulta.conversao or "ppc")
        if isinstance(serie, str):
            indisponiveis.append(SerieIndisponivel(rotulo=alvo.rotulo, motivo=serie))
        else:
            series.append(serie)
    if not series:
        mensagem = (
            "esta camada não tem distribuição, só valores de referência"
            if camada == "benchmarks"
            else "sem dados para esta combinação de parâmetros"
        )
        raise ErroAPI("sem_dados", mensagem, 404, camada=camada)
    return Distribuicoes(camada=camada, series=series, indisponiveis=indisponiveis)


def _existe(release: Release, alvo: _Alvo) -> bool:
    return release.tem_recorte(
        alvo.dataset_id,
        recorte_geo=alvo.recorte_geo,
        pais=alvo.pais,
        faixa_idade=alvo.faixa_idade,
        sexo=alvo.sexo,
    )


def _alvos(release: Release, camada: str, c: Consulta) -> list[_Alvo | SerieIndisponivel]:
    ano = c.ano
    uf = release.uf(c.uf) if c.uf is not None else None
    nome_uf = uf[1] if uf is not None else None  # SIDRA e PNADC usam o nome; a RFB, a sigla
    if camada in ("br_populacao_pc", "br_populacao_pessoal"):
        ds = "IBGE_SIDRA_7438" if camada == "br_populacao_pc" else "IBGE_PNADC_2025_PESSOAL"
        alvos: list[_Alvo | SerieIndisponivel] = [_Alvo("Brasil", ds, ano=ano)]
        if nome_uf is not None:
            alvos.append(_Alvo(nome_uf, ds, recorte_geo=nome_uf, ano=ano, de_parametro=True))
        return alvos
    if camada == "br_condicional":
        assert nome_uf is not None and c.sexo is not None and c.faixa_etaria is not None
        recorte = {"recorte_geo": nome_uf, "faixa_idade": c.faixa_etaria, "sexo": c.sexo}
        sexo = "ambos os sexos" if c.sexo == "total" else c.sexo  # o mesmo rótulo de /posicao
        sufixo = f"{c.faixa_etaria} anos, {sexo}, {nome_uf}"
        return [
            _Alvo(f"renda domiciliar per capita — {sufixo}", "IBGE_PNADC_2025_RDPC", ano=ano,
                  celula="pnadc_celulas", de_parametro=True, **recorte),
            _Alvo(f"renda pessoal — {sufixo}", "IBGE_PNADC_2025_PESSOAL", ano=ano, celula="pnadc_celulas",
                  de_parametro=True, **recorte),
        ]  # fmt: skip
    if camada == "br_irpf":
        conceito = c.conceito or "RB4"
        alvos = [_Alvo("Brasil", f"RFB_CENTIS_AC2024_{conceito}", ano=ano)]
        if nome_uf is not None and c.uf is not None:
            if conceito == "RB4":
                alvos.append(
                    _Alvo(nome_uf, "RFB_CENTIS_AC2024_RB4_UF", recorte_geo=c.uf, ano=ano, de_parametro=True)
                )
            else:
                alvos.append(SerieIndisponivel(rotulo=nome_uf, motivo="a RFB só publica UFs no conceito RB4"))
        return alvos
    if camada == "br_patrimonio_fiscal":
        return [_Alvo("Brasil", "RFB_BENS_CENTIS_T3", ano=ano)]
    if camada == "eua_renda":
        return [_Alvo(_EUA, "CENSUS_P60_289_T6", recorte_geo=_EUA, ano=ano)]
    if camada == "eua_patrimonio":
        ds = "FED_SCF_2025_MICRO_NW"
        alvos = [_Alvo(_EUA, ds, recorte_geo=_EUA, ano=ano)]
        if c.faixa_etaria is not None:
            rotulo = f"{_EUA}, faixa etária {c.faixa_etaria}"
            alvos.append(
                _Alvo(
                    rotulo,
                    ds,
                    recorte_geo=_EUA,
                    faixa_idade=c.faixa_etaria,
                    ano=ano,
                    celula="scf_celulas",
                    de_parametro=True,
                )
            )
        return alvos
    if camada == "mundo_bem_estar":
        if ano is None:  # como na camada: o ano observado mais recente, não a projeção
            observados = [
                a for a in release.anos(_MUNDO, recorte_geo="Mundo") if not release.projecao(_MUNDO, a)
            ]
            ano_mundo = max(observados, default=None)
        else:
            ano_mundo = ano
        alvos = [_Alvo("mundo", _MUNDO, recorte_geo="Mundo", ano=ano_mundo)]
        for pais, rotulo in (("BRA", "Brasil"), ("USA", _EUA)):
            if c.pais in (None, pais):
                alvos.append(_Alvo(rotulo, _PIP, recorte_geo="national", pais=pais, ano=ano))
        return alvos
    return []  # benchmarks: só valores de referência


def _serie(release: Release, alvo: _Alvo, pontos: int, moeda: str | None, modo: str) -> Serie | str:
    avisos = []
    if alvo.celula is not None:
        chave = {"dataset_id": alvo.dataset_id, "faixa_idade": alvo.faixa_idade}
        if alvo.celula == "pnadc_celulas":
            chave |= {"recorte_geo": alvo.recorte_geo, "sexo": alvo.sexo}
        ok, motivo = release.celula_disponivel(alvo.celula, **chave)
        if not ok:
            return motivo or "combinação sem dados na fonte"
        if motivo:
            avisos.append(motivo)
    d = release.distribuicao(
        alvo.dataset_id,
        ano=alvo.ano,
        recorte_geo=alvo.recorte_geo,
        pais=alvo.pais,
        faixa_idade=alvo.faixa_idade,
        sexo=alvo.sexo,
    )
    if d is None:
        return "sem dados para este recorte" + (f" em {alvo.ano}" if alvo.ano is not None else "")
    conversao, fonte_conversao = None, None
    if moeda is not None and _MOEDAS[moeda] != d.moeda:
        try:
            ano_fator, taxa, frase = fator_de_moeda(ano_base(d), modo, release)
        except Indisponivel as e:
            return e.motivo
        para_dolar = d.moeda == "BRL"
        destino = "US$" if para_dolar else "R$"
        conversao = f"convertido em {destino} {frase}, sem deflação"
        if ano_fator != ano_base(d):
            avisos.append(
                f"fator de conversão de {ano_fator}, não do ano dos preços da série ({d.base_preco})"
            )
        tabela = release.fonte_auxiliar(_TABELA_FATOR[modo])
        fonte_conversao = None if tabela is None else Fonte.model_validate(tabela)
        d = replace(
            d, limiares=converter_limiares(d.limiares, taxa, para_dolar=para_dolar), moeda=_MOEDAS[moeda]
        )
    if alvo.dataset_id == _MUNDO:
        avisos.append(AVISO_RESOLUCAO)
        if release.projecao(_MUNDO, d.fonte.ano_ref):
            avisos.append(f"o mundo em {d.fonte.ano_ref} é projeção do Banco Mundial, não observação")
    return Serie(
        rotulo=alvo.rotulo,
        universo=d.universo,
        unidade=d.unidade,
        moeda=d.moeda,
        base_preco=d.base_preco,
        ano=d.fonte.ano_ref,
        fonte=Fonte.model_validate(d.fonte),
        pontos=[Ponto(percentil=p, valor=v) for p, v in subamostrar(d, pontos)],
        ultimo_percentil=d.limiares[-1][0],
        anos_disponiveis=list(release.anos(alvo.dataset_id, recorte_geo=alvo.recorte_geo, pais=alvo.pais)),
        avisos=avisos,
        conversao=conversao,
        fonte_conversao=fonte_conversao,
    )


def subamostrar(d: Distribuicao, pontos: int) -> tuple[tuple[float, float], ...]:
    """No máximo `pontos` limiares: o primeiro, o último, os mais próximos de P50, P90 e P99 e, entre os
    demais, pontos igualmente espaçados pela ordem (o que mantém o detalhe da cauda onde a fonte o tem)."""
    limiares = d.limiares
    n = len(limiares)
    if n <= pontos:
        return limiares
    fixos = {0, n - 1}
    for alvo in _PRESERVADOS:
        fixos.add(min(range(n), key=lambda i: abs(limiares[i][0] - alvo)))
    resto = [i for i in range(n) if i not in fixos]
    vagas = pontos - len(fixos)
    if vagas == 1:
        escolhidos = {resto[len(resto) // 2]}
    else:
        escolhidos = {resto[round(j * (len(resto) - 1) / (vagas - 1))] for j in range(vagas)}
    return tuple(limiares[i] for i in sorted(fixos | escolhidos))
