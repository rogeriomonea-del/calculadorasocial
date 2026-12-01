# Correções e verificações sobre as pesquisas do GPT e do Gemini

Data: 01/12/2026. Os itens abaixo foram conferidos nos arquivos primários, que foram baixados e abertos (não em resumos).

## Corrigido

| # | Afirmação original | Fonte do erro | Correção (fonte primária) |
|---|---|---|---|
| 1 | Os centis da RFB são ordenados por "renda tributável + sócio + dividendos" (conceito único) | GPT | São 11 rankings: Tabela I = RTB, Tabelas II–XI = RB1–RB10. O conceito descrito é só o RB1. (`centis-br-ac2024.xlsx`, abas BRI–BRXI, linha 4) |
| 2 | 59 colunas e 118 estratos por tabela | Gemini | São **60 colunas** e **120 linhas**: centis 1–100, depois 101–110 (o top 1% dividido em décimos) e 111–120 (o top 0,1% dividido em décimos). As linhas 100 e 110 repetem o grupo agregado. (`centis-br-ac2024.xlsx`, aba BRV) |
| 3 | As tabelas de bens têm layout "centil, contribuintes, limite, soma, média" | Gemini | O centil está em 3 colunas hierárquicas: B = centil, C = décimo do top 1%, D = décimo do top 0,1%. Contribuintes ficam na coluna E e o limite superior na F. As somas estão em **R$ milhões**; os limites e as médias, em R$. A linha "centil 0" reúne os declarantes com bens zerados (12,57 milhões em 2021). |
| 4 | O Gemini publicou só médias de faixa da PNAD | Gemini | A Tabela SIDRA 7438 existe, mas a consulta precisa da classificação `c1019` (sem ela, a API só devolve "Total"). Os valores estão **a preços médios de cada ano**, e não a preços constantes. Ingerida para 2012–2025, Brasil e UFs. |
| 5 | "O centil 50 da RFB corresponde aos 12,8% mais ricos entre adultos" | Gemini | Conta própria do Gemini, sem fonte, que ele mesmo diz ser inválida. **Removida.** Para converter percentil de declarante em percentil populacional, use a ponte da SPE ou os microdados da PNAD. |
| 6 | Limites de obrigatoriedade da DIRPF (R$ 30.639,90 etc.) | Gemini | Não verificados e possivelmente de outro exercício. **Não usar** até conferir na Receita. |
| 7 | IPCA 2022 = 5,79% | Gemini | 5,79% é o valor oficial do IBGE. A composição das 12 variações mensais do SGS 433 dá 5,78% (arredondamento). Na calculadora, usar o número-índice e não a composição de taxas. |
| 8 | Comparação PNAD × IRPF 2022 (40,8% vs 51,5% etc.) | GPT | Sem documento primário localizado (o Gemini confirmou). **Excluída.** |
| 9 | Médias de patrimônio por idade 35–44 e 75+ "só no XLSX" | Gemini | Estão no `scf26.pdf`, Tabela 2: 35–44 = US$ 681,9 mil; 75+ = US$ 1.962,2 mil. Adicionadas. |

## Verificado (bate com a fonte primária)

- **Census P60-289, Tabela 6:** P10–P95 de 2025 (20.010 a 354.000) e a linha de 2024 em US$ de 2025.
- **SCF 2025, Tabela A.2:** patrimônio P25 = 27.900, P50 = 215.900, P75 = 812.800, P90 = 2.539.200; renda P20–P90. Medianas e médias por idade (Tabelas 1 e 2).
- **SPE dez/2025:** 40,7 milhões de declarantes; 39,3% da PEA; 159,5 milhões de adultos; 64,2 / 54,7 / 37,3% da riqueza (ordenada por renda); média de R$ 135,5 mil; mediana populacional de R$ 18,0 mil; homens R$ 23,7 mil, mulheres R$ 17,1 mil.
- **IPCA anual 2017–2025** (BCB SGS 433).
- **Série de bens:** 16 abas, AC2006–AC2021, ordenadas pela soma de bens e direitos (confirmado no cabeçalho).

## Não verificado nesta sessão (fica marcado no CSV)

- Fatores de PPC (a API do Banco Mundial ficou inacessível deste ambiente), PTAX, salário mínimo, Critério ABEP 2026, UBS 2026, PNAD Educação 2025, médias de faixa da PNAD e as tabelas de gênero e raça da SPE.
- Todas essas linhas estão em `distribuicoes_extraidas_pdf.csv`, com a coluna `verificacao` indicando o status. O Claude Code deve verificá-las antes de exibi-las como dado.
