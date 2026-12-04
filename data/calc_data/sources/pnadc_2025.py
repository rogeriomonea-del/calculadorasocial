"""PNAD Contínua anual 2025, 1ª visita: limiares P1..P99 condicionais (UF x faixa etária x sexo).

Duas variáveis, ambas deflacionadas pelo CO1 do IBGE (preços médios de 2025, por trimestre e UF):

- `rendimento_domiciliar_per_capita` = VD5008 x CO1; universo: moradores exclusive pensionista,
  empregado doméstico e parente do empregado doméstico (V2005 17, 18, 19). É a variável que reproduz
  a SIDRA 7438 (ver docs/verificacoes/pnadc_2025.md).
- `rendimento_pessoal_todas_as_fontes` = VD4052 x CO1; universo: pessoas de 14 anos ou mais; VD4052
  em branco ("não aplicável": sem rendimento) entra como zero. Pelo dicionário, VD4052 INCLUI o
  recebido em cartão/tíquete transporte ou alimentação no trabalho, enquanto VD5008 o exclui: as
  composições diferem (registrado em `notas`, com o deflator usado).

Percentil ponderado por V1032: o menor valor cujo peso acumulado é >= p% do total. Os pesos são
convertidos para inteiros em 1e-8 (V1032 tem 8 casas decimais), então a comparação é exata.
Só células com n amostral >= 100 recebem limiares; todas as células vão para `pnadc_celulas`.

As posições das variáveis vêm do INPUT SAS do IBGE, nunca fixadas aqui; o INPUT precisa ter as
variáveis com as larguras esperadas e todo registro precisa ter o comprimento do layout.
"""

from __future__ import annotations

import re
import zipfile
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
import xlrd  # type: ignore[import-untyped]  # xlrd não publica stubs

from calc_data.erros import LayoutInesperado
from calc_data.fonte import Arquivo, Falha, Fonte
from calc_data.log import evento
from calc_data.schema import COLUNAS_STAGING, gravar_distribuicao, ler_distribuicoes

ID = "pnadc_2025"
FONTE_ID = "IBGE_PNADC_MICRO"
ANO = 2025
BASE_URL = (
    "https://ftp.ibge.gov.br/Trabalho_e_Rendimento/Pesquisa_Nacional_por_Amostra_de_Domicilios_continua/"
    "Anual/Microdados/Visita/"
)
ZIP = "PNADC_2025_visita1_20260923.zip"
MEMBRO = "PNADC_2025_visita1.txt"
INPUT = "input_PNADC_2025_visita1_20260923.txt"
DICIONARIO = "dicionario_PNADC_microdados_2025_visita1_20260923.xls"
DEFLATOR = "deflator_PNADC_2025.xls"
URL_ZIP = f"{BASE_URL}Visita_1/Dados/{ZIP}"

ARQUIVOS: tuple[Arquivo, ...] = (
    Arquivo(ZIP, URL_ZIP, FONTE_ID, grande=True),
    Arquivo(INPUT, f"{BASE_URL}Visita_1/Documentacao/{INPUT}", FONTE_ID),
    Arquivo(DICIONARIO, f"{BASE_URL}Visita_1/Documentacao/{DICIONARIO}", FONTE_ID),
    Arquivo(DEFLATOR, f"{BASE_URL}Documentacao_Geral/{DEFLATOR}", FONTE_ID),
)

DATASET_RDPC = "IBGE_PNADC_2025_RDPC"
DATASET_PESSOAL = "IBGE_PNADC_2025_PESSOAL"
VARIAVEL_RDPC = "rendimento_domiciliar_per_capita"
VARIAVEL_PESSOAL = "rendimento_pessoal_todas_as_fontes"
TABELA_CELULAS = "pnadc_celulas"
DATASET_SIDRA = "IBGE_SIDRA_7438"

N_CAMPOS = 484  # campos no INPUT de 2025
LARGURAS: dict[str, int] = {
    "Ano": 4,
    "Trimestre": 1,
    "UF": 2,
    "V2005": 2,  # condição no domicílio
    "V2007": 1,  # sexo
    "V2009": 3,  # idade
    "V1032": 15,  # peso anual com calibração
    "VD4052": 8,
    "VD5008": 8,
}
CONDICOES_EXCLUIDAS = frozenset({"17", "18", "19"})  # pensionista, empregado doméstico, parente dele
SEXOS = {"1": "masculino", "2": "feminino"}  # vocabulário do pacote
N_MINIMO = 100
IDADE_MINIMA_PESSOAL = 14
PERCENTIS: tuple[int, ...] = tuple(range(1, 100))
TOLERANCIA_SIDRA_P50_BRASIL = 0.01  # RDPC total/total vs SIDRA 7438: P50 do Brasil
TOLERANCIA_SIDRA = 0.05  # demais pontos publicados (máximo observado: 3,15%, Rondônia P99)
COLUNAS_DEFLATOR = ["ano", "trim", "uf", "CO1", "CO1e", "CO2", "CO2e", "CO3"]
ABA_DEFLATOR = "deflator"
PESO = re.compile(r"^\d{6}\.\d{8}$")
LINHA_INPUT = re.compile(r"^@(\d+)\s+(\w+)\s+\$?(\d+)\.")

UFS: dict[int, str] = {
    11: "Rondônia",
    12: "Acre",
    13: "Amazonas",
    14: "Roraima",
    15: "Pará",
    16: "Amapá",
    17: "Tocantins",
    21: "Maranhão",
    22: "Piauí",
    23: "Ceará",
    24: "Rio Grande do Norte",
    25: "Paraíba",
    26: "Pernambuco",
    27: "Alagoas",
    28: "Sergipe",
    29: "Bahia",
    31: "Minas Gerais",
    32: "Espírito Santo",
    33: "Rio de Janeiro",
    35: "São Paulo",
    41: "Paraná",
    42: "Santa Catarina",
    43: "Rio Grande do Sul",
    50: "Mato Grosso do Sul",
    51: "Mato Grosso",
    52: "Goiás",
    53: "Distrito Federal",
}
FAIXAS_ADULTAS: tuple[tuple[str, int, int], ...] = (
    ("18-24", 18, 24),
    ("25-34", 25, 34),
    ("35-44", 35, 44),
    ("45-54", 45, 54),
    ("55-64", 55, 64),
    ("65+", 65, 999),
)


@dataclass(frozen=True)
class Campo:
    inicio: int  # 0-based
    largura: int


@dataclass(frozen=True)
class Layout:
    campos: dict[str, Campo]
    comprimento: int


@dataclass(frozen=True)
class Variavel:
    dataset_id: str
    variavel: str
    coluna: str  # coluna de `pessoas` com o valor deflacionado
    origem: str  # variável do microdado
    populacao: str
    faixas: tuple[tuple[str, int, int], ...]
    notas: str


VARIAVEIS: tuple[Variavel, ...] = (
    Variavel(
        DATASET_RDPC,
        VARIAVEL_RDPC,
        "rdpc",
        "VD5008",
        "Moradores (exclusive pensionista, empregado domestico e parente do empregado domestico), "
        "inclui sem rendimento",
        (("0-17", 0, 17), *FAIXAS_ADULTAS),
        f"VD5008 x CO1 ({DEFLATOR}; precos medios de {ANO} por trimestre e UF). VD5008 (dicionario {ANO}): "
        "habitual de todos os trabalhos e efetivo de outras fontes, exclusive cartao/tiquete transporte "
        "ou alimentacao",
    ),
    Variavel(
        DATASET_PESSOAL,
        VARIAVEL_PESSOAL,
        "pessoal",
        "VD4052",
        "Pessoas de 14 anos ou mais; sem rendimento (VD4052 em branco) conta como zero",
        (("14-17", 14, 17), *FAIXAS_ADULTAS),
        f"VD4052 x CO1 ({DEFLATOR}; precos medios de {ANO} por trimestre e UF). VD4052 (dicionario {ANO}) "
        "inclui cartao/tiquete transporte ou alimentacao recebido em qualquer trabalho; VD5008 (RDPC) "
        "exclui: composicoes diferentes",
    ),
)


def ler_layout(caminho: Path, n_campos: int = N_CAMPOS) -> Layout:
    """Lê as linhas `@pos nome $largura.` do INPUT SAS e confere as âncoras."""
    campos: dict[str, Campo] = {}
    for linha in caminho.read_text(encoding="latin-1").splitlines():
        m = LINHA_INPUT.match(linha.strip())
        if m:
            campos[m.group(2)] = Campo(int(m.group(1)) - 1, int(m.group(3)))
    if len(campos) != n_campos:
        raise LayoutInesperado(f"{caminho.name}: {len(campos)} campos no INPUT; esperados {n_campos}")
    for nome, largura in LARGURAS.items():
        if nome not in campos:
            raise LayoutInesperado(f"{caminho.name}: variável {nome} ausente do INPUT")
        if campos[nome].largura != largura:
            raise LayoutInesperado(
                f"{caminho.name}: {nome} com largura {campos[nome].largura}; esperada {largura}"
            )
    comprimento = max(c.inicio + c.largura for c in campos.values())
    return Layout(campos, comprimento)


def ler_deflator(caminho: Path, ano: int = ANO) -> dict[tuple[int, int], float]:
    """{(trimestre, código da UF): CO1} do ano pedido; exige as 4 x 27 combinações."""
    livro = xlrd.open_workbook(str(caminho), logfile=_NULO)
    if livro.sheet_names() != [ABA_DEFLATOR]:
        raise LayoutInesperado(f"{caminho.name}: abas {livro.sheet_names()}; esperada ['{ABA_DEFLATOR}']")
    aba = livro.sheet_by_index(0)
    cabecalho = [str(v) for v in aba.row_values(0)]
    if cabecalho != COLUNAS_DEFLATOR:
        raise LayoutInesperado(f"{caminho.name}: cabeçalho {cabecalho}; esperado {COLUNAS_DEFLATOR}")
    i_co1 = COLUNAS_DEFLATOR.index("CO1")
    deflator: dict[tuple[int, int], float] = {}
    for r in range(1, aba.nrows):
        v = aba.row_values(r)
        if int(v[0]) == ano:
            deflator[(int(v[1]), int(v[2]))] = float(v[i_co1])
    esperadas = {(t, uf) for t in (1, 2, 3, 4) for uf in UFS}
    if set(deflator) != esperadas:
        faltam = sorted(esperadas - set(deflator))[:5]
        sobram = sorted(set(deflator) - esperadas)[:5]
        raise LayoutInesperado(
            f"{caminho.name}: {len(deflator)} pares (trimestre, UF) em {ano}; esperados 108 "
            f"(faltam {faltam}; inesperados {sobram})"
        )
    return deflator


class _Nulo:
    def write(self, _texto: str) -> int:
        return 0


_NULO = _Nulo()


def peso_inteiro(texto: str) -> int:
    """V1032 ('000192.93955555') em unidades de 1e-8, exato."""
    if not PESO.match(texto):
        raise LayoutInesperado(f"V1032 '{texto}' fora do formato 6 dígitos . 8 casas")
    return int(texto.replace(".", ""))


def _valor(texto: str, nome: str, registro: int) -> float:
    t = texto.strip()
    if t == "":
        return float("nan")
    if not t.isdigit():
        raise LayoutInesperado(f"registro {registro}: {nome} = '{texto}' não é número inteiro nem branco")
    return float(t)


def ler_microdados(caminho_zip: Path, layout: Layout, membro: str = MEMBRO) -> pd.DataFrame:
    """Uma linha por pessoa com UF, trimestre, condição, sexo, idade, peso (int 1e-8), VD5008, VD4052."""
    with zipfile.ZipFile(caminho_zip) as z:
        nomes = z.namelist()
        if nomes != [membro]:
            raise LayoutInesperado(f"{caminho_zip.name}: membros {nomes}; esperado [{membro!r}]")
        cols: dict[str, list[str]] = {nome: [] for nome in LARGURAS}
        fatias = {nome: (layout.campos[nome].inicio, layout.campos[nome].largura) for nome in LARGURAS}
        with z.open(membro) as f:
            for i, bruto in enumerate(f, start=1):
                reg = bruto.decode("latin-1").rstrip("\r\n")
                if len(reg) != layout.comprimento:
                    raise LayoutInesperado(
                        f"{membro}: registro {i} com comprimento {len(reg)}; esperado {layout.comprimento}"
                    )
                for nome, (ini, larg) in fatias.items():
                    cols[nome].append(reg[ini : ini + larg])
    anos = set(cols["Ano"])
    if anos != {str(ANO)}:
        raise LayoutInesperado(f"{membro}: Ano {sorted(anos)}; esperado ['{ANO}']")
    n = len(cols["Ano"])
    sexos_invalidos = sorted(set(cols["V2007"]) - set(SEXOS))
    if sexos_invalidos:
        raise LayoutInesperado(f"{membro}: V2007 com códigos {sexos_invalidos}; esperados {sorted(SEXOS)}")
    for nome in ("Trimestre", "UF", "V2005", "V2009"):
        ruins = sorted({v for v in cols[nome] if not v.strip().isdigit()})
        if ruins:
            raise LayoutInesperado(f"{membro}: {nome} não numérico: {ruins[:5]}")
    return pd.DataFrame(
        {
            "uf": np.array(cols["UF"], dtype=np.int64),
            "trimestre": np.array(cols["Trimestre"], dtype=np.int64),
            "condicao": cols["V2005"],
            "sexo": [SEXOS[s] for s in cols["V2007"]],
            "idade": np.array(cols["V2009"], dtype=np.int64),
            "peso": np.array([peso_inteiro(v) for v in cols["V1032"]], dtype=np.int64),
            "VD5008": [_valor(v, "VD5008", i + 1) for i, v in enumerate(cols["VD5008"])],
            "VD4052": [_valor(v, "VD4052", i + 1) for i, v in enumerate(cols["VD4052"])],
        },
        index=pd.RangeIndex(n),
    )


def preparar(pessoas: pd.DataFrame, deflator: Mapping[tuple[int, int], float]) -> pd.DataFrame:
    """Aplica o CO1 e monta as colunas `rdpc` e `pessoal` (NaN fora do universo de cada uma)."""
    chaves = list(zip(pessoas["trimestre"], pessoas["uf"], strict=True))
    sem = sorted(set(chaves) - set(deflator))
    if sem:
        raise LayoutInesperado(f"pares (trimestre, UF) sem deflator CO1: {sem[:5]}")
    ufs_desconhecidas = sorted(set(pessoas["uf"]) - set(UFS))
    if ufs_desconhecidas:
        raise LayoutInesperado(f"UF com códigos desconhecidos: {ufs_desconhecidas}")
    co1 = np.array([deflator[k] for k in chaves])
    excluida = pessoas["condicao"].isin(CONDICOES_EXCLUIDAS)
    vd5008 = pessoas["VD5008"]
    incoerentes = (excluida & vd5008.notna()) | (~excluida & vd5008.isna())
    if incoerentes.any():
        primeiro = int(np.flatnonzero(incoerentes.to_numpy())[0]) + 1
        raise LayoutInesperado(
            f"{int(incoerentes.sum())} registro(s) com VD5008 incoerente com V2005 (esperado branco só "
            f"para condição 17, 18, 19); primeiro: registro {primeiro}"
        )
    out = pessoas.copy()
    out["rdpc"] = vd5008 * co1
    adulto = pessoas["idade"] >= IDADE_MINIMA_PESSOAL
    out["pessoal"] = np.where(adulto, pessoas["VD4052"].fillna(0.0) * co1, np.nan)
    zero = adulto & pessoas["VD4052"].fillna(0.0).eq(0.0)
    peso_adulto = int(pessoas.loc[adulto, "peso"].sum())
    evento(
        "pnadc_universos",
        registros=len(pessoas),
        rdpc_excluidos_condicao=int(excluida.sum()),
        pessoal_excluidos_menores_14=int((~adulto).sum()),
        menores_14_com_vd4052=int((~adulto & pessoas["VD4052"].notna()).sum()),
        pessoal_vd4052_branco=int((adulto & pessoas["VD4052"].isna()).sum()),
        pessoal_vd4052_zero_explicito=int((adulto & pessoas["VD4052"].eq(0.0)).sum()),
        pessoal_zero_pct_amostra=round(100 * float(zero.sum()) / max(int(adulto.sum()), 1), 3),
        pessoal_zero_pct_ponderado=round(100 * int(pessoas.loc[zero, "peso"].sum()) / max(peso_adulto, 1), 3),
    )
    return out


def limiares_ponderados(
    valores: np.ndarray, pesos: np.ndarray, percentis: Iterable[int] = PERCENTIS
) -> np.ndarray:
    """Para cada p: o menor valor cujo peso acumulado é >= p% do peso total (pesos inteiros)."""
    ordem = np.argsort(valores, kind="stable")
    v = valores[ordem]
    acumulado_x100 = np.cumsum(pesos[ordem].astype(np.int64)) * 100
    total = int(acumulado_x100[-1]) // 100
    alvos = np.array([p * total for p in percentis], dtype=np.int64)
    return v[np.searchsorted(acumulado_x100, alvos, side="left")]


def _localizacao(var: Variavel, celula: str) -> str:
    return f"{MEMBRO} ({ZIP}): {var.origem} x CO1 ({DEFLATOR}), peso V1032; {celula}"


def calcular(pessoas: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """(linhas de distribuicoes em texto/numérico, tabela de células) para as duas variáveis."""
    linhas: list[dict[str, object]] = []
    celulas: list[dict[str, object]] = []
    geos: list[tuple[str, pd.Series]] = [("Brasil", pd.Series(True, index=pessoas.index))]
    geos += [(nome, pessoas["uf"] == cod) for cod, nome in UFS.items()]
    for var in VARIAVEIS:
        no_universo = pessoas[var.coluna].notna()
        faixas: list[tuple[str, pd.Series]] = [("total", no_universo)]
        faixas += [(rot, no_universo & pessoas["idade"].between(ini, fim)) for rot, ini, fim in var.faixas]
        sexos = [("total", no_universo), *((s, pessoas["sexo"] == s) for s in SEXOS.values())]
        for geo, m_geo in geos:
            for faixa, m_faixa in faixas:
                for sexo, m_sexo in sexos:
                    sub = pessoas.loc[m_geo & m_faixa & m_sexo, [var.coluna, "peso"]]
                    n = len(sub)
                    rotulo = f"{geo}|{faixa}|{sexo}"
                    disponivel = n >= N_MINIMO
                    celulas.append(
                        {
                            "dataset_id": var.dataset_id,
                            "variavel": var.variavel,
                            "recorte_geo": geo,
                            "faixa_idade": faixa,
                            "sexo": sexo,
                            "n_amostra": n,
                            "populacao_estimada": int(sub["peso"].sum()) / 1e8,
                            "disponivel": disponivel,
                            "motivo": None if disponivel else f"n < {N_MINIMO}",
                            "ano_ref": ANO,
                            "fonte": FONTE_ID,
                            "url": URL_ZIP,
                            "localizacao": _localizacao(var, rotulo),
                        }
                    )
                    if not disponivel:
                        continue
                    lim = limiares_ponderados(sub[var.coluna].to_numpy(), sub["peso"].to_numpy())
                    for p, valor in zip(PERCENTIS, lim, strict=True):
                        linhas.append(_linha(var, geo, faixa, sexo, p, round(float(valor), 2)))
    return pd.DataFrame(linhas, columns=list(COLUNAS_STAGING)), pd.DataFrame(celulas)


def _linha(var: Variavel, geo: str, faixa: str, sexo: str, p: int, valor: float) -> dict[str, object]:
    return {
        "dataset_id": var.dataset_id,
        "nivel_fonte": "2",
        "orgao": "IBGE",
        "documento": f"PNAD Continua anual {ANO}, 1a visita - microdados ({ZIP})",
        "url": URL_ZIP,
        "localizacao": _localizacao(var, f"{geo}|{faixa}|{sexo} P{p}"),
        "ano_ref": ANO,
        "pais": "BRA",
        "recorte_geo": geo,
        "unidade_analise": "pessoa",
        "populacao_coberta": var.populacao,
        "variavel_ordenacao": var.variavel,
        "variavel": var.variavel,
        "estatistica": "limite_superior",
        "percentil_inf": 0.0,
        "percentil_sup": float(p),
        "faixa_idade": faixa,
        "sexo": sexo,
        "outro_recorte": None,
        "valor": valor,
        "moeda": "BRL",
        "base_preco": f"precos_medios_{ANO}",
        "periodicidade": "mensal",
        "notas": var.notas,
        "verificacao": f"calculado dos microdados ({ID}); percentil ponderado por V1032, n >= {N_MINIMO}",
    }


def extrair_de(
    caminho_zip: Path,
    caminho_input: Path,
    deflator: Mapping[tuple[int, int], float],
    staging_dir: Path,
    *,
    n_campos: int = N_CAMPOS,
) -> list[str]:
    layout = ler_layout(caminho_input, n_campos)
    pessoas = preparar(ler_microdados(caminho_zip, layout), deflator)
    dist, celulas = calcular(pessoas)
    nome = gravar_distribuicao(dist, staging_dir, ID)
    staging_dir.mkdir(parents=True, exist_ok=True)
    pq.write_table(
        pa.Table.from_pandas(celulas, preserve_index=False), staging_dir / f"{TABELA_CELULAS}.parquet"
    )
    disp = celulas.groupby("dataset_id")["disponivel"].agg(["sum", "count"])
    evento(
        "tabela_gravada",
        fonte=ID,
        tabela=nome,
        linhas=len(dist),
        celulas={ds: {"disponiveis": int(r["sum"]), "total": int(r["count"])} for ds, r in disp.iterrows()},
    )
    return [nome, TABELA_CELULAS]


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    return extrair_de(raw_dir / ZIP, raw_dir / INPUT, ler_deflator(raw_dir / DEFLATOR), staging_dir)


def validar(diretorio: Path) -> list[Falha]:
    """Tabelas da fonte presentes; 99 limiares por célula disponível e nenhum em célula com n < 100;
    RDPC total/total contra todos os pontos publicados da SIDRA 7438 de 2025 (que tem de estar no
    diretório): tolerância de 1% no P50 do Brasil e de 5% nos demais."""
    caminho_celulas = diretorio / f"{TABELA_CELULAS}.parquet"
    try:
        dist = ler_distribuicoes(diretorio)
    except FileNotFoundError:
        dist = pd.DataFrame(columns=["dataset_id"])
    nossas = dist[dist["dataset_id"].isin([DATASET_RDPC, DATASET_PESSOAL])]
    ausentes: list[Falha] = []
    if nossas.empty:
        ausentes.append(
            Falha(
                "tabela_ausente", f"distribuicoes/{ID}", f"sem linhas de {ID} em {diretorio} (rode extract)"
            )
        )
    if not caminho_celulas.exists():
        ausentes.append(
            Falha("tabela_ausente", TABELA_CELULAS, f"{caminho_celulas} não existe (rode extract)")
        )
    if ausentes:
        return ausentes
    celulas = pq.read_table(caminho_celulas).to_pandas()
    falhas: list[Falha] = []
    chave = ["dataset_id", "recorte_geo", "faixa_idade", "sexo"]
    pcts_por_celula: dict[tuple[str, ...], list[float]] = {
        tuple(str(x) for x in k): sorted(g) for k, g in nossas.groupby(chave)["percentil_sup"]
    }
    esperados = [float(p) for p in PERCENTIS]
    for c in celulas.itertuples(index=False):
        k = (c.dataset_id, c.recorte_geo, c.faixa_idade, c.sexo)
        pcts = pcts_por_celula.get(k, [])
        rotulo = "|".join(k)
        if bool(c.disponivel) != (int(c.n_amostra) >= N_MINIMO):
            falhas.append(
                Falha("celula_disponivel_coerente", rotulo, f"disponivel={c.disponivel} com n={c.n_amostra}")
            )
        if c.disponivel and pcts != esperados:
            falhas.append(
                Falha("celula_com_99_limiares", rotulo, f"{len(pcts)} limiar(es); esperados 99 (P1..P99)")
            )
        elif not c.disponivel and pcts:
            falhas.append(
                Falha("celula_n_menor_100_sem_limiares", rotulo, f"n={c.n_amostra} e {len(pcts)} limiar(es)")
            )
    falhas.extend(_contra_sidra(dist, nossas))
    return falhas


def _pontos_rdpc_total(t: pd.DataFrame) -> dict[tuple[str, float], float]:
    """{(recorte_geo, percentil): valor} do RDPC de ANO, faixa e sexo total."""
    sel = t[
        (t["ano_ref"] == ANO)
        & (t["variavel"] == VARIAVEL_RDPC)
        & (t["estatistica"] == "limite_superior")
        & (t["faixa_idade"].fillna("total") == "total")
        & (t["sexo"].fillna("total") == "total")
    ]
    return {
        (str(g), float(p)): float(v)
        for g, p, v in zip(sel["recorte_geo"], sel["percentil_sup"], sel["valor"], strict=True)
    }


def _contra_sidra(dist: pd.DataFrame, nossas: pd.DataFrame) -> list[Falha]:
    publicados = _pontos_rdpc_total(dist[dist["dataset_id"] == DATASET_SIDRA])
    if not publicados:
        return [
            Falha(
                "tabela_ausente",
                DATASET_SIDRA,
                f"sem pontos de {ANO} da {DATASET_SIDRA} no diretório; o RDPC não pode ser conferido",
            )
        ]
    nossos = _pontos_rdpc_total(nossas[nossas["dataset_id"] == DATASET_RDPC])
    falhas: list[Falha] = []
    for (geo, pct), b in sorted(publicados.items()):
        rotulo = f"{DATASET_RDPC}|{geo}|total|total|P{pct:g}"
        a = nossos.get((geo, pct))
        if a is None:
            falhas.append(
                Falha("rdpc_vs_sidra_7438", rotulo, f"limiar ausente nos microdados; SIDRA 7438 {b:g}")
            )
            continue
        tol = TOLERANCIA_SIDRA_P50_BRASIL if (geo, pct) == ("Brasil", 50.0) else TOLERANCIA_SIDRA
        if abs(a / b - 1) > tol:
            falhas.append(
                Falha(
                    "rdpc_vs_sidra_7438",
                    rotulo,
                    f"microdados {a:g} vs SIDRA 7438 {b:g} ({100 * (a / b - 1):+.2f}%; tolerância {tol:.0%})",
                )
            )
    return falhas


FONTE = Fonte(
    id=ID,
    arquivos=ARQUIVOS,
    extrair=extrair,
    validar=validar,
    datasets=(DATASET_RDPC, DATASET_PESSOAL),
)
