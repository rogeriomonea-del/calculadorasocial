# Verificação — fonte `rfb_grandes_numeros`

Planilha "Grandes Números DIRPF 2025 - ano-calendário 2024 - tabelas" (fontes.csv: `RFB_GN_AC2024`),
baixada em 2026-12-01: 19 537 587 bytes, sha256 `11c257af…8334`. Lida com openpyxl `read_only`.
O que a tarefa dizia ("19,5 MB, 22 tabelas: sexo x faixa etária x UF, faixas de SM, bens,
dívidas") bate com o arquivo; a planilha diz "gênero", não "sexo".

## Inventário

23 abas: `Indice` (A1 vazio; B2 título geral; B3..B24 os títulos das 22 tabelas) e `Tab1`..`Tab22`.
Em todas: A1 = título, linha 2 = cabeçalho, dados a partir da linha 3, sem linha de total.
"Valores em R$" em todos os títulos. "Linhas" = linhas de dados; "x" = células com contagem
suprimida pela RFB (só em `qtde_contribuintes`).

| Aba | Título (resumido) | Linhas | Colunas | Categorias (antes de `qtde_contribuintes`) | x |
|---|---|---|---|---|---|
| Tab1 | por tipo de formulário, situação fiscal e UF | 112 | 76 | tipo_formulario, situacao_fiscal, uf | 0 |
| Tab2 | por gênero, tipo da declaração e UF | 161 | 76 | genero, tipo_da_declaracao, uf | 9 |
| **Tab3** | **por gênero, faixa etária e UF** | 629 | 76 | genero, faixa_etaria, uf | 67 |
| Tab4 | por tipo de formulário, UF e faixa de base de cálculo anual | 280 | 76 | tipo_formulario, uf, faixa_base_calculo | 0 |
| Tab5 | por gênero, UF e faixa de base de cálculo em SM | 1149 | 76 | genero, uf, faixa_de_bc_em_sal_minimos | 129 |
| Tab6 | por formulário, UF e faixa de rend. tributáveis em SM | 932 | 76 | tipo_formulario, uf, faixa (trib.) | 47 |
| Tab7 | idem, faixa de tributáveis + exclusivos em SM | 948 | 76 | tipo_formulario, uf, faixa (trib. + excl.) | 29 |
| Tab8 | idem, faixa de rendimentos totais em SM | 952 | 76 | tipo_formulario, uf, faixa (trib. + excl. + isentos) | 3 |
| Tab9 | recebedores de lucros e dividendos, por formulário, UF e faixa de rend. total em SM | 951 | 76 | tipo_formulario, uf, faixa (total) | 2 |
| Tab10 | recebedores de lucros e dividendos, por formulário, UF e ocupação | 6748 | 76 | tipo_formulario, uf, ocupacao_principal | 1025 |
| **Tab11** | **por tipo de formulário e UF** | 56 | 75 | tipo_formulario, uf | 0 |
| Tab12 | por formulário e capital de residência | 54 | 75 | tipo_formulario, descricao | 0 |
| Tab13 | por formulário e município de residência | 11144 | 75 | tipo_formulario, descricao | 0 |
| Tab14 | por formulário e região administrativa do DF | 70 | 75 | tipo_formulario, regiao_administr_df | 0 |
| Tab15 | por formulário, UF e natureza da ocupação | 1288 | 76 | tipo_formulario, uf, natureza_da_ocupacao | 0 |
| Tab16 | por UF e ocupação principal | 3741 | 75 | uf, ocupacao_principal | 35 |
| Tab17 | por UF e faixa de doações e heranças recebidas | 195 | 75 | uf, faixa_doacoes_herancas_recebidos | 4 |
| Tab18 | valor dos rendimentos por tipo (Brasil) | 59 | 3 | Tipo de Rendimento, Detalhe do Rendimento, Valor | — |
| Tab19 | valor dos rendimentos por tipo e faixa de SM (Brasil) | 59 | 19 | Tipo, Detalhe + 17 faixas de SM | — |
| Tab20 | valor dos bens e direitos por grupo, tipo e localização (Brasil) | 62 | 5 | Grupo, Tipo do Bem/Direito, Valor_Brasil, Valor_Exterior | — |
| Tab21 | valor das dívidas e ônus por tipo (Brasil) | 6 | 3 | Tipo de Dívida, Valor | — |
| Tab22 | valor dos pagamentos e doações (Brasil) | 41 | 2 | Tipos de Pagamento/Doação, Valor | — |

Tab1–Tab17 têm, depois das categorias, as mesmas 73 colunas de valores (somas em R$ do grupo):
`qtde_contribuintes`; tributáveis (`rendimento_tributavel_total` e 7 parcelas); tributação
exclusiva (`rend_sujeitos_a_tribut_exclusiva` e 8 parcelas); isentos
(`rend_isentos_e_nao_tributaveis` e 10 parcelas); deduções; base de cálculo; imposto devido,
pago, a pagar e a restituir; `dividas_e_onus`; `doacoe_heranca_recebidos`; `bens_e_direitos`
(e `_bra`, `_ext`); pagamentos efetuados; `doacoes_efetuadas`. Nenhuma tabela traz mediana,
percentil ou distribuição dentro do grupo: só somas e contagens.

Anomalias de layout: Tab20!AI2 e Tab21!AJ2 têm um cabeçalho solto `doacoe_heranca_recebidos`
sem dados abaixo. Tab3 e Tab11 têm 3 e 4 colunas vazias depois do cabeçalho (`max_column` 79).

Categorias da Tab3: gênero ∈ {Feminino, Masculino, Não declarado}; faixa etária ∈ {Até 18 anos,
19 a 30, 31 a 40, 41 a 50, 51 a 60, 61 a 70, 71 a 80, Acima de 80 anos, Inválido}; UF = 27 nomes
(iguais aos da SIDRA) + "Exterior". Nem toda combinação aparece: 26 grupos gênero x faixa (não
há "Não declarado" x "Até 18 anos"); Acre tem 16 linhas, SP 25. Combinação ausente não é
preenchida com zero.

## O que foi extraído (`benchmarks_irpf.parquet`, 4 104 linhas)

Médias por declarante (`soma / qtde_contribuintes`), `estatistica = "media"`,
`rotulo = "referência"`, 6 variáveis por recorte:

| variavel | coluna | Tab3 | Tab11 |
|---|---|---|---|
| rendimento_tributavel | rendimento_tributavel_total | E | D |
| rendimento_tributacao_exclusiva | rend_sujeitos_a_tribut_exclusiva | M | L |
| rendimento_isento | rend_isentos_e_nao_tributaveis | V | U |
| rendimento_total | soma das três acima (o "rendimento total" que define as faixas da Tab8) | E+M+V | D+L+U |
| bens_e_direitos | bens_e_direitos | BC | BB |
| dividas_e_onus | dividas_e_onus | BA | AZ |

Fluxos e estoques não se misturam:

- rendimentos (as quatro primeiras): fluxo do ano, `periodicidade = "fluxo_anual"`,
  `base_preco = "corrente_2024"`;
- `bens_e_direitos` e `dividas_e_onus`: **estoques em 31/12/2024 a valor declarado** (custo de
  aquisição, não valor de mercado), `periodicidade = "estoque_31dez"`,
  `base_preco = "valor_declarado_31dez2024"` e nota dizendo isso;
- `rendimento_total` leva a nota "inclui heranças e doações (isentos); não comparável ao RB4, que
  exclui transferências patrimoniais" (entre as parcelas de
  `rend_isentos_e_nao_tributaveis` está `rend_isentos_transf_heranca`, Tab11!Z).

`fonte = "RFB_GN_AC2024"` (id em fontes.csv) em todas as linhas.

| dataset_id | recortes | linhas |
|---|---|---|
| RFB_GN_AC2024_TAB3 | 629 células gênero x faixa x UF/Exterior, como publicadas | 3 774 |
| RFB_GN_AC2024_TAB3 | Brasil x gênero x faixa (26 grupos): soma das linhas da Tab3 do grupo | 156 |
| RFB_GN_AC2024_TAB11 | 27 UFs + Exterior (gênero e faixa = total): Completo + Simplificado | 168 |
| RFB_GN_AC2024_TAB11 | Brasil (total): soma das 56 linhas | 6 |

- `localizacao` aponta as células: `Tab3!E3/Tab3!D3`, `Tab11!(D3+D31)/(C3+C31)`,
  `Tab3!SUM(E294:E321)/SUM(D294:D321)`.
- 67 células da Tab3 com contagem "x": `n_declarantes` e `valor` nulos, `soma` mantida, nota.
  Elas estão nos grupos Feminino/Masculino "Inválido" e "Não declarado" (exceto "Até 18 anos");
  nesses 10 grupos a média Brasil também fica nula (contagem nacional desconhecida).
  Os 16 grupos Feminino/Masculino x faixa válida não têm supressão: a média Brasil é exata.
- Conferência (checagem `validar`): por UF e variável, a soma das células da Tab3 fecha com a
  Tab11 (diferença ≤ R$ 1); a contagem publicada da Tab3 soma 41 676 375 contra 41 676 499 da
  Tab11 — os 124 declarantes das 67 células "x". O Brasil da Tab3 fecha com o Brasil da Tab11.
- Brasil (Tab11): 41 676 499 declarantes; médias de R$ 74 043,01 tributável, 15 194,45
  exclusiva, 56 866,84 isentos, 146 104,31 total, 466 074,05 bens e direitos, 32 308,96 dívidas.

## O que a planilha NÃO tem

- Total Brasil por gênero x faixa etária: não publicado; o recorte "Brasil" da Tab3 é soma
  das UFs + Exterior feita aqui (e nula onde há "x").
- Bens e direitos por tipo (Tab20) e dívidas por tipo (Tab21) só no total nacional, sem idade,
  gênero ou UF.
- Faixa etária x UF sem gênero, ou gênero x UF sem idade, só por soma da Tab3 (a Tab2 dá gênero
  x UF por tipo de declaração); não extraídos.
- Nenhum percentil, mediana ou limite de faixa por idade/gênero/UF: as faixas de SM (Tab5–Tab9)
  são por UF e formulário (Tab5: por gênero), nunca por idade.
- A faixa etária não diz em que data a idade é medida.
