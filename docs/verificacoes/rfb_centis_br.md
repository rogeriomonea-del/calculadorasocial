# Verificação: `rfb_centis_br` (centis nacionais AC2024, 11 rankings)

- Arquivo: `rfb_centis_br_ac2024.xlsx`, baixado em 2026-12-01 de
  `.../distribuicao-de-renda-por-centis-estudo-ampliado-2017-a-2023/2024/centis-br-ac2024.xlsx/@@download/file`
  (mesma URL de `ingest.py` e `fontes.csv`, id `RFB_CENTIS_BR_AC2024`).
- sha256 `c0ab867b13865b350e98220a69bb63b2e4a106827fc3c73286822112b9ae07d3`, 1 068 182 bytes.
- Datasets: `RFB_CENTIS_AC2024_RTB`, `_RB1` … `_RB10`.

## Layout conferido no arquivo publicado

- 11 abas, nesta ordem: BRI, BRII, …, BRXI → RTB, RB1, …, RB10.
- Cada aba: 127 linhas × 61 colunas (A..BI); linhas 1-7 de cabeçalho; dados nas linhas 8-127,
  coluna B = centil 1..120 em ordem.
- Âncoras exigidas (texto com espaços colapsados; `<C>` = conceito da aba):

| Célula | Texto esperado |
|---|---|
| B3 | `Tabela <romano da aba> - Informações da DIRPF 2025 (Ano-Calendário 2024) agrupadas por Centis` |
| B4 | RTB: `Classificada pela Renda Tributável Bruta`; demais: `Classificada por <C> (<C> = …)` |
| B5, C5 | `Centil`, `Quantidade de Contribu intes` (o espaço em "Contribu intes" é do original) |
| E5 | RTB: `RTB (Renda Tributável Bruta)`; demais: `<C>` |
| E6 | `Limite superior de <C> do Centil` (também no RTB) |
| F6, H6 | `Soma de <C> do Centil`, `Média de <C> do Centil`; no RTB `Soma da RTB …`, `Média da RTB …` |
| W5, W6 | `Rendimentos Isentos`, `Lucros e dividendos` |
| AR5 | `Imposto Devido` |
| AS5, AS6 | `Bens e Direitos`, `Total Bens e Direitos` |
| BH5 | `Dívidas e Ônus` |
| E7, F7, H7, W7, AR7, AS7, BH7 | `[R$]` |

- Nenhuma célula lida (B, C, E, F, H, AS, BH; W e AR no RB4) vazia ou não numérica nas 11 abas.

## Comparação com `distribuicoes.csv`

Saída de `calc-data extract` comparada com as linhas do pacote (chave de `chave_unica`; `valor`
com tolerância relativa 1e-9; demais colunas iguais, inclusive `localizacao`):

| dataset | linhas | diferenças |
|---|---|---|
| RTB, RB1-RB3, RB5-RB10 (cada) | 720 | 0 |
| RB4 | 960 | 0 |
| total | 8160 | 0 |

Teste commitado: `data/tests/test_rfb_centis_br.py` (fixture `brv.xlsx`, recorte real da aba BRV);
a comparação com o arquivo inteiro roda no mesmo arquivo de teste quando `CALC_DATA_DIR/raw/` tem o
arquivo baixado.
