# Base de dados — Calculadora de Posição Social

## Arquivos

| Arquivo | Conteúdo | Origem |
|---|---|---|
| `distribuicoes.csv` | ~43 mil linhas ingeridas célula a célula das planilhas e APIs oficiais | RFB, IBGE SIDRA, Census, World Bank PIP, BCB |
| `distribuicoes_extraidas_pdf.csv` | 354 linhas tiradas de PDFs/HTML (SPE, SCF, ABEP, UBS, conversões), com a coluna `verificacao` | Pesquisa do Gemini + verificação do Claude |
| `fontes.csv` | Catálogo de fontes com status: INGERIDO / PENDENTE / NÃO VERIFICADO | — |
| `CORRECOES.md` | O que estava errado nas pesquisas anteriores e o que foi conferido | — |
| `ingest.py` | Script que regenera `distribuicoes.csv` a partir dos arquivos em `raw/` | — |

## Esquema (as duas tabelas de dados)

`dataset_id, nivel_fonte, orgao, documento, url, localizacao, ano_ref, pais, recorte_geo, unidade_analise, populacao_coberta, variavel_ordenacao, variavel, estatistica, percentil_inf, percentil_sup, faixa_idade, sexo, outro_recorte, valor, moeda, base_preco, periodicidade, notas`

- `localizacao` aponta a aba e a célula (ex.: `BRV!E58`) ou a consulta de API exata.
- `estatistica`:
  - `limite_superior` — **o único valor que serve para posicionar alguém**.
  - `media` / `mediana` de faixa — só para calibrar e validar.
  - `soma`, `contagem`, `participacao_pct` — só estatísticas de concentração.
- `percentil_inf` / `percentil_sup`: a faixa dentro do universo de `populacao_coberta`.

## Universos (nunca misture)

| Universo | dataset_id | Unidade | Pergunta que responde |
|---|---|---|---|
| Declarantes IRPF — renda | `RFB_CENTIS_AC2024_<conceito>`, `..._RB4_UF` | declarante | "Entre quem declara IR, onde estou?" |
| Declarantes IRPF — patrimônio fiscal | `RFB_BENS_CENTIS_T3` (até 2021) | declarante com bens > 0 | "Entre declarantes com bens, onde está meu patrimônio declarado?" |
| População — renda domiciliar per capita | `IBGE_SIDRA_7438` | pessoa | "Entre todos os residentes no Brasil/na UF, onde estou?" |
| População adulta — ponte fiscal | `SPE_2025_*` (no CSV de PDF) | adulto | Mediana e concentração com o topo corrigido |
| EUA — renda domiciliar | `CENSUS_P60_289_T6` | domicílio | Equivalente americano |
| EUA — patrimônio | `FED_SCF_2025_*` | família | Equivalente americano |
| Mundo — bem-estar | `WB_PIP_*` (+ 1000-bin pendente) | pessoa, US$ PPP/dia | "Onde estou no mundo?" |

## Pontos de atenção

1. **Linhas 100, 110 e 120 da RFB:** o `limite_superior` delas é o máximo absoluto do grupo (R$ 3,7 bilhões), e não um corte. Acima do P99,99 a posição é "top 0,01%".
2. **SIDRA 7438:** os valores estão a preços médios do ano de referência. Para comparar a renda de hoje, deflacione pelo IPCA.
3. **Patrimônio:** o mais recente ordenado por patrimônio é de 2021. É valor fiscal declarado, não valor de mercado.
4. **Rede:** `raw/` não está no pacote (cerca de 40 MB). As URLs para baixar de novo estão em `fontes.csv`.
