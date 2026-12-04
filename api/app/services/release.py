"""Carrega em memória o release apontado por <dir>/ACTIVE e implementa o protocolo Dados.

Tudo é lido e validado no construtor: uma distribuição que não possa ser construída derruba a carga,
para que dados inválidos nunca sejam servidos. As consultas são buscas em dicionários.
"""

import json
import math
import os
import re
from collections import Counter, defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal

import pyarrow.compute as pc
import pyarrow.parquet as pq

from app.engine.dados import Dados
from app.engine.tipos import Distribuicao, Fonte, Populacao, Referencia
from app.schemas.faixas_irpf import FaixasTopo
from app.schemas.grandes_fortunas import GrandesFortunas
from app.schemas.liquidez import Liquidez
from app.services.faixas_irpf import faixas_topo
from app.services.grandes_fortunas import ARQUIVO as ARQUIVO_FORTUNAS
from app.services.grandes_fortunas import grandes_fortunas
from app.services.liquidez import liquidez, tem_tabelas


class ErroRelease(RuntimeError):
    """O release não pôde ser localizado ou carregado."""


@dataclass(frozen=True)
class Manifesto:
    versao: str
    gerado_em: str
    tabelas: dict[str, tuple[int, str]]  # arquivo -> (linhas, sha256)
    linhas_por_dataset_id: dict[str, int]


@dataclass(frozen=True)
class Documento:
    orgao: str
    documento: str | None
    url: str
    baixado_em: str | None  # None quando a url não é um download do manifest (ex. transcrição de PDF)
    sha256: str | None


@dataclass(frozen=True)
class FonteCatalogo:
    dataset_id: str
    anos: tuple[int, ...]
    universo: str | None
    unidade: str | None
    documentos: tuple[Documento, ...]


@dataclass(frozen=True)
class FaixaSomada:
    percentil_sup: float
    soma: float  # soma da variável dos limiares na faixa
    contagem: float  # pessoas (declarantes) na faixa


@dataclass(frozen=True)
class Somas:
    """Somas por faixa da partição mais fina publicada, em ordem de percentil (concentração, Lorenz)."""

    fonte: Fonte
    universo: str
    unidade: str
    moeda: str
    base_preco: str
    faixas: tuple[FaixaSomada, ...]


@dataclass(frozen=True)
class Pais:
    """Um país num ano de mundo_paises: médias do bin nacional de 0,1% que cruza cada percentil."""

    codigo: str  # código do PIP, o mesmo ISO_A3 de malhas/mundo.geojson
    nome: str | None  # NAME da malha; None quando o país não está na malha de 110 m
    tem_geometria: bool  # o país está em malhas/mundo.geojson (dá para desenhá-lo no mapa)
    metricas: dict[str, float]  # METRICAS_PAIS -> US$ PPC 2021 por pessoa por dia
    moeda: str
    base_preco: str
    fonte: Fonte


@dataclass(frozen=True)
class _Descricao:
    universo: str  # sem recorte de sexo e faixa etária; pode usar {ano} e {onde}
    unidade: str
    # como citar o recorte de sexo e faixa etária: pessoas ("entre homens de 35 a 44 anos residentes …") ou
    # famílias pela idade do chefe; None = a fonte não tem esse recorte
    recorte: Literal["pessoas", "familias"] | None = None
    idades: str = ""  # faixa etária do universo sem recorte de idade (ex. "de 14 anos ou mais")


_RFB_RENDA = _Descricao("entre declarantes de IRPF {onde} (ano-calendário {ano})", "R$/ano por declarante")
_RDPC = _Descricao(
    "entre residentes {onde}", "R$/mês por pessoa (rendimento domiciliar per capita)", recorte="pessoas"
)
_SCF_RENDA = _Descricao(
    "entre famílias americanas", "US$/ano por família (renda usual antes de impostos)", recorte="familias"
)
_SCF_PATRIMONIO = _Descricao(
    "entre famílias americanas", "US$ de patrimônio líquido por família", recorte="familias"
)

# universo e unidade de cada dataset com limiares; dataset fora desta tabela falha na carga
_DESCRICOES: dict[str, _Descricao] = {
    "FED_SCF_2025_MICRO_FIN": _Descricao(
        "entre famílias americanas",
        "US$ de 2025 em ativos financeiros por família (contas, CDs, fundos, ações, títulos, contas de "
        "aposentadoria e outros)",
        recorte="familias",
    ),
    "FED_SCF_2025_MICRO_LIQ": _Descricao(
        "entre famílias americanas",
        "US$ de 2025 em contas de transação por família (conta corrente, poupança, money market, "
        "call e pré-pagas)",
        recorte="familias",
    ),
    "IBGE_SIDRA_7438": _RDPC,
    "IBGE_PNADC_2025_RDPC": _RDPC,
    "IBGE_PNADC_2025_PESSOAL": _Descricao(
        "entre pessoas de 14 anos ou mais residentes {onde}",
        "R$/mês por pessoa (rendimento pessoal de todas as fontes)",
        recorte="pessoas",
        idades="de 14 anos ou mais",
    ),
    **{
        f"RFB_CENTIS_AC2024_{c}": _RFB_RENDA
        for c in ("RTB", "RB1", "RB2", "RB3", "RB4", "RB5", "RB6", "RB7", "RB8", "RB9", "RB10", "RB4_UF")
    },
    "RFB_BENS_CENTIS_T3": _Descricao(
        "entre declarantes de IRPF com bens > 0 (ano-calendário {ano})",
        "R$ de bens e direitos brutos por declarante (estoque em 31/12, valor declarado)",
    ),
    "CENSUS_P60_289_T6": _Descricao("entre domicílios americanos", "US$/ano por domicílio (renda monetária)"),
    "FED_SCF_2025_MICRO_INC": _SCF_RENDA,
    "FED_SCF_2025_INC_CUT": _SCF_RENDA,
    "FED_SCF_2025_MICRO_NW": _SCF_PATRIMONIO,
    "FED_SCF_2025_NW_CUT": _SCF_PATRIMONIO,
    "WB_PIP_PERCENTILES_2021PPP": _Descricao("entre residentes {onde}", "US$ PPC 2021/dia por pessoa"),
    "WB_PIP_1000BIN_2021PPP": _Descricao("entre a população mundial", "US$ PPC 2021/dia por pessoa"),
}

_ONDE = {
    "Brasil": "no Brasil",
    "Estados Unidos": "nos Estados Unidos",
    "Exterior (residentes no exterior)": "residentes no exterior",
}
_ONDE_PAIS = {"BRA": "no Brasil", "USA": "nos Estados Unidos"}  # recorte "national" do PIP

_SEM_ANCORA = frozenset({"FED_SCF_2025_MICRO_NW", "FED_SCF_2025_NW_CUT"})  # patrimônio líquido
_LINHAS_MAXIMO = frozenset({"centil_rfb_100", "centil_rfb_110", "centil_rfb_120"})  # nunca são limiares
# nas somas, estas linhas agregam as faixas acima do percentil indicado (1% e 0,1% do topo)
_AGREGADOS = {"centil_rfb_100": 99.0, "centil_rfb_110": 99.9}

MUNDO = "WB_PIP_1000BIN_2021PPP"
RECORTE_MUNDO = "Mundo"
_VARIAVEL_MUNDO = "welfare_per_capita_dia"
# mundo_cdf traz, em p = 0,1 … 99,9, o limiar (quantil) em p: o menor welf de bin nacional cuja população
# acumulada atinge p% da mundial; o percentil entra como está. O rótulo `estatistica` da tabela não é lido.
# média do país e média do bin nacional que cruza P10 … P99, em ordem
METRICAS_PAIS = ("media", *(f"media_bin_p{p}" for p in (10, 25, 50, 75, 90, 99)))
SIDRA_7526 = "IBGE_SIDRA_7526"
_SIDRA_7438 = "IBGE_SIDRA_7438"
_PNADC_RDPC = "IBGE_PNADC_2025_RDPC"
# tabelas auxiliares das conversões: dataset_id e unidade no catálogo de fontes
IPCA = "BCB_SGS_433"
PTAX = "BCB_SGS_3694"
PPC = "WB_WDI_PA_NUS_PRVT_PP"
_UNIDADES_AUXILIARES = {
    IPCA: "número-índice do IPCA (dez/1993=100), mensal",
    PTAX: "R$ por US$ (média anual)",
    PPC: "moeda local por US$ internacional (consumo privado)",
    SIDRA_7526: "R$/mês por pessoa (rendimento domiciliar per capita), a preços médios de 2025",
}
_RASTREIO = ["dataset_id", "ano_ref", "fonte", "url", "localizacao"]
ANO_BASE_7526 = 2025  # a 7526 vem deflacionada pelo IBGE para preços médios de 2025
_BASE_7526 = f"precos_medios_{ANO_BASE_7526}"

# unidade dos valores de referência, por (dataset_id, periodicidade)
_UNIDADES_REFERENCIA = {
    ("RFB_GN_AC2024_TAB3", "fluxo_anual"): "R$/ano por declarante",
    ("RFB_GN_AC2024_TAB3", "estoque_31dez"): "R$ por declarante (estoque em 31/12)",
    ("RFB_GN_AC2024_TAB11", "fluxo_anual"): "R$/ano por declarante",
    ("RFB_GN_AC2024_TAB11", "estoque_31dez"): "R$ por declarante (estoque em 31/12)",
    ("SPE_2025_COMB_2023", "anual"): "R$/ano por adulto",
    ("SPE_2025_IRPF2023", "anual"): "R$/ano por declarante",
    ("FED_SCF_2025_NW_AGE", "estoque"): "US$ por família",
}
# referências publicadas por faixa etária na tabela distribuicoes (além das SPE), servidas em /referencias
SCF_IDADE = "FED_SCF_2025_NW_AGE"
_CHAVES_REFERENCIA = frozenset(
    {
        "dataset_id",
        "ano_ref",
        "recorte_geo",
        "faixa_idade",
        "sexo",
        "variavel",
        "estatistica",
        "outro_recorte",
    }
)
_CHAVES_CELULA = {
    "pnadc_celulas": ("dataset_id", "recorte_geo", "faixa_idade", "sexo"),
    "scf_celulas": ("dataset_id", "faixa_idade"),
}

_COLUNAS: dict[str, list[str]] = {
    "distribuicoes": [
        "dataset_id", "orgao", "documento", "url", "localizacao", "ano_ref", "pais", "recorte_geo",
        "variavel", "estatistica", "percentil_sup", "faixa_idade", "sexo", "outro_recorte", "valor", "moeda",
        "base_preco", "periodicidade", "notas", "populacao_coberta",
    ],
    "mundo_cdf": [
        "ano", "percentil", "valor", "moeda", "base_preco", "dataset_id", "ano_ref", "fonte", "url",
        "localizacao", "projecao", "pop_total", "unidade_pop",
    ],
    "mundo_paises": [
        "ano", "code", *METRICAS_PAIS, "moeda", "base_preco", "dataset_id", "ano_ref", "fonte", "url",
        "localizacao",
    ],
    "sidra_7526": [
        "dataset_id", "ano_ref", "fonte", "url", "localizacao", "recorte_geo", "ano", "percentil", "valor",
        "base_preco",
    ],
    "ipca_anual": ["ano", "indice_medio", "completo"],
    "ipca_indice": ["ano", "mes", "numero_indice", *_RASTREIO],
    "ppc": ["pais", "ano", "fator_ppc", *_RASTREIO],
    "cambio": ["ano", "brl_por_usd", *_RASTREIO],
    "ufs": ["codigo", "sigla", "nome"],
    "pnadc_celulas": [
        "dataset_id", "recorte_geo", "faixa_idade", "sexo", "disponivel", "motivo", "n_amostra",
        "populacao_estimada", *_RASTREIO,
    ],
    "scf_celulas": [
        "dataset_id", "faixa_idade", "implicate", "n_percentis_disponiveis", "motivo", "n_familias", "peso",
        *_RASTREIO,
    ],
    "benchmarks_irpf": [
        "dataset_id", "ano_ref", "fonte", "url", "localizacao", "recorte_geo", "faixa_idade", "sexo",
        "variavel", "estatistica", "valor", "moeda", "base_preco", "periodicidade", "rotulo", "notas",
    ],
}  # fmt: skip

# (dataset_id, ano, recorte_geo, pais, variavel, faixa_idade, sexo)
_Chave = tuple[str, int, str, str | None, str, str, str]


def _linhas(dados: dict[str, list[Any]]) -> list[dict[str, Any]]:
    nomes = list(dados)
    return [dict(zip(nomes, valores, strict=True)) for valores in zip(*dados.values(), strict=True)]


def _unico(linhas: list[dict[str, Any]], coluna: str, contexto: str) -> Any:
    valores = {linha[coluna] for linha in linhas}
    if len(valores) != 1 or None in valores:
        raise ErroRelease(
            f"{contexto}: a coluna {coluna} deveria ter um único valor, tem {sorted(map(str, valores))}"
        )
    return valores.pop()


def _intervalo(locais: list[str]) -> str:
    """'A1 … A9' do primeiro ao último local; um só local quando todos coincidem."""
    return locais[0] if len(set(locais)) == 1 else f"{locais[0]} … {locais[-1]}"


def _so_um(valores: set[str | None]) -> str | None:
    """O valor quando todas as linhas concordam; None quando divergem ou faltam."""
    return next(iter(valores)) if len(valores) == 1 else None


def _onde(recorte_geo: str, pais: str | None) -> str:
    if recorte_geo == "national":
        if pais not in _ONDE_PAIS:
            raise ErroRelease(f"país sem descrição para o recorte national: {pais}")
        return _ONDE_PAIS[pais]
    return _ONDE.get(recorte_geo, f"da UF {recorte_geo}")


_SEXOS = {"masculino": "homens", "feminino": "mulheres", "total": "pessoas"}


def _idades(faixa: str, contexto: str) -> str:
    """'35-44' → 'de 35 a 44 anos', '<35' → 'com menos de 35 anos', '65+' → 'de 65 anos ou mais'."""
    if m := re.fullmatch(r"(\d+)-(\d+)", faixa):
        return f"de {m[1]} a {m[2]} anos"
    if m := re.fullmatch(r"<(\d+)", faixa):
        return f"com menos de {m[1]} anos"
    if m := re.fullmatch(r"(\d+)\+", faixa):
        return f"de {m[1]} anos ou mais"
    raise ErroRelease(f"{contexto}: faixa etária sem descrição em release.py: {faixa}")


def _universo(descricao: _Descricao, contexto: str, ano: int, onde: str, faixa_idade: str, sexo: str) -> str:
    """Universo da distribuição, citando o recorte de sexo e faixa etária quando houver."""
    if faixa_idade == "total" and sexo == "total":
        return descricao.universo.format(ano=ano, onde=onde)
    if descricao.recorte == "pessoas" and sexo in _SEXOS:
        idades = descricao.idades if faixa_idade == "total" else _idades(faixa_idade, contexto)
        return " ".join(p for p in ("entre", _SEXOS[sexo], idades, "residentes", onde) if p)
    if descricao.recorte == "familias" and sexo == "total":
        base = descricao.universo.format(ano=ano, onde=onde)
        return f"{base} chefiadas por pessoa {_idades(faixa_idade, contexto)}"
    raise ErroRelease(f"{contexto}: recorte de sexo/faixa etária sem descrição em release.py")


class Release(Dados):
    DIRETORIO_PADRAO = Path(__file__).resolve().parents[3] / "data" / "release"

    def __init__(self, diretorio: str | Path | None = None) -> None:
        if diretorio is None:
            diretorio = os.environ.get("CALC_RELEASE_DIR") or self.DIRETORIO_PADRAO
        raiz = Path(diretorio)
        if not raiz.is_dir():
            raise ErroRelease(f"diretório de releases não existe: {raiz}")
        ativo = raiz / "ACTIVE"
        if not ativo.is_file():
            raise ErroRelease(f"arquivo ACTIVE não encontrado em {raiz}")
        self.versao = ativo.read_text(encoding="utf-8").strip()
        if not self.versao:
            raise ErroRelease(f"o arquivo ACTIVE está vazio: {ativo}")
        self.pasta = raiz / self.versao
        if not self.pasta.is_dir():
            raise ErroRelease(f"o release '{self.versao}' apontado por ACTIVE não existe em {raiz}")

        self._faixas_irpf: FaixasTopo | None = None
        self._grandes_fortunas: GrandesFortunas | None = None
        self._liquidez: Liquidez | None = None
        self._dist: dict[_Chave, Distribuicao] = {}
        self._variaveis: dict[str, set[str]] = defaultdict(set)
        self._paises: dict[tuple[str, str], set[str | None]] = defaultdict(set)
        self._anos: dict[tuple[str, str, str | None], tuple[int, ...]] = {}
        self._ano_recente: dict[tuple[str, str, str | None, str, str, str], int] = {}

        self.manifesto, downloads = self._ler_manifesto()
        distribuicoes = self._ler("distribuicoes")
        mundo = self._ler("mundo_cdf")
        benchmarks = self._ler("benchmarks_irpf")
        self._carregar_limiares(distribuicoes)
        self._carregar_mundo(mundo)
        self._indexar_anos()
        self._carregar_contagens(distribuicoes)
        self._carregar_somas(distribuicoes)
        self._carregar_referencias(distribuicoes, benchmarks)
        self._carregar_auxiliares()
        self._carregar_paises()
        self._carregar_7526()
        self._carregar_populacoes(distribuicoes, mundo)
        self._catalogo = self._montar_catalogo(downloads, distribuicoes, mundo, benchmarks)
        self._fontes_auxiliares = self._montar_fontes_auxiliares()

    # --- carga ---------------------------------------------------------------------------

    def _ler_manifesto(self) -> tuple[Manifesto, dict[str, tuple[str, str]]]:
        """Manifesto do release e, por url baixada, (baixado_em, sha256) do arquivo original."""
        caminho = self.pasta / "manifest.json"
        if not caminho.is_file():
            raise ErroRelease(f"manifest.json ausente no release '{self.versao}'")
        try:
            m = json.loads(caminho.read_text(encoding="utf-8"))
            manifesto = Manifesto(
                versao=m["versao"],
                gerado_em=m["gerado_em"],
                tabelas={k: (v["linhas"], v["sha256"]) for k, v in m["tabelas"].items()},
                linhas_por_dataset_id=dict(m["linhas_por_dataset_id"]),
            )
            downloads = {f["url"]: (f["baixado_em"], f["sha256"]) for f in m["fontes"].values() if "url" in f}
        except (ValueError, KeyError, TypeError, AttributeError) as e:
            raise ErroRelease(f"manifest.json inválido no release '{self.versao}': {e!r}") from e
        if manifesto.versao != self.versao:
            raise ErroRelease(
                f"manifest.json é da versão '{manifesto.versao}', mas ACTIVE aponta '{self.versao}'"
            )
        return manifesto, downloads

    def _ler(self, tabela: str, filtro: Any = None) -> list[dict[str, Any]]:
        caminho = self.pasta / f"{tabela}.parquet"
        if not caminho.is_file():
            raise ErroRelease(f"tabela ausente no release '{self.versao}': {caminho.name}")
        try:
            t = pq.read_table(caminho, columns=_COLUNAS[tabela])
        except Exception as e:  # coluna ausente, arquivo corrompido
            raise ErroRelease(f"não foi possível ler {caminho.name}: {e}") from e
        if filtro is not None:
            t = t.filter(filtro(t))
        return _linhas(t.to_pydict())

    def _registrar(self, chave: _Chave, linhas: list[dict[str, Any]], percentil: str, fonte_col: str) -> None:
        dataset_id, ano, recorte_geo, pais, variavel, faixa_idade, sexo = chave
        contexto = f"{dataset_id} {ano} {recorte_geo}/{pais}/{variavel}/{faixa_idade}/{sexo}"
        descricao = _DESCRICOES.get(dataset_id)
        if descricao is None:
            raise ErroRelease(f"{dataset_id} tem limiares mas não tem universo/unidade em release.py")
        linhas.sort(key=lambda linha: linha[percentil])
        repetidos = sorted(p for p, n in Counter(linha[percentil] for linha in linhas).items() if n > 1)
        if repetidos:
            raise ErroRelease(
                f"{contexto}: percentis repetidos ({', '.join(map(str, repetidos))}); o grupo mistura mais "
                "de uma série, e falta uma coluna na chave de agrupamento do carregador"
            )
        localizacao = _intervalo([linha["localizacao"] for linha in linhas])
        fonte = Fonte(
            dataset_id=dataset_id,
            ano_ref=ano,
            fonte=_unico(linhas, fonte_col, contexto),
            url=_unico(linhas, "url", contexto),
            localizacao=localizacao,
        )
        try:
            self._dist[chave] = Distribuicao(
                fonte=fonte,
                universo=_universo(descricao, contexto, ano, _onde(recorte_geo, pais), faixa_idade, sexo),
                unidade=descricao.unidade,
                moeda=_unico(linhas, "moeda", contexto),
                base_preco=_unico(linhas, "base_preco", contexto),
                limiares=tuple((linha[percentil], linha["valor"]) for linha in linhas),
                ancora_zero=None if dataset_id in _SEM_ANCORA else 0.0,
                recorte_geo=recorte_geo,
                faixa_idade=faixa_idade,
                sexo=sexo,
            )
        except ValueError as e:
            raise ErroRelease(f"distribuição inválida em {contexto}: {e}") from e
        self._variaveis[dataset_id].add(variavel)
        self._paises[(dataset_id, recorte_geo)].add(pais)

    def _carregar_limiares(self, distribuicoes: list[dict[str, Any]]) -> None:
        grupos: dict[_Chave, list[dict[str, Any]]] = defaultdict(list)
        for linha in distribuicoes:
            if linha["estatistica"] != "limite_superior" or linha["outro_recorte"] in _LINHAS_MAXIMO:
                continue
            chave = (
                linha["dataset_id"],
                linha["ano_ref"],
                linha["recorte_geo"],
                linha["pais"],
                linha["variavel"],
                linha["faixa_idade"] or "total",  # sem recorte na fonte = total
                linha["sexo"] or "total",
            )
            grupos[chave].append(linha)
        for chave, linhas in grupos.items():
            self._registrar(chave, linhas, "percentil_sup", "orgao")

    def _carregar_mundo(self, mundo: list[dict[str, Any]]) -> None:
        grupos: dict[_Chave, list[dict[str, Any]]] = defaultdict(list)
        for linha in mundo:
            if linha["dataset_id"] != MUNDO:
                raise ErroRelease(f"mundo_cdf com dataset_id inesperado: {linha['dataset_id']}")
            grupos[(MUNDO, linha["ano"], RECORTE_MUNDO, None, _VARIAVEL_MUNDO, "total", "total")].append(
                linha
            )
        for chave, linhas in grupos.items():
            self._registrar(chave, linhas, "percentil", "fonte")
        self._projetados = {(MUNDO, linha["ano"]) for linha in mundo if linha["projecao"]}

    def _indexar_anos(self) -> None:
        anos: dict[tuple[str, str, str | None], set[int]] = defaultdict(set)
        self._recortes: set[tuple[str, str, str | None, str, str]] = set()
        for dataset_id, ano, recorte_geo, pais, variavel, faixa_idade, sexo in self._dist:
            anos[(dataset_id, recorte_geo, pais)].add(ano)
            self._recortes.add((dataset_id, recorte_geo, pais, faixa_idade, sexo))
            chave = (dataset_id, recorte_geo, pais, variavel, faixa_idade, sexo)
            self._ano_recente[chave] = max(ano, self._ano_recente.get(chave, ano))
        self._anos = {k: tuple(sorted(v)) for k, v in anos.items()}

    def _carregar_contagens(self, distribuicoes: list[dict[str, Any]]) -> None:
        # o protocolo não tem recorte_geo: só as contagens nacionais são servidas
        self._contagens: dict[tuple[str, int, str], float] = {}
        self._locais_contagem: dict[tuple[str, int, str], str] = {}
        for linha in distribuicoes:
            if (
                linha["estatistica"] != "contagem"
                or linha["recorte_geo"] != "Brasil"
                or not linha["outro_recorte"]
            ):
                continue
            chave = (linha["dataset_id"], linha["ano_ref"], linha["outro_recorte"])
            if chave in self._contagens:
                raise ErroRelease(f"contagem repetida em distribuicoes: {chave}")
            self._contagens[chave] = linha["valor"]
            self._locais_contagem[chave] = linha["localizacao"]

    def _carregar_somas(self, distribuicoes: list[dict[str, Any]]) -> None:
        """Somas nacionais da variável dos limiares, por faixa; os agregados só servem de conferência."""
        grupos: dict[tuple[str, int], list[dict[str, Any]]] = defaultdict(list)
        for linha in distribuicoes:
            variaveis = self._variaveis.get(linha["dataset_id"], set())
            if (
                linha["estatistica"] == "soma"
                and linha["recorte_geo"] == "Brasil"
                and linha["outro_recorte"]
                and variaveis == {linha["variavel"]}
            ):
                grupos[(linha["dataset_id"], linha["ano_ref"])].append(linha)
        self._somas: dict[tuple[str, int], Somas] = {}
        for (dataset_id, ano), linhas in grupos.items():
            contexto = f"somas de {dataset_id} {ano}"
            folhas = sorted(
                (linha for linha in linhas if linha["outro_recorte"] not in _AGREGADOS),
                key=lambda linha: linha["percentil_sup"],
            )
            faixas = []
            for linha in folhas:
                n = self._contagens.get((dataset_id, ano, linha["outro_recorte"]))
                if n is None or n <= 0:
                    raise ErroRelease(f"{contexto}: {linha['outro_recorte']} sem contagem positiva")
                if linha["valor"] < 0:
                    raise ErroRelease(f"{contexto}: soma negativa em {linha['outro_recorte']}")
                faixas.append(FaixaSomada(linha["percentil_sup"], linha["valor"], n))
            for linha in linhas:
                acima = _AGREGADOS.get(linha["outro_recorte"])
                if acima is None:
                    continue
                total = sum(f.soma for f in faixas if f.percentil_sup > acima)
                if not math.isclose(total, linha["valor"], rel_tol=1e-9):
                    raise ErroRelease(
                        f"{contexto}: {linha['outro_recorte']} não bate com a soma das faixas acima de "
                        f"P{acima:g}"
                    )
            somas = _intervalo([linha["localizacao"] for linha in folhas])
            contagens = _intervalo(
                [self._locais_contagem[(dataset_id, ano, linha["outro_recorte"])] for linha in folhas]
            )
            descricao = _DESCRICOES[dataset_id]
            self._somas[(dataset_id, ano)] = Somas(
                fonte=Fonte(
                    dataset_id=dataset_id,
                    ano_ref=ano,
                    fonte=_unico(linhas, "orgao", contexto),
                    url=_unico(linhas, "url", contexto),
                    localizacao=f"somas {somas}; contagens {contagens}",
                ),
                universo=descricao.universo.format(ano=ano, onde=_ONDE["Brasil"]),
                unidade=descricao.unidade,
                moeda=_unico(linhas, "moeda", contexto),
                base_preco=_unico(linhas, "base_preco", contexto),
                faixas=tuple(faixas),
            )

    def _referencia(self, linha: dict[str, Any], fonte_col: str) -> tuple[dict[str, str], Referencia]:
        unidade = _UNIDADES_REFERENCIA.get((linha["dataset_id"], linha["periodicidade"]))
        if unidade is None:
            raise ErroRelease(
                f"referência sem unidade em release.py: {linha['dataset_id']} {linha['periodicidade']}"
            )
        notas = linha["notas"]
        ref = Referencia(
            rotulo=linha.get("rotulo") or "referência",
            valor=linha["valor"],
            unidade=unidade,
            fonte=Fonte(
                linha["dataset_id"], linha["ano_ref"], linha[fonte_col], linha["url"], linha["localizacao"]
            ),
            notas=None if notas in (None, "", "NA") else notas,
            moeda=linha.get("moeda"),
            base_preco=linha.get("base_preco"),
        )
        campos = {k: str(linha[k]) for k in _CHAVES_REFERENCIA if linha.get(k) is not None}
        return campos, ref

    def _carregar_referencias(
        self, distribuicoes: list[dict[str, Any]], benchmarks: list[dict[str, Any]]
    ) -> None:
        self._referencias: dict[str, list[tuple[dict[str, str], Referencia]]] = defaultdict(list)
        spe = [
            linha
            for linha in distribuicoes
            if (linha["dataset_id"].startswith("SPE_") or linha["dataset_id"] == SCF_IDADE)
            and linha["estatistica"] in ("media", "mediana")
        ]
        for linha, fonte_col in [*((b, "fonte") for b in benchmarks), *((s, "orgao") for s in spe)]:
            campos, ref = self._referencia(linha, fonte_col)
            self._referencias[linha["dataset_id"]].append((campos, ref))

    def _carregar_auxiliares(self) -> None:
        self._ipca_anual = {
            r["ano"]: r["indice_medio"]
            for r in self._ler("ipca_anual")
            if r["completo"] and r["indice_medio"] is not None
        }
        ipca, ppc, cambio = self._ler("ipca_indice"), self._ler("ppc"), self._ler("cambio")
        self._ipca_mensal = {(r["ano"], r["mes"]): r["numero_indice"] for r in ipca}
        if not self._ipca_mensal:
            raise ErroRelease("ipca_indice está vazio")
        self._ultimo_mes = max(self._ipca_mensal)
        self._ppc = {(r["pais"], r["ano"]): r["fator_ppc"] for r in ppc if r["fator_ppc"] is not None}
        self._cambio = {r["ano"]: r["brl_por_usd"] for r in cambio}
        # linhas com rastreio das tabelas de conversão, para o catálogo e para fonte_auxiliar
        self._auxiliares: dict[str, list[dict[str, Any]]] = {
            "ipca_indice": ipca,
            "ppc": ppc,
            "cambio": cambio,
        }
        self._ufs = {r["sigla"]: (r["codigo"], r["nome"]) for r in self._ler("ufs")}
        self._celulas: dict[str, dict[tuple[str, ...], tuple[bool, str | None]]] = {
            "pnadc_celulas": {
                (r["dataset_id"], r["recorte_geo"], r["faixa_idade"], r["sexo"]): (
                    r["disponivel"],
                    r["motivo"],
                )
                for r in self._ler("pnadc_celulas")
            },
            # a linha sem implicate é o resumo dos 5 implicates empilhados
            "scf_celulas": {
                (r["dataset_id"], r["faixa_idade"]): (bool(r["n_percentis_disponiveis"]), r["motivo"])
                for r in self._ler("scf_celulas", lambda t: pc.is_null(t["implicate"]))
            },
        }

    def _carregar_populacoes(self, distribuicoes: list[dict[str, Any]], mundo: list[dict[str, Any]]) -> None:
        """Tamanho do universo de cada distribuição, por (dataset_id, ano, recorte_geo, faixa, sexo).

        PNADC: a população expandida da célula (e a da SIDRA 7438 de 2025, que é a mesma pesquisa). RFB:
        a soma dos declarantes dos centis, sem as linhas que agregam o 1% e o 0,1% do topo. SCF: a soma
        dos pesos dos 5 implicates (os pesos vêm divididos por 5). Mundo: a população somada do ano.
        """
        pops: dict[tuple[str, int, str, str, str], Populacao] = {}

        def rastreio(r: dict[str, Any], localizacao: str | None = None) -> Fonte:
            return Fonte(r["dataset_id"], r["ano_ref"], r["fonte"], r["url"], localizacao or r["localizacao"])

        for r in self._ler("pnadc_celulas"):
            if not r["disponivel"] or r["populacao_estimada"] is None:
                continue
            pop = Populacao(r["populacao_estimada"], "pessoas", rastreio(r), n_amostra=r["n_amostra"])
            pops[(r["dataset_id"], r["ano_ref"], r["recorte_geo"], r["faixa_idade"], r["sexo"])] = pop
            if r["dataset_id"] == _PNADC_RDPC and r["faixa_idade"] == "total" and r["sexo"] == "total":
                nota = (
                    f"contagem da PNAD Contínua {r['ano_ref']} (microdados, {_PNADC_RDPC}), a mesma pesquisa "
                    f"de que sai a {_SIDRA_7438}"
                )
                pops[(_SIDRA_7438, r["ano_ref"], r["recorte_geo"], "total", "total")] = Populacao(
                    pop.total, "pessoas", pop.fonte, n_amostra=pop.n_amostra, nota=nota
                )

        centis: dict[tuple[str, int, str], list[dict[str, Any]]] = defaultdict(list)
        for linha in distribuicoes:
            if (
                linha["dataset_id"].startswith("RFB_CENTIS_")
                and linha["estatistica"] == "contagem"
                and linha["variavel"] == "contribuintes"
                and linha["outro_recorte"] not in _AGREGADOS
            ):
                centis[(linha["dataset_id"], linha["ano_ref"], linha["recorte_geo"])].append(linha)
        for (dataset_id, ano, recorte), linhas in centis.items():
            linhas.sort(key=lambda linha: int(linha["outro_recorte"].rsplit("_", 1)[1]))
            local = _intervalo([linha["localizacao"] for linha in linhas])
            fonte = Fonte(dataset_id, ano, linhas[0]["orgao"], linhas[0]["url"], local)
            pops[(dataset_id, ano, recorte, "total", "total")] = Populacao(
                sum(linha["valor"] for linha in linhas), "declarantes", fonte
            )

        for r in self._ler("scf_celulas", lambda t: pc.is_null(t["implicate"])):
            if r["peso"] is None:
                continue
            pops[(r["dataset_id"], r["ano_ref"], "Estados Unidos", r["faixa_idade"], "total")] = Populacao(
                r["peso"], "famílias", rastreio(r), n_amostra=r["n_familias"]
            )

        por_ano: dict[int, dict[str, Any]] = {}
        for linha in mundo:
            if linha["pop_total"] is not None:
                por_ano.setdefault(linha["ano"], linha)
        for ano, linha in por_ano.items():
            if linha["unidade_pop"] != "milhoes":
                raise ErroRelease(
                    f"mundo_cdf {ano}: unidade de população inesperada ({linha['unidade_pop']})"
                )
            pops[(MUNDO, ano, RECORTE_MUNDO, "total", "total")] = Populacao(
                linha["pop_total"] * 1e6, "pessoas", rastreio(linha, f"mundo_cdf ano={ano} pop_total")
            )
        self._populacoes = pops

    def populacao(self, d: Distribuicao) -> Populacao | None:
        return self._populacoes.get(
            (d.fonte.dataset_id, d.fonte.ano_ref, d.recorte_geo, d.faixa_idade, d.sexo)
        )

    def _carregar_paises(self) -> None:
        malha = self.pasta / "malhas" / "mundo.geojson"
        try:
            nomes = {
                f["properties"]["ISO_A3"]: f["properties"]["NAME"]
                for f in json.loads(malha.read_text(encoding="utf-8"))["features"]
            }
        except (OSError, ValueError, KeyError, TypeError) as e:
            raise ErroRelease(f"não foi possível ler malhas/mundo.geojson: {e!r}") from e
        self._paises_ano: dict[int, dict[str, Pais]] = defaultdict(dict)
        for linha in self._ler("mundo_paises"):
            ano, codigo = linha["ano"], linha["code"]
            if linha["dataset_id"] != MUNDO:
                raise ErroRelease(f"mundo_paises com dataset_id inesperado: {linha['dataset_id']}")
            if codigo in self._paises_ano[ano]:
                raise ErroRelease(f"mundo_paises repetido: {codigo} {ano}")
            self._paises_ano[ano][codigo] = Pais(
                codigo=codigo,
                nome=nomes.get(codigo),
                tem_geometria=codigo in nomes,
                metricas={m: linha[m] for m in METRICAS_PAIS},
                moeda=linha["moeda"],
                base_preco=linha["base_preco"],
                fonte=Fonte(MUNDO, linha["ano_ref"], linha["fonte"], linha["url"], linha["localizacao"]),
            )

    def _carregar_7526(self) -> None:
        self._7526: dict[tuple[str, int, float], tuple[float, Fonte]] = {}
        self._auxiliares["sidra_7526"] = self._ler("sidra_7526")
        for linha in self._auxiliares["sidra_7526"]:
            chave = (linha["recorte_geo"], linha["ano"], linha["percentil"])
            if linha["dataset_id"] != SIDRA_7526 or linha["base_preco"] != _BASE_7526:
                raise ErroRelease(f"sidra_7526 fora do esperado ({SIDRA_7526} a {_BASE_7526}) em {chave}")
            if chave in self._7526:
                raise ErroRelease(f"sidra_7526 repetida: {chave}")
            fonte = Fonte(SIDRA_7526, linha["ano_ref"], linha["fonte"], linha["url"], linha["localizacao"])
            self._7526[chave] = (linha["valor"], fonte)

    def _montar_catalogo(
        self,
        downloads: dict[str, tuple[str, str]],
        distribuicoes: list[dict[str, Any]],
        mundo: list[dict[str, Any]],
        benchmarks: list[dict[str, Any]],
    ) -> tuple[FonteCatalogo, ...]:
        anos: dict[str, set[int]] = defaultdict(set)
        docs: dict[str, set[tuple[str, str | None, str]]] = defaultdict(set)
        populacoes: dict[str, set[str | None]] = defaultdict(set)
        unidades: dict[str, set[str | None]] = defaultdict(set)
        tabelas = (
            (distribuicoes, "orgao", "documento"),
            (mundo, "fonte", None),
            (benchmarks, "fonte", None),
            *((linhas, "fonte", None) for linhas in self._auxiliares.values()),
        )
        for linhas, orgao_col, documento_col in tabelas:
            for linha in linhas:
                d = linha["dataset_id"]
                anos[d].add(linha["ano_ref"])
                docs[d].add((linha[orgao_col], linha[documento_col] if documento_col else None, linha["url"]))
                populacoes[d].add(linha.get("populacao_coberta"))
                de_referencia = _UNIDADES_REFERENCIA.get((d, linha.get("periodicidade") or ""))
                unidades[d].add(de_referencia or _UNIDADES_AUXILIARES.get(d))
        catalogo = []
        for d in sorted(anos):
            descricao = _DESCRICOES.get(d)
            if descricao is not None:
                universo: str | None = self._universo_catalogo(d, descricao, max(anos[d]))
                unidade: str | None = descricao.unidade
            else:
                universo = _so_um(populacoes[d])
                unidade = _so_um(unidades[d])
            documentos = tuple(
                Documento(orgao, documento, url, *downloads.get(url, (None, None)))
                for orgao, documento, url in sorted(docs[d], key=lambda t: (t[2], t[0], t[1] or ""))
            )
            catalogo.append(FonteCatalogo(d, tuple(sorted(anos[d])), universo, unidade, documentos))
        return tuple(catalogo)

    def _montar_fontes_auxiliares(self) -> dict[str, Fonte]:
        """Uma Fonte por tabela de conversão: o ano mais recente e a localização da 1ª à última linha."""
        fontes = {}
        for tabela, linhas in self._auxiliares.items():
            if not linhas:
                continue
            contexto = f"tabela {tabela}"
            dataset_id = _unico(linhas, "dataset_id", contexto)
            fontes[dataset_id] = Fonte(
                dataset_id=dataset_id,
                ano_ref=max(linha["ano_ref"] for linha in linhas),
                fonte=_unico(linhas, "fonte", contexto),
                url=_unico(linhas, "url", contexto),
                localizacao=_intervalo([linhas[0]["localizacao"], linhas[-1]["localizacao"]]),
            )
        return fontes

    def _universo_catalogo(self, dataset_id: str, descricao: _Descricao, ano: int) -> str:
        """Universo sem recorte de sexo e idade; com mais de um recorte geográfico, não cita nenhum."""
        recortes = {(k[2], k[3]) for k in self._dist if k[0] == dataset_id}
        onde = _onde(*recortes.pop()) if len(recortes) == 1 else "por recorte geográfico"
        return descricao.universo.format(ano=ano, onde=onde)

    # --- consultas -----------------------------------------------------------------------

    def fontes(self) -> tuple[FonteCatalogo, ...]:
        """Catálogo das fontes por dataset_id, em ordem de dataset_id."""
        return self._catalogo

    def faixas_irpf(self) -> FaixasTopo | None:
        """As faixas mais altas do IRPF, lidas de faixas_irpf.parquet na primeira consulta (não na carga);
        None se o release não tem a tabela."""
        if not (self.pasta / "faixas_irpf.parquet").is_file():
            return None
        if self._faixas_irpf is None:
            self._faixas_irpf = faixas_topo(self.pasta)
        return self._faixas_irpf

    def grandes_fortunas(self) -> GrandesFortunas | None:
        """A lista de bilionários da Forbes, lida de bilionarios.parquet na primeira consulta (não na carga);
        None se o release não tem a tabela."""
        if not (self.pasta / ARQUIVO_FORTUNAS).is_file():
            return None
        if self._grandes_fortunas is None:
            self._grandes_fortunas = grandes_fortunas(self.pasta)
        return self._grandes_fortunas

    def liquidez(self) -> Liquidez | None:
        """As tabelas de liquidez (Brasil e EUA), lidas na primeira consulta (não na carga); None se o release
        não as tem."""
        if not tem_tabelas(self.pasta):
            return None
        if self._liquidez is None:
            self._liquidez = liquidez(self.pasta, self)
        return self._liquidez

    def fonte_auxiliar(self, dataset_id: str) -> Fonte | None:
        """Fonte de uma tabela de conversão (IPCA, PTAX, PPC, SIDRA 7526); None se o release não a tem."""
        return self._fontes_auxiliares.get(dataset_id)

    def _pais(self, dataset_id: str, recorte_geo: str, pais: str | None) -> str | None:
        if pais is not None:
            return pais
        paises = self._paises.get((dataset_id, recorte_geo), set())
        if len(paises) > 1:
            raise ValueError(
                f"{dataset_id} em {recorte_geo} tem vários países ({sorted(map(str, paises))}); informe pais"
            )
        return next(iter(paises), None)

    def distribuicao(
        self,
        dataset_id: str,
        *,
        ano: int | None = None,
        recorte_geo: str = "Brasil",
        pais: str | None = None,
        variavel: str | None = None,
        faixa_idade: str = "total",
        sexo: str = "total",
    ) -> Distribuicao | None:
        variaveis = self._variaveis.get(dataset_id)
        if not variaveis:
            return None
        if variavel is None:
            if len(variaveis) > 1:
                raise ValueError(
                    f"{dataset_id} tem limiares de várias variáveis ({sorted(variaveis)}); informe variavel"
                )
            (variavel,) = variaveis
        pais = self._pais(dataset_id, recorte_geo, pais)
        if ano is None:
            ano = self._ano_recente.get((dataset_id, recorte_geo, pais, variavel, faixa_idade, sexo))
            if ano is None:
                return None
        return self._dist.get((dataset_id, ano, recorte_geo, pais, variavel, faixa_idade, sexo))

    def anos(
        self, dataset_id: str, *, recorte_geo: str = "Brasil", pais: str | None = None
    ) -> tuple[int, ...]:
        return self._anos.get((dataset_id, recorte_geo, self._pais(dataset_id, recorte_geo, pais)), ())

    def tem_recorte(
        self,
        dataset_id: str,
        *,
        recorte_geo: str = "Brasil",
        pais: str | None = None,
        faixa_idade: str = "total",
        sexo: str = "total",
    ) -> bool:
        """Se há distribuição do dataset neste recorte em algum ano."""
        pais = self._pais(dataset_id, recorte_geo, pais)
        return (dataset_id, recorte_geo, pais, faixa_idade, sexo) in self._recortes

    def recortes(self, datasets: tuple[str, ...]) -> tuple[list[str], list[str]]:
        """(faixas etárias, sexos) com limiares em algum dos datasets, sem o "total"; faixas pela idade."""
        faixas = {r[3] for r in self._recortes if r[0] in datasets} - {"total"}
        sexos = {r[4] for r in self._recortes if r[0] in datasets} - {"total"}

        def inicio(faixa: str) -> tuple[int, str]:
            numero = re.match(r"\d+", faixa.lstrip("<"))
            return (0 if faixa.startswith("<") or numero is None else int(numero.group()), faixa)

        return sorted(faixas, key=inicio), sorted(sexos)

    def projecao(self, dataset_id: str, ano: int) -> bool:
        return (dataset_id, ano) in self._projetados

    def indice_ipca_anual(self, ano: int) -> float | None:
        return self._ipca_anual.get(ano)

    def indice_ipca_mensal(self, ano: int, mes: int) -> float | None:
        return self._ipca_mensal.get((ano, mes))

    def ipca_mais_recente(self) -> tuple[int, int, float]:
        ano, mes = self._ultimo_mes
        return ano, mes, self._ipca_mensal[self._ultimo_mes]

    def ppc(self, pais: str, ano: int) -> float | None:
        return self._ppc.get((pais, ano))

    def cambio_anual(self, ano: int) -> float | None:
        return self._cambio.get(ano)

    def contagem(self, dataset_id: str, ano: int, outro_recorte: str) -> float | None:
        return self._contagens.get((dataset_id, ano, outro_recorte))

    def celula_disponivel(self, tabela: str, **chave: str) -> tuple[bool, str | None]:
        if tabela not in _CHAVES_CELULA:
            raise ValueError(f"tabela de células desconhecida: {tabela} (use {sorted(_CHAVES_CELULA)})")
        campos = _CHAVES_CELULA[tabela]
        if set(chave) != set(campos):
            raise ValueError(f"chave de {tabela} deve ter exatamente {campos}; recebeu {sorted(chave)}")
        celula = self._celulas[tabela].get(tuple(chave[c] for c in campos))
        if celula is None:
            return False, "combinação sem dados na fonte"
        return celula

    def somas(self, dataset_id: str, ano: int | None = None) -> Somas | None:
        """Somas por faixa da variável dos limiares (só fontes que as publicam); ano None = mais recente."""
        if ano is None:
            anos = [a for d, a in self._somas if d == dataset_id]
            if not anos:
                return None
            ano = max(anos)
        return self._somas.get((dataset_id, ano))

    def benchmark(self, **chave: str) -> tuple[Referencia, ...]:
        desconhecidas = set(chave) - _CHAVES_REFERENCIA
        if desconhecidas:
            raise ValueError(f"chave desconhecida em benchmark: {sorted(desconhecidas)}")
        if "dataset_id" in chave:
            candidatas = self._referencias.get(chave["dataset_id"], [])
        else:
            candidatas = [c for lista in self._referencias.values() for c in lista]
        return tuple(ref for campos, ref in candidatas if all(campos.get(k) == v for k, v in chave.items()))

    def referencias(self, dataset_id: str) -> tuple[tuple[dict[str, str], Referencia], ...]:
        """Todas as referências de um dataset, com o recorte de cada uma (chaves de _CHAVES_REFERENCIA)."""
        return tuple((dict(campos), ref) for campos, ref in self._referencias.get(dataset_id, []))

    def uf(self, sigla: str) -> tuple[str, str] | None:
        return self._ufs.get(sigla)

    def ufs(self) -> tuple[tuple[str, str, str], ...]:
        """(código IBGE, sigla, nome) de todas as UFs, em ordem de código."""
        return tuple(sorted((codigo, sigla, nome) for sigla, (codigo, nome) in self._ufs.items()))

    def paises(self, ano: int) -> tuple[Pais, ...]:
        """Países de mundo_paises no ano, em ordem de código; vazio se o ano não existe."""
        return tuple(p for _, p in sorted(self._paises_ano.get(ano, {}).items()))

    def sidra_7526(self, recorte_geo: str, ano: int, percentil: float) -> tuple[float, Fonte] | None:
        """Limiar da SIDRA 7526 (preços médios de 2025, deflator do IBGE) e a fonte da linha."""
        return self._7526.get((recorte_geo, ano, percentil))
