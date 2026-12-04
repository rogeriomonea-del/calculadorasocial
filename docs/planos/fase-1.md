# Fase 1 — Pipeline de dados (`data/`)

**Objetivo:** CLI `calc-data` (fetch, extract, validate, build) que transforma as fontes oficiais num release Parquet versionado e validado.

**Especificação:** `PROMPT_CLAUDE_CODE.md` seções 3 e 4; decisões do Portão 0 em `docs/PLANO.md` seção 6.

**Stack:** Python 3.12, uv, Typer, httpx, openpyxl, xlrd, DuckDB, pyarrow, pytest, hypothesis, ruff, mypy.

## Restrições globais

- Os arquivos da raiz (`distribuicoes.csv`, `distribuicoes_extraidas_pdf.csv`, `fontes.csv`, `ingest.py`, `CORRECOES.md`) são a fonte da verdade inicial: **não editar nem mover**.
- Só `estatistica = limite_superior` posiciona; as linhas RFB `centil_rfb_100/110/120` são máximo do grupo, nunca corte.
- Linhas do CSV de PDF só entram se `verificacao` começar com `verificado`, ou depois de conferidas na fonte primária e registradas em `docs/VERIFICACOES.md`.
- Toda tabela do release carrega `dataset_id, ano_ref, fonte, url, localizacao`.
- Cabeçalho esperado é validado antes de ler qualquer planilha; layout diferente levanta `LayoutInesperado`, nunca lê em silêncio.
- Divergência entre fonte e pacote: parar e relatar os dois valores.
- Teste antes da implementação. Testes não acessam a rede: usam fixtures pequenas em `data/tests/fixtures/`.
- `data/raw/` e `data/staging/` são gitignored; `data/raw/manifest.json` e `data/release/` são versionados.

## Estrutura

```
data/
  pyproject.toml            # pacote calc-data; script calc-data = calc_data.cli:app
  calc_data/
    cli.py                  # Typer: fetch, extract, validate, build
    paths.py                # raiz de dados (env CALC_DATA_DIR, padrão = data/), raiz do repositório
    log.py                  # logging estruturado (uma linha JSON por evento, em stderr)
    schema.py               # COLUNAS_DISTRIBUICAO, schema pyarrow, leitura/escrita de staging
    fetch.py                # download com retry/backoff/timeout e manifest
    registry.py             # descoberta automática de calc_data/sources/*.py
    erros.py                # LayoutInesperado, FonteIndisponivel
    validate.py             # checagens genéricas + testes-ouro + checagens das fontes
    ouro.py                 # os 13 casos-ouro como dados
    build.py                # release/<AAAA-MM-DD>/, manifest.json, ACTIVE
    sources/                # um módulo por fonte; adicionar fonte = adicionar arquivo
  tests/
```

## Contrato de uma fonte (`calc_data/sources/<id>.py`)

Cada módulo expõe `FONTE: Fonte`.

```python
@dataclass(frozen=True)
class Arquivo:
    nome: str            # nome em data/raw/, ex. "rfb_centis_br_ac2024.xlsx"
    url: str
    fonte_id: str        # id em fontes.csv, ex. "RFB_CENTIS_BR_AC2024"
    grande: bool = False # True = baixar em streaming para disco

@dataclass(frozen=True)
class Falha:
    checagem: str        # ex. "limiares_nao_decrescentes"
    chave: str           # série ou tabela afetada
    detalhe: str

@dataclass(frozen=True)
class Fonte:
    id: str                                              # = nome do módulo
    arquivos: tuple[Arquivo, ...]
    extrair: Callable[[Path, Path], list[str]]           # (raw_dir, staging_dir) -> nomes das tabelas gravadas
    validar: Callable[[Path], list[Falha]] | None = None # (dir com as tabelas) -> falhas específicas da fonte
    datasets: tuple[str, ...] = ()                       # dataset_ids de distribuicoes que a fonte produz
```

`datasets` declara os `dataset_id` que a fonte grava em `distribuicoes/<id>.parquet`. Dois efeitos:

- `base_pacote` exclui da sua saída todo `dataset_id` declarado em `datasets` por qualquer outra fonte registrada; a fonte real substitui o andaime sem editar `base_pacote`.
- o `validate` roda a checagem `datasets_declarados`: cada `staging/distribuicoes/<fonte>.parquet` só contém `dataset_id` declarados por aquela fonte (`base_pacote` é isenta).

Tabelas em staging e no release (Parquet):

| Tabela | Quem grava | Conteúdo |
|---|---|---|
| `distribuicoes/<fonte>.parquet` | várias fontes | as 24 colunas do pacote + `verificacao`; `valor`, `percentil_inf`, `percentil_sup` como float64 (NA → nulo), `ano_ref` int |
| tabelas auxiliares `<nome>.parquet` | uma fonte cada | schema próprio, sempre com as 5 colunas de rastreabilidade |
| `malhas/*.geojson` | fonte de malhas | geometrias simplificadas |

`build` concatena `distribuicoes/*.parquet` em `distribuicoes.parquet` e copia as demais.

## Comandos

- `calc-data fetch [--fonte ID]...`: baixa os `arquivos` de cada fonte para `raw/`; grava `raw/manifest.json` (`{nome: {url, fonte_id, sha256, bytes, baixado_em}}`); 4 tentativas com backoff exponencial, timeout de conexão 30 s; arquivo já presente com o mesmo `sha256` do manifest não é baixado de novo (use `--forcar`). Uma fonte que falha é registrada em `raw/falhas.json` e o comando segue; sai com código 0 se ao menos uma fonte foi baixada e imprime o resumo.
- `calc-data extract [--fonte ID]...`: roda `extrair` de cada fonte cujos arquivos estão no manifest; fontes com download falho são puladas e listadas. Idempotente: regrava as tabelas da fonte.
- `calc-data validate [--dir CAMINHO]`: valida `staging/` (padrão) ou um release. Sai com código 1 se houver qualquer falha e imprime uma linha por falha.
- `calc-data build [--data AAAA-MM-DD]`: roda `validate` em staging; se passar, grava `release/<data>/`, `manifest.json` (`versao`, `gerado_em`, `tabelas: {nome: {sha256, linhas}}`, `linhas_por_dataset_id`, `fontes: {arquivo: {url, sha256, baixado_em}}`) e só então reescreve `release/ACTIVE` com a data. Se `validate` falhar, não toca em `ACTIVE`.

## Checagens genéricas do `validate` (sobre `distribuicoes`)

`validate.validar_tabela` roda, nesta ordem, sobre a tabela de distribuições (staging ou release):

1. `chave_unica`: `(dataset_id, pais, recorte_geo, ano_ref, variavel, estatistica, faixa_idade, sexo, outro_recorte, percentil_inf, percentil_sup)` sem duplicata (nulos na chave contam como valor).
2. `limiares_nao_decrescentes`: por série `(dataset_id, pais, recorte_geo, ano_ref, variavel, faixa_idade, sexo)` de `limite_superior`, excluídas as linhas `centil_rfb_100/110/120`, o valor não decresce com `percentil_sup`. Empate é permitido (decisão D4).
3. `valor_preenchido`: nenhum `valor` nulo em `limite_superior`, `contagem`, `soma`, `media`.
4. `contagens_rfb`, sobre as linhas `contagem` de dataset `RFB_*`:
   - a variável de contagem é sempre `contribuintes`; outra variável falha;
   - em cada série, a soma dos centis 101–110 = centil 100 e a dos 111–120 = centil 110 (centil ausente falha);
   - nos rankings nacionais AC2024 (`RFB_CENTIS_AC2024_<conceito>`) estão presentes exatamente os 11 conceitos (RTB, RB1..RB10), e a soma dos centis 1–100 é igual entre eles.
5. `moeda_ano_coerentes`: dentro de um `dataset_id`, `limite_superior` tem uma única moeda; `base_preco` que cita ano cita o `ano_ref` (exceto bases constantes declaradas: Census `constante_2025_C-CPI-U`, PIP `PPP_2021`).
6. `testes_ouro`: os 13 casos de `ouro.py`, comparação numérica exata, cada um casando com exatamente uma linha.
7. `rastreabilidade`: `dataset_id`, `ano_ref`, `orgao`, `url`, `localizacao` nunca nulos.
8. `vocabulario_sexo`: `sexo` ∈ {`total`, `masculino`, `feminino`, `nao_declarado`} ou nulo (ver "Vocabulários").

`validate.validar_diretorio` acrescenta:

- `datasets_declarados`: cada `distribuicoes/<fonte>.parquet` de staging só tem `dataset_id` declarados em `Fonte.datasets` da fonte (o andaime `base_pacote`, arquivos de fontes não registradas e o `distribuicoes.parquet` único do release ficam de fora);
- o `validar` de cada fonte registrada. Artefato da fonte ausente do diretório é falha (`tabela_ausente`), não silêncio.

No `build`, antes de montar o release, `rastreabilidade_auxiliar` exige em toda tabela auxiliar (`*.parquet` fora de `distribuicoes/`) as colunas `dataset_id`, `ano_ref`, `fonte`, `url`, `localizacao`. Depois de montado, o release passa de novo por `validar_diretorio` antes de ser publicado.

## Vocabulários

- `sexo` ∈ {`total`, `masculino`, `feminino`, `nao_declarado`} em todo o release (`distribuicoes`
  e tabelas auxiliares como `benchmarks_irpf`); nulo só onde a fonte não tem o recorte (ex.: PIP,
  IPCA). Fora disso o `validate` falha (`vocabulario_sexo`).
- As faixas etárias **não são comparáveis entre fontes**; cada uma usa os cortes da sua publicação:
  PNADC `18-24`, `25-34`, ...; Grandes Números `19-30`, `31-40`, ...; SCF `<35`, `35-44`, ....
  Não cruze `faixa_idade` de fontes diferentes como se fosse o mesmo recorte.

## Tarefas

| # | Tarefa | Entregável testável |
|---|---|---|
| 1 | Esqueleto: pacote, CLI, `fetch`, `schema`, `registry`, `validate` genérico, `ouro`, `build`, CI | `pytest` verde; `calc-data --help`; fonte `base_pacote` que carrega os dois CSVs da raiz (PDF só `verificado*`) e passa no `validate` com os 13 ouros |
| 2 | Fontes do `ingest.py` com âncoras de cabeçalho: `rfb_centis_br`, `rfb_centis_uf`, `rfb_bens`, `sidra_7438`, `census_t6`, `pip_100bin` | saída reproduz `distribuicoes.csv` linha a linha (comparação numérica); Census resolve 2013/2017 (D7) |
| 3 | Conversões: `ipca` (SGS 433 mensal → índice encadeado e média anual), `ppc` (PA.NUS.PRVT.PP), `ptax` (SGS 3694), `sidra_7526` (validação cruzada da deflação) | tabelas `ipca_indice`, `conversoes`; teste: variação anual do índice reproduz as 9 taxas do pacote |
| 4 | `mundo_1000bin` → `mundo_cdf.parquet` (< 5 MB) | CDF global por ano monotônica, população conferida |
| 5 | `pnadc_2025`: limiares P1–P99 de renda domiciliar per capita e pessoal (`VD4052`) por faixa etária × sexo × UF e Brasil, com n da célula | P50 Brasil per capita bate com a SIDRA 7438 |
| 6 | `scf_2025`: percentis de patrimônio líquido e renda, geral e por idade (5 imputações, `WGT`) | bate com a Tabela A.2 |
| 7 | `grandes_numeros`, `malhas`, tabela `ufs` | médias por idade × sexo × UF; 27 UFs com código, sigla e nome |
| 8 | Conferência das linhas não verificadas usadas pelo produto (SPE) → `docs/VERIFICACOES.md` | cada linha promovida tem página e valor conferidos |
| 9 | Release: `fetch && extract && validate && build` de ponta a ponta | saída do `validate` e `manifest.json` |

A fonte `base_pacote` da tarefa 1 é andaime: deixa de fornecer um `dataset_id` assim que a fonte real da tarefa 2 o reproduz.
