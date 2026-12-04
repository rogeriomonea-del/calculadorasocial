# Reconhecimento de fontes: patrimônio líquido em investimentos (liquidez)

Acesso em 2026-12-04. Fase de reconhecimento e download, sem código de produto. Arquivos brutos em `data/raw/`
(ignorados pelo git; `manifest.json` não foi editado). Nenhum número abaixo é de memória: cada um foi lido de arquivo
baixado ou calculado dele nesta sessão, com a célula/página de origem. Conteúdo baixado tratado como dado não confiável
(nada foi executado; o HTML do ANBIMA foi lido só como texto).

Resumo: **não há, em fonte pública acessível, uma distribuição de pessoas por faixa de saldo investido no Brasil.**
Há três peças parciais que não se misturam: (1) ANBIMA varejo/private (volume e contas por segmento e produto, contas
não são CPFs); (2) Receita/DIRPF (saldo financeiro médio por centil de RENDA, só declarantes); (3) Raio X (37% investem,
sem faixa de valor). A fonte que daria a régua por faixa de valor (censo FGC; e a tabela "Segmentação do investidor" por
faixa de volume que a ANBIMA coleta) não está publicada/acessível.

## 1. FGC, censo de depósitos por faixa de valor: BLOQUEADO

Tentativas (10, limite do pedido), com User-Agent de navegador, Accept, Accept-Language e Referer:

| # | URL | HTTP |
|---|---|---|
| 1 | https://www.fgc.org.br/estatisticas/censo-mensal | 404 (com UA de navegador; sem UA era 403) |
| 2 | idem com `Referer: https://www.google.com/` | 404 |
| 3 | https://fgc.org.br/estatisticas/censo-mensal | 404 |
| 4 | https://www.fgc.org.br/estatisticas | 404 |
| 5 | https://www.fgc.org.br/sitemap.xml | 200 (índice sem a página do censo) |
| 6 | https://www.fgc.org.br/publicações-e-estatísticas | 403 |
| 7 | https://www.fgc.org.br/pesquisa-e-base-de-dados | 200 (HTML) |
| 8 | https://www.fgc.org.br/documents/d/asset-library-54291/dados-censo_20250714 | 403 |
| 9 | idem com `Referer: .../pesquisa-e-base-de-dados` | 403 |
| 10 | https://www.fgc.org.br/documents/54292/1558fbde-edd4-d100-4ce2-739e036f015d (e irmãos) | 200, corpo vazio (placeholders "Lorem Ipsum" do carrossel) |

Achado: a página `/pesquisa-e-base-de-dados` (200 com UA de navegador) tem um bloco "Valores cobertos e elegíveis" cujo
link é `documents/d/asset-library-54291/dados-censo_20250714` (o nome sugere data 2025-07-14; não confirmado, não abri o
arquivo). O download de arquivos do FGC responde 403 ao acesso automatizado. Não foi tentado o Relatório de Estabilidade
Financeira / Economia Bancária do BCB por falta de orçamento da sessão: **fica como pendência**, não como "inexistente".
Nada do FGC foi baixado. Serve de régua? Não (sem dado). Seria a melhor fonte (clientes e valor por faixa de saldo coberto),
mas com ressalva própria: o universo seria CPF/CNPJ por instituição (cliente com saldo em vários bancos aparece mais de uma vez).

## 2. ANBIMA, Estatísticas de Varejo e de Private (consolidado mensal)

Como achar os arquivos (as .htm antigas carregam por script): página
`https://data.anbima.com.br/publicacoes/varejo-consolidado-mensal` (app React) -> lista em
`https://data-strapi.prd.anbima.com.br/api/publicacoes-api-list` -> `/api/varejo`, `/api/private`,
`/api/gestores-de-patrimonio` (com `?populate=template,template.connected_documents.file,template.more_content,template.publication_document.file`)
-> arquivos em `https://data-strapi.prd.anbima.com.br/uploads/<nome>`. Aviso na própria página: a partir da estatística de
novembro/2026 o formato muda para um datamart.

Arquivos (todos baixados, HTTP 200):

| arquivo em data/raw | URL | sha256 (início) | o que é |
|---|---|---|---|
| anbima_varejo_consolidado_2026-10.xlsx | .../uploads/Estatistica_de_Varejo_202610_dfb8a32add.xlsx | e46065aaed2d333e | Varejo, ref. **Out/26** (upload 2026-11-30) |
| anbima_private_consolidado_2026-10.xlsx | .../uploads/Estatistica_de_Private_202610_c9f5afde1f.xlsx | bb2ff4d1af131186 | Private, ref. **Out/26** |
| anbima_gestores_patrimonio_2026-06.xls | .../uploads/Estatistica_de_Gestores_de_Patrimonio_202606_2980ed3197.xls | 10b495e8a5bb0f0b | Gestores de patrimônio, ref. Jun/26 (semestral; **não aberto**) |
| anbima_manual_formularios_varejo_r06.pdf | .../uploads/Manual_de_preenchimento_Formularios_Distribuicao_Varejo_r06_63b4912806.pdf | 5e5bd6394225d87c | manual de envio (26 p.) |
| anbima_manual_formularios_private_r06.pdf | .../uploads/Manual_de_preenchimento_Formularios_Distribuicao_Private_r06_9fe5552955.pdf | 27f0fffaebf3a4c6 | manual de envio (30 p.) |
| anbima_varejo_private_perguntas_respostas.pdf | .../uploads/Perguntas_e_respostas_6ca6d9f411.pdf | 3cf4a8a2c05c858b | P&R (3 p.; **não lido**) |
| anbima_datamart_novo_formato_modelo_ilustrativo.html | .../uploads/varejo_produtizado_v4_c78ec01185.html | d52e3c3c9a0ed185 | protótipo do novo formato: "Amostra de dados" **ilustrativa (valores de exemplo, ex. Private com 142 contas); NÃO usar** |

### Estrutura do xlsx de Varejo
Abas: `Pág. 1 - Volume Financeiro` (R$ milhões, 221 linhas), `Pág. 2 - Número de Contas` (237 linhas), `Gráficos`, `Expediente`.
Colunas D..N: TOTAL, SP, Região Metropolitana, Interior, RJ, MG, ES, Sul, Centro-Oeste, Nordeste, Norte. Blocos: TOTAL,
VAREJO TRADICIONAL, VAREJO ALTA RENDA, cada um com 5 grupos de produto. Notas do rodapé (aba Contas, linhas 226-236):
nota 9 "O número de contas não representa o número de CPFs. Cada cliente pode ter aplicações em mais do que um produto ou mais
do que uma instituição"; nota 6 "Não desconsidera a dupla contagem entre Fundos 555/FMP, Estruturados/ETF, TVM e Poupança
(1 cliente com 1 CDB e 1 fundo é considerado 2 vezes no total)"; nota 2 exclui clientes com até R$ 100 na poupança.
Aba Gráficos: soma dos grupos = TOTAL (conferido: 1.092.917 + 240.912 + 2.888.579 + 946.527 + 1.407.478 = 6.576.413).

### Números-chave, Out/26 (coluna D = TOTAL Brasil; linhas citadas por aba Volume / aba Contas)

| Segmento / grupo | Volume R$ milhões | Contas (nº) | Linha Vol / Contas |
|---|---:|---:|---|
| TOTAL | 6.576.414 | 209.196.085 | 8 / 8 |
| Varejo tradicional | 3.024.953 | 179.160.019 | 67 / 70 |
| Varejo alta renda | 3.551.461 | 30.036.066 | 121 / 128 |
| Tradicional: fundos 555/FMP | 351.203 | 8.477.442 | 69 / 72 |
| Tradicional: fundos estruturados/ETF | 117.340 | 4.344.694 | 79 / 86 |
| Tradicional: TVM (renda fixa, ações etc.) | 1.320.099 | 89.930.576 | 88 / 95 |
| Tradicional: poupança | 777.440 | 70.229.053 | 117 / 124 |
| Tradicional: previdência | 458.870 | 6.178.254 | 119 / 126 |
| Alta renda: fundos 555/FMP | 741.714 | 2.246.274 | 123 / 130 |
| Alta renda: fundos estruturados/ETF | 123.572 | 886.047 | 133 / 144 |
| Alta renda: TVM | 1.568.480 | 15.922.677 | 142 / 153 |
| Alta renda: poupança | 169.087 | 8.486.614 | 171 / 182 |
| Alta renda: previdência | 948.609 | 2.494.454 | 173 / 184 |
| Total: Títulos públicos (Tesouro) | 292.274 | 6.173.032 | 34 / 38 |
| Total: CDB/RDB | 1.354.363 | 86.500.528 | 39 / 43 |
| Total: LCI | 305.759 | 2.283.250 | 44 / 48 |
| Total: LCA | 294.400 | 1.931.757 | 41 / 45 |
| Total: Ações (TVM) | 268.811 | 5.550.092 | 32 / 36 |
| Total: FII | 131.393 | 3.740.418 | 23 / 27 |
| Total: previdência | 1.407.478 | 8.672.708 | 64 / 68 |
| Total: poupança | 946.527 | 78.715.667 | 58 / 62 |

Atenção: a razão volume/contas (ex.: alta renda 3,55 tri / 30,0 mi contas) NÃO é saldo por pessoa: contas contam produto x
instituição e há dupla contagem entre grupos (nota 6). Só dentro de fundos 555 há desduplicação (nota 5).

### Definição dos segmentos (Varejo)
Manual do Varejo r06, p. 3, item 2.1: a ANBIMA padronizou apenas os nomes "varejo tradicional" e "varejo alta renda";
"os critérios para inclusão nestes segmentos devem ser estabelecidos pelas próprias instituições". **Não há piso
uniforme de valor para alta renda.** Fonte ANBIMA não traz o critério numérico.

### Private
Estrutura: abas `Pág. 1 - Volume Financeiro`, `Pág. 2 - Número de contas`, `Expediente`. Volume em R$ milhões, Out/26:

| Item | Volume R$ mi | Contas | Linha Vol / Contas |
|---|---:|---:|---|
| TOTAL | 2.850.196 | 867.314 | 8 / 8 |
| Fundos 555 | 922.688 | 211.001 | 10 / 10 |
| Fundos estruturados/ETF/FMP | 94.980 | 50.499 | 36 / 36 |
| TVM | 1.511.108 | 402.135 | 46 / 46 |
| Caixa/poupança | 13.747 | 144.118 | 77 / 77 |
| Previdência | 307.674 | 59.561 | 82 / 82 |
| Posição de crédito (não é investimento) | 112.290 | n/d | 84 / n/d |
| **Número de contas exclusivas (= CPFs distintos, nota 4)** | n/d | **212.368** | n/d / 86 |
| Grupos econômicos por região | n/d | 107.557 | n/d / 84 |

Nota 1 (aba Contas, linha 104): "o número de contas não representa o número de CPFs". Mas a linha 86, nota 4 (linha 107):
"O número de contas exclusivas é o total de CPFs distintos": **212.368 CPFs distintos no Private** (dado de maior valor
aqui). Definição (Manual Private r06, p. 3, item 2.1): private = distribuição "para os investidores que tenham capacidade
financeira de no mínimo 5 milhões de reais, individual ou coletivamente (por grupo econômico)" (critério de capacidade
financeira do Código de Distribuição, não saldo investido na instituição). O PDF do Código de Distribuição em si não foi
baixado (só o manual que o cita); páginas do código: https://www.anbima.com.br/en_us/autorregular/codigos/private-banking.htm
e `.../varejo.htm` (não abertas).

### O que a ANBIMA coleta e não publica (achado importante)
Manual Varejo r06, item 3.4, Tabela 5 (p. 9): as instituições enviam "Segmentacao do Investidor.csv" com **volume e número
de contas por faixa de volume financeiro do cliente** (soma de todos os investimentos do cliente na instituição), com
faixas do Anexo IV: <R$10k; 10k-100k; 100k-500k; 500k-1M; 1M-5M; 5M-10M; 10M-15M; 15M-20M; 20M-30M; 30M-45M; 45M-60M;
60M-75M; >75M. O item 3.5 coleta também "total de investidores (CPFs) exclusivos". **Esses dados não aparecem no xlsx
Out/26**; o novo formato (a partir de Nov/26) pode publicá-los: reconferir. Pedir à ANBIMA (dados@ / ANBIMA Data) é a via
humana.

### Universo e lacunas
Universo: contas PF de varejo bancário e private nas instituições participantes (adesão ao código; não é censo; não cobre
investimento só em corretora independente fora das participantes, nem exterior no total de volume). Varejo exclui Fundo 157
e poupança <= R$100. Inclui previdência (PGBL/VGBL) no total e poupança (liquidez alta) no total. Não cobre imóveis.
Serve de régua? **Parcial**: bom para totais de volume por segmento/produto e para o estoque de CPFs do Private
(212.368); não dá distribuição de CPFs por saldo (varejo só em contas e com dupla contagem).

## 3. ANBIMA, Raio X do Investidor Brasileiro (8ª edição)

URL da página: https://www.anbima.com.br/pt_br/especial/raio-x-do-investidor-brasileiro.htm; PDF:
https://www.anbima.com.br/data/files/AB/A3/C2/A8/88C76910FCADB769B82BA2A8/Raio-X-do-Investidor-Brasileiro-8-edicao.pdf
Arquivo: `anbima_raio_x_investidor_8_edicao.pdf` (68 p., sha256 c659eae63d7c0191...; criado 2025-04-28). Dados de **2024**,
pesquisa ANBIMA com Datafolha, abordagem pessoal, população 16+ (p. 6 "pouco mais de 160 milhões"; margem de erro no fim).
Números (p. 8): **37% da população investe** ("cerca de 59 milhões", estável vs 2023); investidor = declara aplicações em
poupança, fundos, títulos públicos, privados, ações, previdência, moedas digitais ou estrangeiras. Perfis (p. 4/32):
52% não investem...; 20% "apenas poupança"; perfil Diversifica (mais de um produto). Renda familiar média do investidor
R$ 6.299 (p. 8). Cobre: pessoas (survey), por produto e perfil. NÃO cobre: **valor investido por faixa** (autodeclaração,
sem saldos na leitura feita). Serve de régua? **Parcial/contexto**: dá a fração de pessoas com qualquer aplicação (inclui
poupança), útil para o ponto de corte "nenhuma aplicação" vs "alguma"; não é patrimônio. Os números das p. 4 e 32 foram
lidos por busca de texto, não revisados página a página.

## 4. B3, perfil de pessoas físicas: NÃO OBTIDO
`https://www.b3.com.br/pt_br/market-data-e-indices/servicos-de-dados/market-data/consultas/mercado-a-vista/perfil-pessoa-fisica/`
respondeu 200 mas com a página de erro "Ocorreu uma falha..." (11.420 bytes, igual a pt_br/sitemap.xml); o link do
relatório "evolução dos investidores" não foi localizado nos sitemaps (`/sitemap.xml`, `/pt_br/sitemap.xml`). Nada baixado.
Pendência: um humano acessa b3.com.br > "Investidores / Estatísticas" e baixa o relatório (nº de CPFs, custódia, faixa).
Universo esperado: CPFs com custódia na B3 (renda variável/Tesouro Direto via B3), sem poupança/CDB bancário.

## 5. Tesouro Direto (Tesouro Transparente): sem faixa de saldo
CKAN `https://www.tesourotransparente.gov.br/ckan/api/3/action/package_search?q=investidores` (200). Conjunto
"Investidores do Tesouro Direto" (modificado 2026-10-07; CSV/ZIP anuais 2002-2026): metadados
(`.../investidoresdotesourodireto-metadados.pdf`, lido) dizem que traz **perfil (data de adesão, profissão, cidade, estado civil,
ativo, operou em 12 meses)**, código único do investidor, sem valores/saldos; investidor em mais de uma instituição aparece em
várias linhas. Conjunto "Estoque do Tesouro Direto" (`estoquetesourodireto.csv`) é por título/mês, não por investidor.
Nada baixado. Serve de régua? **Não** (sem saldo por investidor). Complemento: nº de investidores ativos como contexto.

## 6. BCB: NÃO PESQUISADO a fundo
Sem tempo de sessão para varredura de Olinda/SGS (poupança por faixa) nem Relatório de Cidadania Financeira / REB /
Economia Bancária. Os `bcb_sgs_*` já em data/raw são de outras fases. Pendência explícita.

## 7. Receita (DIRPF AC2024), arquivos já existentes
`data/raw/rfb_grandes_numeros_ac2024.xlsx`, aba `Tab20` (totais Brasil, R$): Poupança 502.124.402.977; Títulos tributáveis
(Tesouro/CDB/RDB) 1.302.135.203.588; LCI/LCA etc. 1.032.569.660.640; Fundos grupo 07 total Brasil 1.474.649.396.591 (soma
da aba); VGBL 604.072.835.383; conta corrente 252.244.747.470; ações 743.897.151.127 (linhas 23 a 61 da aba). Só totais.

`data/raw/rfb_centis_br_ac2024.xlsx`, aba `BRV` ("Tabela V... agrupadas por Centis", classificada por **RB4** = renda, não por
patrimônio). 61 colunas (A..BI; A vazia), cabeçalhos nas linhas 5-6:
B Centil; C Quantidade de Contribuintes; D Quantidade de Declarações Conjuntas; E Limite superior de RB4; F Soma de RB4;
G RB4 Acumulado; H Média de RB4; I Rend. de PJ Titular; J PJ Dependentes; K Aluguéis; L Outros PF/Exterior; M Result. Atividade Rural;
N Outros Tributáveis; O 13º; P **Rendimentos de Aplicações Financeiras** (rendimento, não saldo); Q Ganhos de Capital;
R PLR; S RRA; T Ganhos Líquidos RV; U JCP; V Outros excl.; W Lucros e dividendos; X Sócio ME/EPP Simples; Y Doações e heranças;
Z Aposentadoria isenta; AA Ativ. Rural isenta; AB Pensão/proventos; AC Indenização rescisão; AD **Rendimentos de Caderneta de Poupança etc**
(rendimento); AE Incorporação de reservas; AF Outros isentos; AG Base de Cálculo; AH Previdência Oficial; AI Prev. RRA;
AJ Previdência Privada; AK Dependentes; AL Instrução; AM Despesas Médicas; AN Pensão Alimentícia; AO Livro-Caixa;
AP Optantes Desc. Simplificado; AQ Desconto Simplificado; AR Imposto Devido;
**AS Total Bens e Direitos; AT Imóveis; AU Móveis; AV Financeiros; AW Outros Bens e Direitos**;
AX Total B&D Brasil; AY Imóveis BR; AZ Móveis BR; BA **Financeiros BR**; BB Outros BR;
BC Total B&D Exterior; BD Imóveis Ext; BE Móveis Ext; BF **Financeiros Ext**; BG Outros Ext;
BH Dívidas e Ônus; BI Quantidade de Dependentes.
**Sim: há saldo de aplicações financeiras por centil** (AV, BA, BF), mas o rótulo "Financeiros" não é definido no arquivo
(não confirmei se inclui participações societárias, VGBL ou cripto; o total difere dos grupos 04+06+07 da Tab20, ver abaixo).
Estrutura das 120 linhas (dados nas linhas 8-127): linhas 8-107 = centis 1..100 (41.676.499 contribuintes, 416.765 por centil);
linhas 108-117 = o centil 100 subdividido em 10 (41.677 cada); linhas 118-127 = o último décimo subdividido em 10 (4.167-4.168).
**Não some as 120 linhas** (duplicaria: soma das 120 dá 29,59 tri de bens; só os centis 1-100 dão 19,42 tri e batem com a Tab20).
(Obs.: no print de exploração a coluna "Centil" mostra 1..120 contínuo; a hierarquia acima foi inferida de somas
exatas: centil 100 = 416.764 contribuintes e 4,997 tri em Financeiros = soma das linhas 101-110.)

Números calculados (centis 1-100): total Bens e Direitos R$ 19,424 tri; **Financeiros R$ 10,366 tri (todos os centis 1-100)**,
dos quais Brasil 9,286 tri. Saldo médio de Financeiros por contribuinte por centil de renda (AV / C):

| Centil de RB4 | limite sup. RB4 (R$) | Financeiros médio (R$) |
|---|---:|---:|
| 10 | 28.758,54 | 116.676 |
| 25 | 42.000,00 | 18.676 |
| 50 | 65.677,09 | 114.025 |
| 75 | 120.556,00 | 79.465 |
| 90 | 241.692,83 | 311.329 |
| 95 | 384.176,40 | 453.620 |
| 100 (top 1%) | n/a | 11.991.030 |
| top 0,1% (linha 117) | n/a | 72.338.886 |
| top 0,01% (linha 127) | n/a | 349.084.200 |

Observação: a média não é monotônica por centil de renda (ex.: centil 1 tem 191.826 de Financeiros médio, com RB4 = 0): o
ranking é por renda, não por patrimônio; centis baixos incluem aposentados/dependentes com patrimônio e quem declarou sem renda.
Não serve para posicionar alguém por *patrimônio financeiro* (a distribuição por riqueza financeira está embaralhada com a
renda) e só cobre declarantes de IR (42,1 mi contribuintes). Serve de régua? **Parcial/contexto** (média e topo por renda;
útil para dizer "dado quem está no centil X de renda, o saldo financeiro médio é Y").
Tabela por centil de patrimônio total existe em `data/raw/rfb_bens_t3.xlsx` (centis de BENS, 2006-2021; ver docs/verificacoes/rfb_bens.md),
mas é de Bens totais, não financeiros.

## 8. SCFP 2025 (EUA), confirmação de colunas
`data/raw/scfp2025excel.zip` (sha256 183d1ecb39c83bd3c5bd7d69ee28ae2f96a23c2d8311650126c3c3bdbc126fb8), membro `SCFP2025.csv`.
Colunas presentes: **WGT** (3ª coluna), **FIN**, **LIQ**, **NETWORTH**, e também CHECKING, SAVING, MMA, CDS, NMMF, STOCKS, BOND,
SAVBND, RETQLIQ, NFIN, ASSET, DEBT. Documentação no repositório: só `docs/verificacoes/scf_2025.md` (cita `bulletin.macro.txt`
para WGT e AGECL; **não define FIN/LIQ**; `bulletin.macro.txt` não está no repo). Para completar, li
https://www.federalreserve.gov/econres/files/bulletin.macro.txt (200, lido, não salvo em data/raw):
`LIQ = CHECKING+SAVING+MMA+CALL+PREPAID` (contas transacionais/poupança/money market/call/pré-pagas);
`FIN = LIQ+CDS+NMMF+STOCKS+BOND+RETQLIQ+SAVBND+CASHLI+OTHMA+OTHFIN` (inclui CDs, fundos não-MM, ações, títulos,
**contas de aposentadoria (RETQLIQ)**, títulos de poupança, seguro de vida com valor em dinheiro, outros);
`NETWORTH = ASSET - DEBT`, com `ASSET = FIN + NFIN`; `WGT` = peso por família (já dividido por 5 imputações, ver scf_2025.md).
Percentis ponderados por WGT (5 imputações empilhadas, calculados nesta sessão, US$ 2025):

| Variável | P25 | P50 | P75 | P90 | P95 | P99 | % famílias com valor > 0 |
|---|---:|---:|---:|---:|---:|---:|---:|
| FIN | 3.200 | 41.000 | 297.000 | 1.225.990 | 2.670.000 | 9.518.450 | 98,9% |
| LIQ | 1.480 | 8.000 | 34.830 | 119.200 | 251.280 | 950.000 | 98,7% |
| NETWORTH | 27.900 | 216.100 | 813.000 | 2.538.520 | 4.937.390 | 16.269.700 | 91,4% |

(NETWORTH bate com a validação já registrada: P25 27.900, P75 813.000.) Unidade: famílias, não pessoas; inclui poupança de
aposentadoria no FIN. Para comparar com o Brasil, o análogo de LIQ seria conta corrente + poupança + CDB curtos; de FIN,
as aplicações incluindo previdência.

---

## (a) Melhor combinação de fontes e ressalvas

1. **Âncora de "quem tem investimento no Brasil"**: Raio X 8ª ed. (37% da população 16+ investe, 2024, inclui poupança; 20%
   só poupança). Universo: pessoas (survey). Sem valor.
2. **Estoque e topo**: ANBIMA Out/26 para volume por segmento e produto (varejo tradicional R$ 3,02 tri / alta renda R$ 3,55 tri
   / private R$ 2,85 tri) e **212.368 CPFs distintos no Private** (capacidade >= R$ 5 mi, individual ou por grupo
   econômico). Universo: contas nas instituições aderentes; varejo em contas (dupla contagem), não CPFs.
3. **Valor por pessoa por faixa de renda**: DIRPF AC2024, Financeiros médio por centil de renda (declarantes), contexto.
4. **Régua direta por saldo (se obtida)**: censo do FGC (nº de clientes e valor por faixa) ou a tabela "Segmentação do
   investidor" da ANBIMA (faixas <10k...>75M). Qualquer uma exigiria o aviso de que contam CPF/conta por instituição.

Ressalvas: (i) nenhuma série pública traz distribuição de pessoas por saldo investido consolidado entre instituições; (ii) o
topo (>= R$ 5 mi) tem contagem direta (Private, CPFs distintos), mas o meio da distribuição não; (iii) universos
(contas ANBIMA, declarantes IR, população de survey, famílias do SCF) não se misturam; (iv) previdência (PGBL/VGBL) e poupança
entram nos totais ANBIMA e talvez no "Financeiros" da Receita: definir se "líquido" os inclui; (v) a ANBIMA varejo/private usa
critérios próprios de cada instituição para alta renda; (vi) mudança de formato da ANBIMA em Nov/26: os xlsx de Out/26 são
os últimos no formato atual.

## (b) Bloqueado/pendente e como obter

- **FGC**: um humano abre em navegador https://www.fgc.org.br/pesquisa-e-base-de-dados (bloco "Valores cobertos e
  elegíveis" / `dados-censo_20250714`) ou a página de estatísticas atual, baixa o arquivo e salva em
  `data/raw/fgc_censo_depositos_<AAAA-MM>.xlsx` (ou .csv), anotando a data de referência exibida.
- **B3**: baixar manualmente o relatório "perfil pessoa física"/"evolução dos investidores" em b3.com.br e salvar como
  `data/raw/b3_perfil_pessoa_fisica_<AAAA-MM>.xlsx|pdf`.
- **ANBIMA faixa de volume**: solicitar à ANBIMA a tabela "Segmentação do Investidor" consolidada (Manual Varejo r06 p. 9) ou
  verificar a publicação de Nov/26 em data.anbima.com.br (novo datamart).
- **BCB**: varrer REB/Relatório de Cidadania Financeira/Estabilidade Financeira em busca da tabela por faixa; não feito.
- **Gestores de patrimônio (xls) e P&R (pdf)** baixados mas não abertos.

## O que entrou na release 2026-12-04

Rebuild da release 2026-12-04 (mesma data, ainda não publicada; `ACTIVE` continua `2026-12-04`). Tabelas novas, todas com
`dataset_id`, `ano_ref`, `fonte`, `url` e `localizacao`:

| tabela (parquet) | dataset_id | fonte (módulo em `data/calc_data/sources/`) | linhas |
|---|---|---|---:|
| `liquidez_private` | ANBIMA_PRIVATE_2026_10 | `anbima_private` | 4 |
| `liquidez_varejo` | ANBIMA_VAREJO_2026_10 | `anbima_varejo` | 14 |
| `raio_x_investidor` | ANBIMA_RAIO_X_8 | `anbima_raio_x` | 7 |
| `financeiros_centil` | RFB_CENTIS_AC2024_RB4_FINANCEIROS | `rfb_financeiros_centil` | 120 |
| `bens_por_tipo` | RFB_GN_AC2024_TAB20 | `rfb_gn_bens_tipo` | 22 |

Conferências feitas na extração, contra o bruto:

- Private: 212.368 CPFs distintos (aba Contas D86, nota 4), 867.314 contas (D8), volume R$ 2.850.195.799.744 (aba Volume D8 x 10^6),
  mês de referência "Out/26" (célula N5). O manual (p. 3, item 2.1) diz que os arquivos cobrem pessoas físicas e jurídicas do
  Private; os CPFs distintos são só de pessoas físicas.
- Varejo: 13 linhas de valores (3 segmentos, 5 grupos de produto do total, 5 subitens da TVM) mais 1 linha de metadado (critério de
  alta renda de cada instituição, manual p. 3). Tradicional + alta renda = total (volume e contas); os 5 grupos fecham com o total.
- Raio X: 37% (p. 8), 59 milhões (p. 8), 160,1 milhões de pessoas 16+ (p. 6), perfil Caderneta 20% (p. 41). A edição não
  publica "sem nenhum investimento" como número único (traz os perfis Sem Reservas 52% e Economiza e Não Investe 12%); a soma não foi gravada.
- Financeiros por centil (BRV, RB4): centis 1..100 somam 41.676.499 contribuintes (= Tab11 Brasil e todas as abas BR*) e
  R$ 10.365.918.295.016 em "Financeiros" (R$ 10,37 tri), de acordo com o reconhecimento; as 20 linhas de subdivisão do topo
  (códigos 101..120) fecham exatamente com o centil que dividem e ficam marcadas `soma_nos_100_centis = False`.
  Correção ao reconhecimento: os "42,1 mi contribuintes" citados na seção 7 são a soma das 120 linhas (42.134.939, com o topo contado
  duas vezes); o total correto é 41.676.499. Cabeçalhos exatos: AV "Bens e Direitos / Financeiros", BA "Bens e Direitos - Brasil /
  Financeiros - Brasil", BF "Bens e Direitos - Exterior / Financeiros - Exterior"; a planilha não define o que entra em "Financeiros".
- Bens por tipo (Tab20): grupos 04 (6 tipos), 06 (4), 07 (11) e, do 03, só o tipo "01 - Ações" (1 linha); VGBL (grupo 99) não entrou.
