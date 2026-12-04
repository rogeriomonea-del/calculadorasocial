# Verificação — fonte `conversoes`

Módulo: `data/calc_data/sources/conversoes.py`. Testes: `data/tests/test_conversoes.py` (fixtures em
`data/tests/fixtures/conversoes/`, recortes dos arquivos baixados abaixo).

Download: 2026-12-01 (17:28 UTC), via `calc-data fetch --fonte conversoes`.

| Arquivo em `raw/` | URL | bytes | sha256 |
|---|---|---|---|
| `bcb_sgs_433.json` | https://api.bcb.gov.br/dados/serie/bcdata.sgs.433/dados?formato=json | 20917 | `e70be485d0c0223220dbae585619cc9d57ade3dcb438d33e9448d284e88783d3` |
| `bcb_sgs_3694.json` | https://api.bcb.gov.br/dados/serie/bcdata.sgs.3694/dados?formato=json | 3301 | `b9aeb5622c075f8b221e9b47d5685aeb48dc33db0a70c139b5e2576a80c35e58` |
| `bcb_sgs_1_2025.json` | https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados?formato=json&dataInicial=01/01/2025&dataFinal=31/12/2025 | 9829 | `b785dec8c762496b6351ab6e72a42d6ea7ba8b47b8fbe94ad98242f4c352fcd9` |
| `wb_pa_nus_prvt_pp.json` | https://api.worldbank.org/v2/country/BRA;USA/indicator/PA.NUS.PRVT.PP?format=json&per_page=500 | 37394 | `f742371de2f5067e1bbfdbddc1aa18b36a5f5e957001f75b15d6b6e4c7bc8ca3` |

## 1. IPCA — SGS 433 (`ipca_indice`, `ipca_anual`)

- Série: variação mensal % do IPCA, 562 meses contíguos de 01/1980 a 10/2026 (âncoras: lista de
  itens com exatamente as chaves `data`/`valor`, data `01/mm/aaaa`, primeiro mês 01/1980, sem lacuna).
- Índice encadeado: `numero_indice[t] = numero_indice[t-1] × (1 + variacao_pct[t]/100)`,
  **base dez/1993 = 100** (coluna `base_indice`). Jan/1980 = 8,12e-09; dez/2025 = 7403,217.
- `ipca_anual.indice_medio` = média dos 12 índices mensais do ano. 2026 tem 10 meses:
  `completo = false`, `meses = 10`, `indice_medio` **nulo** (a média de 10 meses não é média
  anual e não pode ser usada como deflator do ano) e `variacao_dez_dez_pct` nula (não há dez/2026).
  O `validar` exige `completo` ⇔ 12 meses ⇔ `indice_medio` preenchido (`ipca_anual_incompleto`).

Teste de aceitação — variação dez/dez recalculada do índice × pacote (`distribuicoes.csv`,
dataset `BCB_SGS_433_IPCA`):

| Ano | Índice (dez/dez, %) | Arredondado | Pacote | Confere |
|---|---|---|---|---|
| 2017 | 2,947350 | 2,95 | 2,95 | sim |
| 2018 | 3,745482 | 3,75 | 3,75 | sim |
| 2019 | 4,306040 | 4,31 | 4,31 | sim |
| 2020 | 4,517342 | 4,52 | 4,52 | sim |
| 2021 | 10,061055 | 10,06 | 10,06 | sim |
| 2022 | 5,784842 | 5,78 | 5,78 | sim |
| 2023 | 4,621114 | 4,62 | 4,62 | sim |
| 2024 | 4,831296 | 4,83 | 4,83 | sim |
| 2025 | 4,264385 | 4,26 | 4,26 | sim |

Nenhuma divergência.

## 2. Câmbio — SGS 3694 (`cambio`)

- Nome oficial (página da série no SGS,
  https://www3.bcb.gov.br/sgspub/consultarvalores/consultarValoresSeries.do?method=consultarGraficoPorId&hdOidSeriesSelecionadas=3694 ,
  consultada em 2026-12-01): **"Taxa de câmbio - Livre - Dólar americano (venda) - Média de período - anual"**,
  unidade u.m.c./US$, periodicidade A (anual), início 31/12/1942, último valor 2025. Em inglês:
  "Exchange rate - Free - United States dollar (sale) - period average". A identificação é, portanto,
  pelo nome oficial e também pela conferência numérica abaixo.
- Série anual 1943–2025, anos contíguos (âncoras: data `01/01/aaaa`, sem lacuna).
- Valores esperados pela tarefa: 2024 = 5,3920 e 2025 = 5,5855 — conferem.
- Conferência obrigatória (também feita no `validar` da fonte, checagem `cambio_sgs1`): média dos
  252 valores diários da SGS 1 (dólar venda) de 02/01/2025 a 31/12/2025 = **5,5855**, igual à SGS 3694
  de 2025 (colunas `media_diaria_sgs1` e `dias_sgs1` da linha 2025).

Comparação com as linhas **não verificadas** `CONV_PTAX_BR` de `distribuicoes_extraidas_pdf.csv`
(valores do Gemini, atribuídos ao Ipeadata BM_ERV, serid=31924, que não foi consultado aqui):

| Ano | Gemini (CSV de PDF) | SGS 3694 | Diferença (Gemini − SGS) | Confere |
|---|---|---|---|---|
| 2019 | 3,9451 | 3,9461 | −0,0010 | não |
| 2020 | 5,1558 | 5,1578 | −0,0020 | não |
| 2021 | 5,3950 | 5,3956 | −0,0006 | não |
| 2022 | 5,1648 | 5,1655 | −0,0007 | não |
| 2023 | 4,9950 | 4,9953 | −0,0003 | não |
| 2024 | 5,3895 | 5,3920 | −0,0025 | não |
| 2025 | 5,5879 | 5,5855 | +0,0024 | não |

**Divergência:** as 7 linhas `CONV_PTAX_BR` diferem da SGS 3694 na 3ª/4ª casa decimal. Para 2025, a
média diária da SGS 1 (5,5855) confirma a SGS 3694, não o valor do Gemini (5,5879). As linhas
`CONV_PTAX_BR` continuam não verificadas e fora do release; a tabela `cambio` usa a SGS 3694.

## 3. PPC — World Bank PA.NUS.PRVT.PP (`ppc`)

- Indicador: "PPP conversion factor, households and NPISHs Final consumption expenditure (LCU per
  international $)". Âncoras: resposta `[cabeçalho, linhas]`, `pages == 1`, `total == nº de linhas`,
  `indicator.id == PA.NUS.PRVT.PP` em toda linha, só BRA e USA.
- `lastupdated` do World Bank: **2026-11-11** (gravado na coluna `lastupdated`).
- 132 linhas (BRA e USA, 1960–2025). 64 sem valor na fonte (`value: null`; BRA antes de 1994, USA antes
  de 1990) ficam na tabela com `fator_ppc` nulo, não são descartadas.
- Valores esperados pela tarefa: BRA 2021 = 2,449863 (≈ 2,44986), BRA 2025 = 2,581490 (≈ 2,58149),
  USA = 1 em todos os anos com valor — conferem. BRA 2024 = 2,524497.

Comparação com as linhas **não verificadas** `CONV_PPP_ICP` de `distribuicoes_extraidas_pdf.csv`:

| País | Ano | Indicador | Gemini (CSV de PDF) | Fonte (WDI, lastupdated 2026-11-11) | Confere |
|---|---|---|---|---|---|
| BRA | 2025 | PA.NUS.PRVT.PP | 2,58 | 2,58149 | sim, a 2 casas |
| USA | 2025 | PA.NUS.PRVT.PP | 1,00 | 1 | sim |
| BRA | 2025 | PA.NUS.PPP | 2,55 | não consultado (indicador fora desta fonte) | não verificado |

As linhas `CONV_PPP_ICP` só têm 2 casas decimais; a tabela `ppc` usa o valor completo da fonte.
