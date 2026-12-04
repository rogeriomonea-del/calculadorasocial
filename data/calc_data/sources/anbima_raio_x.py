"""ANBIMA, Raio X do Investidor Brasileiro, 8ª edição (dados de 2024) → `raio_x_investidor.parquet`.

Os números são transcritos do PDF (`anbima_raio_x_investidor_8_edicao.pdf`, 68 páginas; página impressa =
página do PDF) com a página e o trecho literal, na ordem em que o texto corrido o publica. Pesquisa
ANBIMA/Datafolha, população de 16 anos ou mais. Não há valor investido: é uma fração de pessoas.
"Investidor" = declara ter aplicação em poupança, fundos, títulos, ações, previdência, moedas digitais
ou estrangeiras (nota da p. 8). A edição NÃO traz "sem nenhum investimento" como um número único: traz
os perfis "Sem Reservas" (52%) e "Economiza e Não Investe" (12%), ambos sem aplicação em produto
financeiro; a soma (64%) não é publicada e não é gravada aqui. O trecho é conferido contra o texto do PDF
em `tests/test_anbima_raio_x.py` (via pdftotext, quando disponível).
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

from calc_data.fonte import Arquivo, Falha, Fonte
from calc_data.log import evento

ID = "anbima_raio_x"
TABELA = "raio_x_investidor"
DATASET = "ANBIMA_RAIO_X_8"
FONTE_ID = "ANBIMA_RAIO_X_8"
ANO_REF = 2024
URL = (
    "https://www.anbima.com.br/data/files/AB/A3/C2/A8/88C76910FCADB769B82BA2A8/"
    "Raio-X-do-Investidor-Brasileiro-8-edicao.pdf"
)
ARQUIVO = Arquivo("anbima_raio_x_investidor_8_edicao.pdf", URL, FONTE_ID)
UNIVERSO = "população de 16 anos ou mais (160,1 milhões de pessoas, p. 6); pesquisa ANBIMA/Datafolha, 2024"
PCT = "percentual_da_populacao_16_mais"
PESSOAS = "pessoas"
COLUNAS: tuple[str, ...] = (
    "dataset_id",
    "ano_ref",
    "fonte",
    "url",
    "localizacao",
    "indicador",
    "rotulo",
    "valor",
    "unidade",
    "aproximado",
    "pagina",
    "trecho",
    "universo",
    "notas",
)


@dataclass(frozen=True)
class Item:
    indicador: str
    rotulo: str
    valor: float
    unidade: str
    pagina: int
    trecho: str
    aproximado: bool = False
    nota: str = ""


ITENS: tuple[Item, ...] = (
    Item(
        "populacao_16_mais",
        "População de 16 anos ou mais entrevistada (censo)",
        160_100_000,
        PESSOAS,
        6,
        "representam 160,1 milhões de pessoas",
        True,
        "a página também diz 'pouco mais de 160 milhões de pessoas'",
    ),
    Item(
        "investe_pct",
        "Pessoas que investem em produtos financeiros",
        37,
        PCT,
        8,
        "a fatia de investidores e investidoras* detectada entre a população brasileira "
        "foi de 37%, a mesma de 2023",
    ),
    Item(
        "investe_pessoas",
        "Pessoas que investem em produtos financeiros",
        59_000_000,
        PESSOAS,
        8,
        "O percentual equivale a, aproximadamente, 59 milhões de pessoas",
        True,
        "valor aproximado como publicado ('cerca de 59 milhões' na p. 4)",
    ),
    Item(
        "so_poupanca_pct",
        "Perfil Caderneta: investimentos apenas na poupança",
        20,
        PCT,
        41,
        "O Perfil Caderneta reúne pessoas que têm investimentos apenas na poupança (20% da população)",
        False,
        "perfil definido pela pesquisa; também na p. 4",
    ),
    Item(
        "perfil_diversifica_pct",
        "Perfil Diversifica: mais de um produto financeiro",
        17,
        PCT,
        41,
        "o Perfil Diversifica engloba investidores que utilizam mais de um produto financeiro "
        "para alocar seu dinheiro (17% dos brasileiros e brasileiras)",
    ),
    Item(
        "perfil_economiza_nao_investe_pct",
        "Perfil Economiza e Não Investe",
        12,
        PCT,
        41,
        "o Perfil Economiza e Não Investe, conforme o próprio nome sugere, faz economias, "
        "mas não aplica o dinheiro em produtos de investimentos (12%)",
        False,
        "não investe em produto financeiro",
    ),
    Item(
        "perfil_sem_reservas_pct",
        "Perfil Sem Reservas",
        52,
        PCT,
        41,
        "o Perfil Sem Reservas reúne indivíduos que não economizam e não investem (52%)",
        False,
        "não investe em produto financeiro",
    ),
)


def raio_x() -> pd.DataFrame:
    linhas = [
        {
            "dataset_id": DATASET,
            "ano_ref": ANO_REF,
            "fonte": FONTE_ID,
            "url": URL,
            "localizacao": f"p. {i.pagina}",
            "indicador": i.indicador,
            "rotulo": i.rotulo,
            "valor": float(i.valor),
            "unidade": i.unidade,
            "aproximado": i.aproximado,
            "pagina": i.pagina,
            "trecho": i.trecho,
            "universo": UNIVERSO,
            "notas": i.nota or None,
        }
        for i in ITENS
    ]
    return pd.DataFrame(linhas, columns=list(COLUNAS))


def extrair(raw_dir: Path, staging_dir: Path) -> list[str]:  # raw_dir: o PDF é a fonte das transcrições
    t = raio_x()
    staging_dir.mkdir(parents=True, exist_ok=True)
    pq.write_table(pa.Table.from_pandas(t, preserve_index=False), staging_dir / f"{TABELA}.parquet")
    evento("tabela_gravada", fonte=ID, tabela=TABELA, linhas=len(t))
    return [TABELA]


def validar_tabela(t: pd.DataFrame) -> list[Falha]:
    falhas = []
    if t["trecho"].isna().any() or t["pagina"].isna().any():
        falhas.append(Falha("raio_x_trecho", TABELA, "linha sem página ou trecho"))
    pct = t[t["unidade"] == PCT]
    if ((pct["valor"] <= 0) | (pct["valor"] > 100)).any():
        falhas.append(Falha("raio_x_pct", TABELA, "percentual fora de (0, 100]"))
    por = t.set_index("indicador")["valor"]
    if abs(por["investe_pessoas"] / por["populacao_16_mais"] * 100 - por["investe_pct"]) > 1:
        falhas.append(
            Falha("raio_x_coerencia", TABELA, "59 milhões / 160,1 milhões difere de 37% em mais de 1 ponto")
        )
    return falhas


def validar(diretorio: Path) -> list[Falha]:
    caminho = diretorio / f"{TABELA}.parquet"
    if not caminho.exists():
        return [Falha("tabela_ausente", TABELA, f"{caminho} não existe (rode extract de {ID})")]
    return validar_tabela(pq.read_table(caminho).to_pandas())


FONTE = Fonte(id=ID, arquivos=(ARQUIVO,), extrair=extrair, validar=validar)
