# Verificação — `census_t6` (CENSUS_P60_289_T6)

- URL: https://www2.census.gov/programs-surveys/demo/tables/p60/289/table6.xlsx
- Baixado em 2026-12-01T17:21:10Z, 28 931 bytes, sha256 `83cdac3db8ea364d490d2a6f219929cafb9e8bc638e45ad8a210d7bbbb1a6256`.
- A fixture `data/tests/fixtures/census_t6/census_t6.xlsx` é este arquivo inteiro.

## Âncoras validadas antes de ler (`ler_table6`)

- Abas: só `table6`.
- A2 = "Table 6. Selected Measures of Household Income Dispersion: 1967 to 2025" (espaços normalizados).
- A3 começa com "(Income in 2025 dollars".
- B7:K7 = "10th percentile" .. "50th percentile (median)" .. "90th percentile", "95th percentile".
- Os anos lidos (mais os ignorados de propósito) cobrem exatamente 1967-2025.
- Linha com rótulo que começa por um ano, tem número em B e não casa com o padrão de `ingest.py`: levanta `LayoutInesperado`, salvo as listadas em `LINHAS_IGNORADAS`.

## Quebras 2013 e 2017

Resolvidas por `base_pacote.resolver_quebras_census` (a mesma função, importada): ficam '2013 4' (nota 4) e '2017 3' (nota 3); as notas das linhas mantidas registram o valor da série antiga ('2013 5' e '2017'). Saem 20 linhas.

## Linha de 1974 (para revisão)

A linha 61, rótulo `1974 20, 21` (duas notas de rodapé), não casa com o padrão `^(\d{4})(?:\s*\(?\d+\)?)?$` de `ingest.py`; por isso 1974 não está no pacote. O porte mantém a lógica: a linha fica fora, registrada no evento `census_linha_ignorada`. Para incluir 1974 é preciso decidir e atualizar o pacote: são 10 linhas (P10 = 16030 … P95 = 168800).

## Aceitação (GD)

Saída comparada com `distribuicoes.csv` como `base_pacote` o carrega (já sem as 20 linhas antigas): 580 linhas dos dois lados, mesmas chaves, as 24 colunas iguais. Nenhuma divergência.
