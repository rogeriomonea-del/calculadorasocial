# Verificação — `sidra_7438` (IBGE_SIDRA_7438)

- URL: https://apisidra.ibge.gov.br/values/t/7438/n1/all/n3/all/v/10769/p/all/c1019/all
- Baixado em 2026-12-01T17:21:09Z, 2 113 013 bytes, sha256 `f06a54c2ea135cc901b4f2e51db994f5ea7f414baa3754ca463c13edabcdab74`.

## Âncoras validadas antes de ler (`ler_sidra`)

- Cabeçalho `sid[0]` igual, campo a campo, a `CAMPOS_SIDRA` (NC, NN, MC, MN, V, D1C..D4N).
- Variável única `10769`; unidade única `Reais`.
- Categorias da c1019 = `Total` + P5, P10, P20..P90, P95, P99.
- 28 recortes (Brasil + 27 UFs); anos 2012-2025; 5 096 linhas = 28 × 14 × 13, sem repetição.
- As 392 linhas `Total` vêm com `...` e ficam fora (como em `ingest.py`); percentil sem valor também fica fora, com cada chave registrada no evento `sidra_linhas_fora` (no arquivo de 2026-12-01: nenhum).

## Aceitação (GD)

Saída comparada com `distribuicoes.csv` (dataset IBGE_SIDRA_7438): 4 704 linhas dos dois lados, mesmas chaves, as 24 colunas iguais (valores numericamente, textos exatamente). Nenhuma divergência.
