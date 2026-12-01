# Verificação — `sidra_7526` (IBGE_SIDRA_7526, tabela auxiliar)

- URL: https://apisidra.ibge.gov.br/values/t/7526/n1/all/n3/all/v/10838/p/all/c1019/all
- Baixado em 2026-12-01T17:21:12Z, 2 154 602 bytes, sha256 `6a175880068137d5dd90c89f9faeeefbe28c3eb173185d9b15147b30a5b8162d`.

## Conteúdo

Variável 10838: "Limites superiores das classes de percentual das pessoas em ordem crescente de rendimento domiciliar per capita, a preços médios do último ano". O último ano da série é 2025, portanto os valores estão em R$ a preços médios de 2025.

Tabela `sidra_7526.parquet`: `dataset_id, ano_ref, fonte, url, localizacao, recorte_geo, ano, percentil, valor, moeda, base_preco` (`ano_ref` = `ano`; `fonte` = `IBGE_SIDRA_7526`, o id em `fontes.csv`; `moeda` = `BRL`; `base_preco` = `precos_medios_2025`, com o ano tirado do maior período da tabela e ancorado em 2025: outro ano levanta `LayoutInesperado`). 4 704 linhas.

## Âncoras

As mesmas da 7438 (`sidra_7438.ler_sidra`), com a variável `10838`: cabeçalho, unidade `Reais`, categorias Total + P5..P99, 28 recortes, anos 2012-2025, 5 096 linhas.

## Validação cruzada (`validar`)

Em 2025, `sidra_7526` == IBGE_SIDRA_7438 em todos os 28 recortes × 12 percentis (336 pares). Sem `sidra_7526.parquet` a validação devolve a falha `tabela_ausente`; sem a 7438 nas distribuições, também falha (`tabela_ausente`), em vez de pular. Resultado em 2026-12-01: 0 falhas.

## Divergência com `fontes.csv`

`fontes.csv` descreve IBGE_SIDRA_7526 como "Limites superiores de percentil do rendimento das pessoas" (renda pessoal), URL `https://apisidra.ibge.gov.br/values/t/7526/n1/all/v/all/p/all`. Os metadados da API (D2N/D4N) para a variável 10838 dizem renda domiciliar per capita a preços médios do último ano. `fontes.csv` não foi editado.
