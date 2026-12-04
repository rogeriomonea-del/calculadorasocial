# Verificação — fonte `mundo_1000bin`

Arquivo: `GlobalDist1000bins_1990_2026_20260922_2021_01_02_PROD.csv` (World Bank, DDH 0064304),
808.977.691 bytes, sha256 `ae81b63759af928b9ccc391ccddf8fb757a69fd9077a61ef77a56d6280f07e7b`, baixado em
2026-12-01. Tipos de estimativa: `pip-grp` WLD do PIP, `version=20260922_2021_01_02_PROD`
(sha256 `ca1acc5e…7af235`, 13.045 bytes).

## Layout conferido

- Cabeçalho exato `year,code,region_name,region_code,quantile,welf,pop,pipvintage`, linhas CRLF;
  `region_name` vem entre aspas quando tem vírgula (ex.: MEA).
- 8.066.000 linhas = 218 países × 37 anos (1990–2026) × 1000 quantis; todo país-ano tem 1..1000 uma vez.
- `welf` ≥ 0 e `pop` > 0 em todas as linhas; nenhum nulo; `pipvintage` único `20260922_2021_01_02_PROD`.
- Dentro de um país-ano, `pop` é igual nos 1000 bins a menos de 4,4e-10 (relativo), e `welf` só
  decresce com `quantile` por ruído de ponto flutuante (maior queda 9,9e-14; 477 país-anos). Por isso
  a ordenação usa `welf` e o limiar aceita tolerância relativa de 1e-9 na população acumulada.

## Unidade de `pop`: milhões

| Ano | Σ pop no CSV | `reporting_pop` do PIP (WLD) |
|---|---|---|
| 1990 | 5.299,246757 | 5.299.246.757 |
| 2019 | 7.778,008621 | 7.778.008.621 |
| 2024 | 8.141,808945 | 8.141.808.945 |
| 2026 | 8.280,214874 | 8.280.214.874 |

A extração confere todos os anos (CSV × 1e6 = PIP, tolerância relativa 1e-6) e falha se divergirem.
A população mundial cresce em todo ano; 1990 ≈ 5,3 bi e 2024 ≈ 8,1 bi, como esperado.

## Projeção / nowcast

O CSV não marca isso (uma única `pipvintage`). O `estimate_type` do agregado mundial no `pip-grp`
da mesma versão marca:

- `nowcast`: 2025, 2026
- `projection`: **2019** (inesperado; é o que o PIP publica para WLD nessa versão)
- `actual`: os demais anos de 1990 a 2026

`mundo_cdf` grava `tipo_estimativa` (texto do PIP) e `projecao = tipo_estimativa != 'actual'`.
A marcação é do agregado mundial, por ano; não foi aplicada a `mundo_paises` (o tipo de estimativa
de cada país-ano exigiria outra consulta ao PIP).

## O que é cada valor

`welf` é a média do bin de 0,1% da população do país.

### `mundo_cdf`: o limiar (quantil) em p

O gerador escolhe, para cada p, o **menor `welf` de bin nacional cuja população acumulada (ordenada
por `welf`) é ≥ p%** da população mundial. Esse valor é o quantil em p da distribuição mundial dos
bins nacionais: ao menos p% da população tem `welf` ≤ valor, e menos de p% tem `welf` < valor.
Conferência direta no CSV bruto, 2024 (`projecao = false`), somando `pop` de todos os bins de todos os
países:

| p | valor em `mundo_cdf` | população com `welf` ≤ valor | com `welf` < valor |
|---|---|---|---|
| 50 | 9,2028 | 50,0002% | 49,9824% |
| 90 | 54,0229 | 90,0008% | 89,9997% |
| 99 | 162,7117 | 99,0002% | 98,9996% |

Logo o valor **é** o limiar em p, e posicioná-lo no "meio do bin" (`p − 0,05`), como a API chegou a
fazer, introduzia um viés de −0,05 p.p.; o deslocamento foi revertido. A resolução é a da fonte: os
limiares mundiais estão em passos de 0,1 ponto percentual, e cada limiar é a média de um bin nacional
de 0,1% (não um limite exato de bin). Por isso:

- `mundo_cdf.estatistica = "limite_superior"` (antes `"media_do_bin"`), com a coluna `resolucao`
  (texto constante) explicando a resolução; o `validar` exige as duas;
- o carregador da API não lê `estatistica` de `mundo_cdf`, e o percentil entra como está.

### `mundo_paises`: média do bin nacional que cruza o percentil

Os valores nacionais são o `welf` do bin que cruza o percentil do país, logo ficam **abaixo** do limite
superior do percentil (que está entre a média desse bin e a do seguinte). Por isso:

- em `mundo_paises` as colunas são `media_bin_p10`, `media_bin_p25`, `media_bin_p50`,
  `media_bin_p75`, `media_bin_p90`, `media_bin_p99` (antes `p10`...`p99`);
- as duas tabelas trazem `moeda = "USD_PPP2021"`, `base_preco = "PPP_2021"`,
  `unidade = "por_pessoa_por_dia"` (de `valor`, `media` e `media_bin_p*`) e
  `unidade_pop = "milhoes"` (de `pop_total` e `pop`). O `validar` exige essas colunas com esses
  valores (checagem `mundo_colunas`).

Distância entre a média do bin nacional e a média do bin seguinte em 2024 (218 países), que limita
por cima quanto o valor fica abaixo do limite superior:

| Percentil (bin) | Mediana | Máximo |
|---|---|---|
| p10 (100→101) | 0,36% | 2,98% (XKX) |
| p25 (250→251) | 0,18% | 0,64% (DJI) |
| p50 (500→501) | 0,14% | 1,87% (HUN) |
| p75 (750→751) | 0,19% | 0,91% (SWZ) |
| p90 (900→901) | 0,38% | 1,03% (GUY) |
| p99 (990→991) | 3,50% | 9,30% (BGR) |

No meio da distribuição a diferença é de décimos de ponto percentual. No topo (p99) ela passa de 2%:
o salto até o bin seguinte tem mediana de 3,5% e máximo de 9,3%.

## Conferência cruzada com `distribuicoes.csv` (WB_PIP_PERCENTILES_2021PPP, 100-bin)

São produtos diferentes do PIP. No 100-bin o valor é o limite superior do percentil 50; no 1000-bin
o valor aqui é o `welf` (média) do bin 500.

| País 2024 | `mundo_paises.media_bin_p50` (1000-bin) | P50 no pacote (100-bin) | Diferença |
|---|---|---|---|
| BRA | 16,885446686 | 16,91210522006588 | −0,026659 (−0,158%) |
| USA | 72,059307908 | 72,0654050448142 | −0,006097 (−0,0085%) |

No BRA o valor do 100-bin fica entre o bin 500 (16,8854) e o bin 501 (16,9401) do 1000-bin.
Referência: a mediana BRA 2024 que a API do PIP publica (`pip?country=BRA`) é 16,9079.

## Números globais de 2024 (`mundo_cdf`, `projecao = false`)

- Mediana global (p = 50,0): **US$ 9,2028/dia** (PPP 2021), população 8.141,8 milhões, 218 países.
- US$ 3/dia cai entre os percentis 10,1 (2,9951) e 10,2 (3,0124). A fração da população com
  `welf` < 3 calculada direto no CSV é 10,123%; o `headcount` do PIP para WLD 2024 na linha de
  US$ 3 é 0,1012. Os dois batem.

## Saídas

| Tabela | Linhas | Tamanho |
|---|---|---|
| `mundo_cdf.parquet` | 36.963 (37 anos × 999 percentis) | 369.002 bytes |
| `mundo_paises.parquet` | 8.066 (218 países × 37 anos) | 619.161 bytes |
