# Verificação: `rfb_bens` (bens e direitos por centis de BENS 2006-2021, Tabela III)

- Arquivo: `rfb_bens_t3.xlsx`, baixado em 2026-12-01 de
  `.../distribuicao-dos-bens-e-direitos-por-centis-de-2006-a-2021/distribuicao-de-bens-e-direitos-3.xlsx/@@download/file`
  (mesma URL de `ingest.py` e `fontes.csv`, id `RFB_BENS_T3`).
- sha256 `578eb7006433ca7c80d9a4d85dcf1026de47700fa87afa66896972ad145ba7c2`, 771 948 bytes.
- Dataset: `RFB_BENS_CENTIS_T3`.

## Layout conferido no arquivo publicado

- 16 abas, BR7..BR22: aba BR<n> = DIRPF 2000+n = Ano-Calendário 1999+n (AC2006..AC2021).
- Cada aba: 128 linhas × 28 colunas; dados nas linhas 8-128 = **121** linhas: linha 8 = centil 0
  (bens zerados; B=0 e C=0), linhas 9-108 com B = 1..100, linhas 109-118 com C = 1..10
  (centis 101-110), linhas 119-128 com D = 1..10 (centis 111-120). Fora da coluna do centil,
  B/C/D ficam vazias.
- Âncoras exigidas:

| Célula | Texto esperado |
|---|---|
| B3 | `Tabela III - Informações da DIRPF <2000+n> (Ano-Calendário <1999+n>) agrupadas por Centis` |
| B4 | `Classificada pela soma de Bens e Direitos` |
| B5, E5 | `Centil`, `Quantidade de Contribu intes` |
| F5 | `Total de Bens e Direitos` |
| F6, G6, I6 | `Limite superior de Bens e Direitos do Centil`, `Soma de Bens e Direitos do Centil`, `Média de Bens e Direitos do Centil` |
| Z5 | `Dívidas e Ônus` |
| F7, I7 | `[R$]` |
| G7, Z7 | `[R$ milhões]` (G e Z são multiplicados por 1e6, como em `ingest.py`) |

- Nenhuma célula lida (E, F, G, I, Z) vazia ou não numérica nas 16 abas. Em particular, **0**
  células de dívida (Z) vazias: o `(Z or 0) * 1e6` do script nunca substituiu vazio por 0 neste
  arquivo. Se aparecer, o valor 0 é mantido e a linha leva em `notas`
  `celula vazia no original; gravado 0 como no pacote (...)`; a contagem sai no evento
  `dividas_vazias` do log.

## Comparação com `distribuicoes.csv`

| dataset | linhas | diferenças |
|---|---|---|
| RFB_BENS_CENTIS_T3 (16 abas × (1 contagem do centil 0 + 120 × 5)) | 9616 | 0 |

Critério: chave de `chave_unica`, `valor` com tolerância relativa 1e-9, demais colunas iguais
(inclusive `localizacao`, `ano_ref` e `base_preco` = `corrente_<ano>`).
Teste commitado: `data/tests/test_rfb_bens.py` (fixture `br7.xlsx`, aba BR7 recortada).
