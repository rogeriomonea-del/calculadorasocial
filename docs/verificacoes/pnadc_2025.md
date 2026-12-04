# Verificação: `pnadc_2025` (PNAD Contínua anual 2025, 1ª visita)

Arquivos (conferidos na listagem do FTP do IBGE em 2026-12-01):

- `Visita/Visita_1/Dados/PNADC_2025_visita1_20260923.zip` (189.290.721 bytes; membro único `PNADC_2025_visita1.txt`, 408.364 registros de 3.699 posições + CRLF)
- `Visita/Visita_1/Documentacao/input_PNADC_2025_visita1_20260923.txt` (484 campos)
- `Visita/Visita_1/Documentacao/dicionario_PNADC_microdados_2025_visita1_20260923.xls`
- `Visita/Documentacao_Geral/deflator_PNADC_2025.xls` (aba `deflator`; colunas `ano, trim, uf, CO1, CO1e, CO2, CO2e, CO3`)

Posições usadas (lidas do INPUT, não fixadas no código): `UF` @6/2, `V2005` @92/2, `V2007` @94/1, `V2009` @103/3, `V1032` @58/15, `VD4052` @624/8, `VD5008` @674/8.

## Passo 1: qual variável reproduz a SIDRA 7438

Universo: moradores com `V2005` fora de 17, 18, 19 (pensionista, empregado doméstico, parente do empregado doméstico): 408.243 registros; os 121 excluídos são exatamente os que têm as quatro VD5xxx em branco. Percentil ponderado por `V1032`: o menor valor cujo peso acumulado é ≥ p% do total.

| variável | deflator | P5 | P10 | P20 | P30 | P40 | P50 | P60 | P70 | P80 | P90 | P95 | P99 | SP P50 | máx. \|dif\| |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **SIDRA 7438** | preços médios do ano | 299 | 451 | 694 | 906 | 1154 | 1490 | 1697 | 2158 | 2958 | 4609 | 6900 | 15214 | 1797 | |
| VD5002 | nominal | 267 | 424 | 667 | 900 | 1150 | 1500 | 1706 | 2200 | 3000 | 4750 | 7095 | 16000 | 1833 | 10,70% |
| VD5002 | CO1 | 266,05 | 422,96 | 668,80 | 897,05 | 1150,87 | 1491,63 | 1713,49 | 2206,92 | 2998,45 | 4737,76 | 7128,96 | 15946,49 | 1833,16 | 11,02% |
| VD5002 | CO1e | 266,65 | 424,73 | 670,86 | 900,26 | 1154,91 | 1495,56 | 1718,82 | 2220,99 | 3004,94 | 4762,35 | 7165,92 | 15972,25 | 1843,62 | 10,82% |
| VD5005 | nominal | 267 | 430 | 694 | 925 | 1200 | 1518 | 1800 | 2295 | 3059 | 4940 | 7333 | 16100 | 1967 | 10,70% |
| VD5005 | CO1 | 266,86 | 430,00 | 693,95 | 925,71 | 1199,94 | 1507,87 | 1795,93 | 2297,56 | 3070,55 | 4933,29 | 7331,30 | 16161,69 | 1972,26 | 10,75% |
| VD5005 | CO1e | 267,66 | 431,21 | 696,36 | 929,25 | 1203,56 | 1510,27 | 1802,62 | 2306,29 | 3084,75 | 4950,24 | 7362,34 | 16226,70 | 1976,14 | 10,48% |
| VD5008 | nominal | 300 | 450 | 691 | 905 | 1150 | 1500 | 1695 | 2159 | 2950 | 4600 | 6875 | 15000 | 1800 | 1,41% |
| **VD5008** | **CO1** | **298,00** | **450,10** | **693,45** | **905,31** | **1153,11** | **1489,10** | **1696,14** | **2155,81** | **2956,23** | **4602,27** | **6896,44** | **15197,83** | **1794,83** | **0,33%** |
| VD5008 | CO1e | 298,73 | 451,55 | 695,21 | 907,85 | 1157,81 | 1492,37 | 1703,92 | 2162,61 | 2964,21 | 4617,26 | 6916,50 | 15270,50 | 1802,65 | 0,41% |
| VD5011 | nominal | 300 | 455 | 706 | 939 | 1200 | 1513 | 1773 | 2259 | 3000 | 4750 | 7000 | 15250 | 1933 | 4,68% |
| VD5011 | CO1 | 298,30 | 457,98 | 709,23 | 941,75 | 1201,93 | 1506,67 | 1780,60 | 2260,00 | 3008,48 | 4761,02 | 7014,00 | 15314,59 | 1935,21 | 4,93% |
| VD5011 | CO1e | 298,93 | 459,95 | 712,46 | 944,60 | 1205,63 | 1509,93 | 1788,88 | 2266,76 | 3018,56 | 4780,14 | 7037,99 | 15380,34 | 1944,52 | 5,41% |

Escolhida: **`VD5008 × CO1`**. Diferença ≤ 1% nos 12 pontos (máx. −0,33% no P5); P50 Brasil 1.489,10 contra 1.490 (−0,06%), **não exato**; São Paulo P50 1.794,83 contra 1.797 (−0,12%). O P50 cai numa massa de pessoas com `VD5008` nominal = 1.500 multiplicada pelo CO1 de um par (trimestre, UF); a SIDRA publica 1.490, que corresponderia a um fator 0,99333. A diferença residual não foi explicada.

Documentação do IBGE:

- Dicionário 2025: `VD5008` = "Rendimento domiciliar per capita (habitual de todos os trabalhos e efetivo de outras fontes) (exclusive o rendimento das pessoas cuja condição na unidade domiciliar era pensionista, empregado doméstico ou parente do empregado doméstico)". `VD5011` é a mesma coisa *inclusive* cartão/tíquete; `VD5002`/`VD5005` são o conceito efetivo, exclusive/inclusive tíquete.
- `Definicao_variaveis_derivadas_PNADC/06_..._Rendimento_de_outras_fontes.pdf`: VD5008 = soma dos rendimentos habituais do trabalho e efetivos de outras fontes de quem não é pensionista/doméstico/parente, dividida pelo número de moradores com `V2005` ≠ 17, 18, 19.
- Metadados da tabela 7438 (servicodados.ibge.gov.br/api/v3/agregados/7438/metadados): "Limites superiores das classes de percentual das pessoas em ordem crescente de rendimento domiciliar per capita, a preços médios do ano". As notas da tabela em sidra.ibge.gov.br não puderam ser lidas (página bloqueada por desafio Cloudflare); a escolha se apoia no dicionário, na definição da VD e na reprodução numérica.

## Deflator

`deflacionamento_PNADC_anual_visita.txt` e `PNADcIBGE_Deflator_Anual_Visita.pdf`: rendimento habitual × `CO1` = preços médios do próprio ano; efetivo × `CO1e`. Os valores nominais **não** reproduzem a SIDRA (P99 15.000 contra 15.214, −1,41%); com `CO1` por trimestre × UF reproduzem. Feito:

- `rendimento_domiciliar_per_capita` = `VD5008 × CO1` (trimestre, UF);
- `rendimento_pessoal_todas_as_fontes` = `VD4052 × CO1` (também habitual do trabalho + efetivo de outras fontes, mas **não** a mesma composição: pelo dicionário 2025, `VD4052` inclui o recebido em cartão/tíquete transporte ou alimentação em qualquer trabalho, e `VD5008` é exclusive tíquete; isso e o deflator `CO1` ficam em `notas` das linhas das duas variáveis);
- `base_preco = precos_medios_2025`. No arquivo de 2025, `CO1 = CO2` para todas as 108 linhas de 2025 (diferença máxima 0), então "preços médios do ano" e "preços médios do último ano" coincidem.

## Passo 2: limiares condicionais

- `IBGE_PNADC_2025_RDPC`: universo 408.243 moradores (população estimada 212.624.284,8); faixas `total, 0-17, 18-24, 25-34, 35-44, 45-54, 55-64, 65+`.
- `IBGE_PNADC_2025_PESSOAL`: universo 334.511 pessoas de 14 anos ou mais, de qualquer condição no domicílio (população estimada 174.125.532,0); faixas `total, 14-17, 18-24, ..., 65+`.
  - Ausência em `VD4052`: campo em branco ("Não aplicável" no dicionário). Não há zero explícito (0 registros). Em branco entre os de 14+: 65.811 registros = **19,67% da amostra, 19,08% ponderado** — entram como zero. P1..P19 do Brasil/total/total são 0; P20 = 200,15.
  - 3.901 menores de 14 anos têm `VD4052` preenchido; ficam fora do universo pedido (14+).
- Recortes: Brasil + 27 UFs com o nome da SIDRA 7438 × 8 faixas × sexo (`total, masculino, feminino`) = 672 células por variável.
- **Células disponíveis: 1.344 de 1.344** (672 + 672); nenhuma com n < 100. Menor n: 148 (PESSOAL, Amapá, 14-17, feminino); menor n do RDPC: 158 (Amapá, 65+, feminino). 133.056 linhas em `distribuicoes/pnadc_2025.parquet`.
- `pnadc_celulas.parquet`: uma linha por célula com `n_amostra`, `populacao_estimada`, `disponivel`, `motivo` e as 5 colunas de rastreabilidade (`fonte = IBGE_PNADC_MICRO`).
- Valores arredondados a centavos depois do cálculo do percentil.

## Validação (`validar`)

- `tabela_ausente` se faltarem as linhas de `pnadc_2025` nas distribuições ou `pnadc_celulas.parquet`, e se a SIDRA 7438 de 2025 não estiver no diretório (a conferência não é pulada).
- Células: 99 limiares (P1..P99) em toda célula disponível; nenhum limiar em célula com n < 100.
- RDPC total/total contra **todos** os pontos publicados da 7438 em 2025 (12 percentis × 28 recortes = 336): tolerância de 1% no P50 do Brasil e de 5% nos demais; ponto publicado sem limiar nos microdados é falha. Resultado em 2026-12-01 nos dados reais: 0 falhas; maior desvio 3,15% (Rondônia P99: 10.621,07 contra 10.297), depois Piauí P99 (2,05%) e Sergipe P99 (1,04%); P50 Brasil −0,06%.
