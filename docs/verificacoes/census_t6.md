# Verificação — `census_t6` (CENSUS_P60_289_T6)

- URL: https://www2.census.gov/programs-surveys/demo/tables/p60/289/table6.xlsx
- Baixado em 2026-12-01T17:21:10Z, 28 931 bytes, sha256 `83cdac3db8ea364d490d2a6f219929cafb9e8bc638e45ad8a210d7bbbb1a6256`.
- A fixture `data/tests/fixtures/census_t6/census_t6.xlsx` é este arquivo inteiro.

## Âncoras validadas antes de ler (`ler_table6`)

- Abas: só `table6`.
- A2 = "Table 6. Selected Measures of Household Income Dispersion: 1967 to 2025" (espaços normalizados).
- A3 começa com "(Income in 2025 dollars".
- B7:K7 = "10th percentile" .. "50th percentile (median)" .. "90th percentile", "95th percentile".
- Os anos lidos cobrem exatamente 1967-2025 (59 anos, 1974 incluído).
- Linha com rótulo que começa por um ano, tem número em B e não casa com `ROTULO_ANO` (ano seguido de zero ou mais notas, ex.: `2013 4`, `1974 20, 21`): levanta `LayoutInesperado`.

## Quebras 2013 e 2017

Resolvidas por `base_pacote.resolver_quebras_census` (a mesma função, importada): ficam '2013 4' (nota 4) e '2017 3' (nota 3); as notas das linhas mantidas registram o valor da série antiga ('2013 5' e '2017'). Saem 20 linhas.

## Linha de 1974 (incluída, divergência deliberada do pacote)

A linha 61, rótulo `1974 20, 21` (duas notas de rodapé), não casava com o padrão de `ingest.py` (uma nota só); por isso 1974 não está em `distribuicoes.csv`. O dono do produto aprovou incluí-lo: `ROTULO_ANO` aceita várias notas e as 10 linhas de 1974 (P10 = 16030, P50 = 61760, P95 = 168800) saem com as mesmas convenções das demais linhas com nota (`outro_recorte = serie_com_nota_quebra`, nota de rodapé em `notas`, `localizacao` com o rótulo da linha). A exclusão conhecida (`LINHAS_IGNORADAS`) foi removida.

## Aceitação (GD)

Saída comparada com `distribuicoes.csv` como `base_pacote` o carrega (já sem as 20 linhas antigas): 590 linhas na saída contra 580 no pacote; as 580 em comum têm as mesmas chaves e as 24 colunas iguais. As 10 linhas a mais são exatamente as de 1974, divergência deliberada; o teste de paridade aceita só elas. Nenhuma outra divergência.
