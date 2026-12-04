# Verificação: `rfb_centis_uf` (centis RB4 por UF AC2024)

- Arquivo: `rfb_centis_rb4_uf_ac2024.xlsx`, baixado em 2026-12-01 de
  `.../distribuicao-de-renda-por-centis-estudo-ampliado-2017-a-2023/2024/centis-rb4-ufv-ac2024.xlsx/@@download/file`
  (mesma URL de `ingest.py` e `fontes.csv`, id `RFB_CENTIS_RB4_UF_AC2024`).
- sha256 `7347df93a59f6fb999d39e6c673daf27a6a5b1c316206efa491f502dc55a576c`, 2 286 518 bytes.
- Dataset: `RFB_CENTIS_AC2024_RB4_UF`.

## Layout conferido no arquivo publicado

- 28 abas, nesta ordem: ACV, ALV, AMV, APV, BAV, CEV, DFV, ESV, GOV, MAV, MGV, MSV, MTV, PAV, PBV,
  PEV, PIV, PRV, RJV, RNV, ROV, RRV, RSV, SCV, SEV, SPV, TOV, EXV (EXV = declarantes no exterior).
- Cada aba tem o layout da aba BRV nacional: 127 linhas × 61 colunas, dados nas linhas 8-127,
  coluna B = centil 1..120 em ordem.
- Âncoras exigidas: as mesmas de `rfb_centis_br` com conceito RB4, e a linha 3 nomeando a UF da aba:
  `Tabela V - Informações da DIRPF 2025 (Ano-Calendário 2024) agrupadas por Centis para <local>`,
  com `<local>` conferido aba a aba (ex.: `o Estado do Acre`, `o Distrito Federal`,
  `o Estado de Rio Grande do Norte`, `o Exterior`; lista completa em `LOCAIS` no módulo).
- Nenhuma célula lida (B, C, E, H) vazia ou não numérica nas 28 abas.

## Comparação com `distribuicoes.csv`

| dataset | linhas | diferenças |
|---|---|---|
| RFB_CENTIS_AC2024_RB4_UF (28 abas × 120 centis × 3 estatísticas) | 10080 | 0 |

Critério: chave de `chave_unica`, `valor` com tolerância relativa 1e-9, demais colunas iguais
(inclusive `localizacao` e `recorte_geo` = `Exterior (residentes no exterior)` na aba EXV).
Teste commitado: `data/tests/test_rfb_centis_uf.py` (fixture `acv_exv.xlsx`, abas ACV e EXV recortadas).
