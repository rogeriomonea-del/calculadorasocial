# Verificações contra a fonte primária

Cada fonte do release tem um registro próprio em `docs/verificacoes/`, com URL, sha256 do arquivo baixado, âncoras de layout e o resultado da conferência.

| Fonte | Registro | Resultado |
|---|---|---|
| RFB centis nacionais, por UF e bens | `verificacoes/rfb_centis_br.md`, `rfb_centis_uf.md`, `rfb_bens.md` | 27.856 linhas reextraídas das planilhas; 0 diferenças para `distribuicoes.csv` |
| SIDRA 7438, Census T6, PIP 100-bin | `verificacoes/sidra_7438.md`, `census_t6.md`, `pip_100bin.md` | 15.392 linhas; 0 diferenças (Census inclui 1974, +10 linhas deliberadas em relação a `distribuicoes.csv`) |
| SIDRA 7526 | `verificacoes/sidra_7526.md` | Em 2025 é igual à 7438 nos 336 pares recorte × percentil |
| IPCA, PTAX, PPC | `verificacoes/conversoes.md` | IPCA reproduz as 9 taxas do pacote; PTAX do Gemini diverge da SGS 3694 nos 7 anos (não usada); PPC confere |
| Mundo 1000-bin | `verificacoes/mundo_1000bin.md` | População em milhões confirmada contra o PIP; medianas BRA/EUA a menos de 0,2% do 100-bin |
| PNADC 2025 | `verificacoes/pnadc_2025.md` | `VD5008 × CO1` reproduz a SIDRA 7438 com desvio máximo de 0,33% |
| SCF 2025 | `verificacoes/scf_2025.md` | Tabela A.2 reproduzida com desvio máximo de 0,13% |
| Grandes Números AC2024 | `verificacoes/rfb_grandes_numeros.md` | Inventário das 22 tabelas; Tab3 fecha com Tab11 |
| Malhas | `verificacoes/malhas.md` | 27 UFs, 177 países |
| SPE 2025 | `verificacoes/spe_2025.md` | 59 de 59 linhas conferidas no PDF e promovidas (5 com `variavel_ordenacao` corrigida para RB4) |

## Linhas do pacote que continuam fora do release

Tudo em `distribuicoes_extraidas_pdf.csv` cuja `verificacao` não começa com "verificado" e que não foi promovido acima: ABEP, UBS, PNAD educação, médias de faixa da PNAD, salário mínimo, `CONV_PTAX_BR`, `CONV_PPP_ICP`, SPE 2022, Census "substituído", faixas do SCF extraídas pelo Gemini.
