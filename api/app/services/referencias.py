"""Valores de referência (médias e medianas publicadas) de todas as faixas etárias, por série.

Nunca são percentis: cada série é a média ou a mediana que a fonte publica em cada faixa etária.
"""

from collections import defaultdict
from functools import lru_cache

from app.engine.camadas.benchmarks import GN
from app.engine.tipos import Referencia
from app.erros import ErroAPI
from app.schemas.comum import Fonte
from app.schemas.referencias import PontoReferencia, Referencias, SerieReferencia
from app.services.release import SCF_IDADE, Release

# parâmetros de consulta que cada camada aceita (além de ano)
PARAMETROS: dict[str, frozenset[str]] = {
    "benchmarks": frozenset({"uf", "sexo"}),
    "eua_patrimonio": frozenset(),
}
_FAIXAS = {
    GN: ("0-18", "19-30", "31-40", "41-50", "51-60", "61-70", "71-80", "81+"),
    SCF_IDADE: ("<35", "35-44", "45-54", "55-64", "65-74", "75+"),
}
_VARIAVEIS = {
    "rendimento_total": "rendimento total",
    "rendimento_tributavel": "rendimento tributável",
    "rendimento_tributacao_exclusiva": "rendimento de tributação exclusiva",
    "rendimento_isento": "rendimento isento",
    "bens_e_direitos": "bens e direitos",
    "dividas_e_onus": "dívidas e ônus",
    "net_worth": "patrimônio líquido",
}
_ESTATISTICAS = {"media": "média", "mediana": "mediana"}
_EUA = "Estados Unidos"
AVISO_REFERENCIA = "valor de referência (média ou mediana publicada pela fonte), não é percentil"
SEM_REFERENCIAS = (
    "esta camada não publica valores de referência por faixa etária; há referência por idade só em "
    "benchmarks (Grandes Números do IRPF) e em eua_patrimonio (SCF)"
)


def referencias(
    release: Release, camada: str, ano: int | None, uf: str | None, sexo: str | None
) -> Referencias:
    return _referencias(release, release.versao, camada, ano, uf, sexo)


@lru_cache(maxsize=256)
def _referencias(
    release: Release, versao: str, camada: str, ano: int | None, uf: str | None, sexo: str | None
) -> Referencias:
    if camada not in PARAMETROS:
        return Referencias(camada=camada, disponivel=False, motivo=SEM_REFERENCIAS, series=[], avisos=[])
    if camada == "benchmarks":
        dataset, sexos = GN, (sexo,) if sexo is not None else ("masculino", "feminino")
        geos = ["Brasil"]
        if uf is not None:
            nome = release.uf(uf)
            assert nome is not None  # a rota já validou a UF
            geos.append(nome[1])
    else:
        dataset, sexos, geos = SCF_IDADE, ("total",), [_EUA]
    faixas = _FAIXAS[dataset]
    grupos: dict[tuple[int, str, str, str, str], dict[str, Referencia]] = defaultdict(dict)
    for campos, ref in release.referencias(dataset):
        geo, faixa = campos.get("recorte_geo", ""), campos.get("faixa_idade", "")
        if geo not in geos or faixa not in faixas or campos.get("sexo") not in sexos:
            continue
        chave = (int(campos["ano_ref"]), geo, campos["variavel"], campos["estatistica"], campos["sexo"])
        grupos[chave][faixa] = ref
    anos = {a for a, *_ in grupos}
    ano_usado = ano if ano is not None else max(anos, default=None)
    if ano_usado not in anos:
        quando = f" em {ano}" if ano is not None else ""
        raise ErroAPI("sem_dados", f"sem valores de referência{quando} nesta camada", 404, camada=camada)
    assert ano_usado is not None
    ordem_variavel = list(_VARIAVEIS)
    chaves = sorted(
        (c for c in grupos if c[0] == ano_usado),
        key=lambda c: (geos.index(c[1]), ordem_variavel.index(c[2]), c[3] != "media", sexos.index(c[4])),
    )
    series = [_serie(dataset, chave, grupos[chave], faixas) for chave in chaves]
    avisos = [AVISO_REFERENCIA]
    if dataset == GN:
        avisos.append(
            f"médias por declarante em R$ de {ano_usado}, sem deflação "
            "(rendimentos no ano; bens e dívidas em 31/12)"
        )
    else:
        avisos.append(f"US$ de {ano_usado}; faixa etária da pessoa de referência da família")
    return Referencias(camada=camada, disponivel=True, motivo=None, series=series, avisos=avisos)


def _serie(
    dataset: str,
    chave: tuple[int, str, str, str, str],
    por_faixa: dict[str, Referencia],
    faixas: tuple[str, ...],
) -> SerieReferencia:
    ano, geo, variavel, estatistica, sexo = chave
    primeira = next(iter(por_faixa.values()))
    nome = f"{_ESTATISTICAS[estatistica]} de {_VARIAVEIS[variavel]}, {geo}"
    if dataset == GN:
        rotulo = f"{nome}, {sexo}"
        universo = f"declarantes de IRPF ({geo}, ano-calendário {ano}), por faixa etária"
    else:
        rotulo = f"{nome}, por idade da pessoa de referência"
        universo = f"famílias dos Estados Unidos ({ano}), pela idade da pessoa de referência"
    pontos = [
        PontoReferencia(
            faixa_idade=faixa,
            valor=ref.valor,
            notas=ref.notas,
            fonte=Fonte.model_validate(ref.fonte),
        )
        for faixa in faixas
        if (ref := por_faixa.get(faixa)) is not None
    ]
    return SerieReferencia(
        rotulo=rotulo,
        universo=universo,
        recorte_geo=geo,
        variavel=variavel,
        estatistica=estatistica,  # type: ignore[arg-type]
        sexo=sexo,
        unidade=primeira.unidade,
        moeda=primeira.moeda or "",
        base_preco=primeira.base_preco or "",
        ano=ano,
        pontos=pontos,
    )
