# Verificação — `pip_100bin` (WB_PIP_PERCENTILES_2021PPP)

- URL: https://datacatalogfiles.worldbank.org/ddh-published/0063646/DR0090357/world_100bin.csv
- Baixado em 2026-12-01T17:21:12Z, 25 998 833 bytes, sha256 `6d35e14b8cbbb3effe53d52127d874d593eb0960810841368a9f6e83ce3943d1`.
- `fonte_id` em `fontes.csv`: `WB_PIP_PCT`.

## Âncoras validadas antes de ler (`ler_pip`)

- Colunas, nesta ordem: country_code, year, reporting_level, welfare_type, percentile, avg_welfare, pop_share, welfare_share, quantile, pop.
- Só BRA e USA são lidos (como em `ingest.py`); nas linhas deles:
  - `reporting_level` = `national`, senão `LayoutInesperado`;
  - um único `welfare_type` por país-ano (hoje: `income` nos dois);
  - percentis 1..100, uma vez cada, por país-ano;
  - `quantile` vazio só no percentile 100 (sem limite superior; fica fora, contado no evento `pip_lido`).
- No arquivo de 2026-12-01: 102 pares país-ano (BRA 40, USA 62), 10 098 linhas, 102 P100 fora.

## Aceitação (GD)

Saída comparada com `distribuicoes.csv`: 10 098 linhas dos dois lados, mesmas chaves, as 24 colunas iguais. Nenhuma divergência.

Observação: como em `ingest.py`, `faixa_idade` e `sexo` ficam `NA` (as outras fontes usam `total`).
