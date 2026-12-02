"""Fonte SPE 2025: linhas do relatório da SPE/MF conferidas na fonte primária.

Relatório da Distribuição Pessoal da Renda e da Riqueza da População Brasileira - Dados do
IRPF 2023 (SPE/MF, dez/2025). O PDF não tem planilha anexa: os valores foram extraídos para
`distribuicoes_extraidas_pdf.csv` (raiz) e conferidos linha a linha no PDF; o registro está em
`docs/verificacoes/spe_2025.md`.

`extrair` emite só as linhas `SPE_2025_*` do CSV cuja chave está em `CONFERIDAS`, com o valor
lido no PDF igual ao do CSV. O PDF é baixado para que o release registre o seu sha256; se o
sha256 mudar, o documento mudou e as linhas têm de ser reconferidas.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import pandas as pd

from calc_data.erros import LayoutInesperado
from calc_data.fetch import sha256_arquivo
from calc_data.fonte import Arquivo, Fonte
from calc_data.log import evento
from calc_data.paths import raiz_repositorio
from calc_data.schema import (
    COLUNA_VERIFICACAO,
    MARCA_NULO,
    gravar_distribuicao,
    ler_csv_distribuicao,
    normalizar_distribuicao,
)

ID = "spe_2025"
URL = (
    "https://www.gov.br/fazenda/pt-br/central-de-conteudo/publicacoes/conjuntura-economica/"
    "estudos-economicos/2025/relatorio-distribuicao-renda-2025.pdf/@@download/file"
)
ARQUIVO = Arquivo(nome="spe_2025_relatorio_distribuicao_renda_irpf2023.pdf", url=URL, fonte_id="SPE_2025")
# sha256 do PDF em que as linhas foram conferidas (baixado em 2026-12-01; 2.203.692 bytes).
SHA256_PDF = "c784bf225b0ddc038cbe20369ff6c31199c78bcfa582773d4c66922530d770b7"
CSV_PDF = "distribuicoes_extraidas_pdf.csv"  # relativo à raiz do repositório
PREFIXO_DATASET = "SPE_2025_"
DATASETS: tuple[str, ...] = (
    "SPE_2025_IRPF2023",
    "SPE_2025_COMB_2023",
    "SPE_2025_T2_GENERO",
    "SPE_2025_T3_RACA",
)

Chave = tuple[str, str, str, float, float, str, str]


@dataclass(frozen=True)
class Conferida:
    """Linha do CSV conferida no PDF: chave, valor publicado e onde ele está."""

    dataset_id: str
    variavel: str
    estatistica: str
    percentil_inf: float
    percentil_sup: float
    sexo: str
    outro_recorte: str  # "NA" = nulo no CSV
    valor: float  # valor publicado no PDF
    pagina: int  # página impressa = página do PDF
    onde: str  # tabela ou trecho da página
    variavel_ordenacao: str | None = None  # corrige a coluna do CSV; None = mantém a do pacote

    def chave(self) -> Chave:
        return (
            self.dataset_id,
            self.variavel,
            self.estatistica,
            self.percentil_inf,
            self.percentil_sup,
            self.sexo,
            self.outro_recorte,
        )

    @property
    def localizacao(self) -> str:
        return f"p. {self.pagina} ({self.onde})"

    def nota_da_correcao(self, no_csv: str) -> str | None:
        if self.variavel_ordenacao is None:
            return None
        return (
            f"variavel_ordenacao corrigida em relacao ao pacote: era '{no_csv}', o PDF ordena pela "
            f"renda total declarada sem transferencias patrimoniais ({self.variavel_ordenacao}; p. 5 e 12)"
        )

    @property
    def verificacao(self) -> str:
        return f"verificado: SPE 2025 p. {self.pagina} ({self.onde})"


def _irpf(variavel: str, estatistica: str, recorte: str, valor: float, pagina: int, onde: str) -> Conferida:
    return Conferida(
        "SPE_2025_IRPF2023", variavel, estatistica, 0, 100, "total", recorte, valor, pagina, onde
    )


def _comb(estatistica: str, sexo: str, recorte: str, valor: float, pagina: int, onde: str) -> Conferida:
    return Conferida(
        "SPE_2025_COMB_2023", "rendimento_anual", estatistica, 0, 100, sexo, recorte, valor, pagina, onde
    )


def _tabela2(centesimo: int, mulheres: float, homens: float) -> tuple[Conferida, ...]:
    return tuple(
        Conferida(
            "SPE_2025_T2_GENERO",
            "composicao_genero_centesimo",
            "participacao_pct",
            centesimo - 1,
            centesimo,
            sexo,
            f"centesimo_{centesimo}",
            valor,
            23,
            "Tabela 2",
        )
        for sexo, valor in (("feminino", mulheres), ("masculino", homens))
    )


def _tabela3(centesimo: int, branca: float, parda: float, preta: float) -> tuple[Conferida, ...]:
    return tuple(
        Conferida(
            "SPE_2025_T3_RACA",
            "composicao_raca_centesimo",
            "participacao_pct",
            centesimo - 1,
            centesimo,
            "total",
            f"raca_{raca}",
            valor,
            26,
            "Tabela 3",
        )
        for raca, valor in (("branca", branca), ("parda", parda), ("preta", preta))
    )


def _populacao_t3(raca: str, valor: float) -> Conferida:
    return Conferida(
        "SPE_2025_T3_RACA",
        "composicao_raca_populacao",
        "participacao_pct",
        0,
        100,
        "total",
        f"raca_{raca}",
        valor,
        26,
        "Tabela 3",
    )


S1, S21, S3, S52 = "Seção 1, texto", "Seção 2.1, texto", "Seção 3, texto", "Seção 5.2, texto"
S53, S54 = "Seção 5.3, texto", "Seção 5.4, texto"
S2, S21F6 = "Seção 2, texto", "Seção 2.1, texto; Figura 6"
RB4 = "RB4"  # renda total declarada, excluídas as transferências patrimoniais (p. 5 e 12)


def _rb4(variavel: str, inf: float, recorte: str, valor: float, pagina: int, onde: str) -> Conferida:
    """Participação por centésimo cujo valor confere, mas cuja ordenação o CSV registra errada."""
    return Conferida(
        "SPE_2025_IRPF2023",
        variavel,
        "participacao_pct",
        inf,
        50 if inf == 0 else 100,
        "total",
        recorte,
        valor,
        pagina,
        onde,
        variavel_ordenacao=RB4,
    )


# Valores transcritos do PDF (sha256 acima). As 5 linhas `_rb4` têm o valor igual ao do PDF; o erro do
# CSV é só `variavel_ordenacao` ("renda_bruta_estimada_dirpf"), corrigida para RB4 na emissão.
CONFERIDAS: tuple[Conferida, ...] = (
    _irpf("quantidade_declarantes", "contagem", MARCA_NULO, 40_700_000, 4, S1),
    _irpf("razao_declarantes_pea", "participacao_pct", MARCA_NULO, 39.3, 4, S1),
    _irpf("populacao_adulta", "contagem", MARCA_NULO, 159_500_000, 20, S52),
    _irpf("renda_total_declarada", "media", MARCA_NULO, 135_500, 13, S3),
    _irpf("composicao_bens_e_direitos", "participacao_pct", "bens_financeiros", 50.2, 12, S21),
    _irpf("composicao_bens_e_direitos", "participacao_pct", "imoveis", 36.7, 12, S21),
    _irpf("composicao_bens_e_direitos", "participacao_pct", "outros_bens_direitos", 6.7, 12, S21),
    _irpf("composicao_bens_e_direitos", "participacao_pct", "bens_moveis", 6.4, 12, S21),
    _comb("media", "total", "populacao_geral", 39_100, 26, S54),
    _comb("mediana", "total", "populacao_geral", 18_000, 27, S54),
    _comb("mediana", "masculino", MARCA_NULO, 23_700, 24, S53),
    _comb("mediana", "feminino", MARCA_NULO, 17_100, 24, S53),
    _comb("media", "total", "raca_branca", 54_800, 26, S54),
    _comb("mediana", "total", "raca_branca", 24_000, 27, S54),
    _comb("media", "total", "raca_preta", 26_600, 26, S54),
    _comb("media", "total", "raca_parda", 26_200, 26, S54),
    _comb("mediana", "total", "raca_parda", 17_100, 27, S54),
    _comb("media", "total", "raca_indigena", 24_400, 26, S54),
    _rb4("participacao_renda_total", 0, MARCA_NULO, 14.1, 6, S2),
    _rb4("participacao_renda_total", 90, MARCA_NULO, 52.0, 6, S2),
    _rb4("participacao_riqueza_declarada", 90, "ordenado_por_renda", 64.2, 12, S21F6),
    _rb4("participacao_riqueza_declarada", 95, "ordenado_por_renda", 54.7, 12, S21F6),
    _rb4("participacao_riqueza_declarada", 99, "ordenado_por_renda", 37.3, 12, S21F6),
    *_tabela2(96, 41.4, 58.6),
    *_tabela2(97, 34.3, 65.7),
    *_tabela2(98, 35.0, 65.0),
    *_tabela2(99, 36.8, 63.2),
    *_tabela2(100, 19.7, 80.3),
    *_tabela3(10, 44.7, 38.8, 15.7),
    *_tabela3(30, 32.0, 54.5, 12.2),
    *_tabela3(50, 38.0, 48.1, 12.2),
    *_tabela3(80, 53.1, 37.2, 8.4),
    *_tabela3(90, 61.8, 28.1, 8.1),
    *_tabela3(98, 75.1, 20.2, 4.1),
    *_tabela3(99, 79.8, 16.0, 2.3),
    *_tabela3(100, 78.6, 15.8, 3.1),
    _populacao_t3("branca", 43.9),
    _populacao_t3("parda", 44.0),
)


def _texto(v: Any) -> str:
    return MARCA_NULO if v is None or (isinstance(v, float) and pd.isna(v)) else str(v)


def chave_da_linha(r: Mapping[Any, Any]) -> Chave:
    """Chave de uma linha normalizada (tipos de staging), no formato de `Conferida.chave`."""
    return (
        str(r["dataset_id"]),
        str(r["variavel"]),
        str(r["estatistica"]),
        float(r["percentil_inf"]),
        float(r["percentil_sup"]),
        _texto(r["sexo"]),
        _texto(r["outro_recorte"]),
    )


def conferir_pdf(pdf: Path, sha_esperado: str) -> None:
    obtido = sha256_arquivo(pdf)
    if obtido != sha_esperado:
        raise LayoutInesperado(
            f"{pdf.name}: sha256 {obtido} difere do PDF conferido ({sha_esperado}); "
            "o documento mudou, reconferir as linhas de docs/verificacoes/spe_2025.md"
        )


def selecionar(tabela: pd.DataFrame, conferidas: Sequence[Conferida]) -> pd.DataFrame:
    """Linhas da tabela SPE (normalizada) cujas chaves estão em `conferidas`, com página e verificação."""
    spe = tabela.reset_index(drop=True)
    chaves = [chave_da_linha(r) for r in spe.to_dict("records")]
    repetidas = sorted({c for c in chaves if chaves.count(c) > 1})
    if repetidas:
        raise LayoutInesperado(f"chaves SPE repetidas no CSV: {repetidas}")
    posicao = {c: i for i, c in enumerate(chaves)}
    valores = spe["valor"].tolist()
    indices: list[int] = []
    for c in conferidas:
        i = posicao.get(c.chave())
        if i is None:
            raise LayoutInesperado(f"linha conferida ausente do CSV: {c.chave()}")
        no_csv = float(valores[i])
        if no_csv != c.valor:
            raise LayoutInesperado(
                f"{c.chave()}: valor no CSV {no_csv} difere do conferido no PDF {c.valor} ({c.localizacao})"
            )
        indices.append(i)
    saida = spe.loc[indices].reset_index(drop=True)
    saida["localizacao"] = [c.localizacao for c in conferidas]
    saida[COLUNA_VERIFICACAO] = [c.verificacao for c in conferidas]
    for k, c in enumerate(conferidas):
        if c.variavel_ordenacao is None:
            continue
        nota = c.nota_da_correcao(str(saida.at[k, "variavel_ordenacao"]))
        antiga = saida.at[k, "notas"]
        saida.at[k, "notas"] = nota if _texto(antiga) == MARCA_NULO else f"{_texto(antiga)}; {nota}"
        saida.at[k, "variavel_ordenacao"] = c.variavel_ordenacao
    emitidas = set(indices)
    fora = [c for i, c in enumerate(chaves) if i not in emitidas]
    evento("spe_2025_fora_da_lista", linhas=len(fora), chaves=[list(c) for c in fora])
    return saida


def extrair_de(
    pdf: Path,
    csv_pdf: Path,
    staging_dir: Path,
    conferidas: Sequence[Conferida] = CONFERIDAS,
    sha_esperado: str = SHA256_PDF,
) -> list[str]:
    conferir_pdf(pdf, sha_esperado)
    texto = ler_csv_distribuicao(csv_pdf, com_verificacao=True)
    spe = normalizar_distribuicao(texto[texto["dataset_id"].str.startswith(PREFIXO_DATASET)])
    saida = selecionar(spe, conferidas)
    nome = gravar_distribuicao(saida, staging_dir, ID)
    evento("tabela_gravada", fonte=ID, tabela=nome, linhas=len(saida))
    return [nome]


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:
    return extrair_de(raw_dir / ARQUIVO.nome, raiz_repositorio() / CSV_PDF, staging_dir)


FONTE = Fonte(id=ID, arquivos=(ARQUIVO,), extrair=extrair, datasets=DATASETS)
