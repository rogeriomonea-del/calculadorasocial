# Prompt — Calculadora de Posição Social (Claude Code) · v2

> Descompacte `calculadora-base.zip` na raiz de um repositório novo (`calculadora-posicao-social/`) e cole tudo abaixo da linha numa sessão do Claude Code.

---

## 0. Missão

Construir a **Calculadora de Posição Social**: um produto web multiabas em que a pessoa informa a própria situação (renda pessoal, renda familiar, tamanho da família, idade, sexo, UF, escolaridade, patrimônio e dívidas) e descobre **onde está** em várias distribuições oficiais:
- Brasil (população);
- Brasil (declarantes de IR);
- UF;
- patrimônio;
- EUA;
- mundo.

Cada posição vem com gráficos, resumos e filtros.

O padrão de qualidade é de produto, não de protótipo:
- visual sofisticado e minimalista, na identidade do **Celest.ia**;
- nenhuma cara de "artefato genérico";
- backend que nunca devolve resultado errado sem avisar e nunca trava a interface.

Trabalhe em **fases com portão**. Cada fase termina com:
1. os comandos de verificação rodados e a saída real colada;
2. um resumo curto;
3. uma **parada para minha revisão**.

Não avance de fase sem meu "ok".

---

## 1. Fase 0 — Reconhecimento (sem escrever código de produto)

1. Leia, nesta ordem: `calculadora-base/README.md`, `CORRECOES.md`, `fontes.csv` e as 50 primeiras linhas de `distribuicoes.csv` e `distribuicoes_extraidas_pdf.csv`.
2. **Identidade visual do Celest.ia.** Ela não está documentada fora do código, então não invente paleta, fonte nem tokens.
   - Procure o repositório do Celest.ia nesta máquina (nomes prováveis: `celestia`, `celestia-v2`, `celes.ia`; frontend em Next.js 14 + Tailwind + shadcn/ui, tema escuro por padrão).
   - Extraia de `tailwind.config.*`, `globals.css`, `components.json` e dos componentes de layout:
     - cores (como CSS variables);
     - fontes;
     - raio de borda;
     - sombras e espaçamento;
     - padrão de navegação e estilo dos botões.
   - Grave tudo em `docs/design-tokens-celestia.md`, com o caminho de origem de cada token.
   - Se não encontrar o repositório, **pare e me peça** o caminho, um print ou o `globals.css`.
3. **Skills e plugins de design.** Liste os que estão disponíveis nesta sessão e use os que existirem. Os nomes abaixo são do meu ambiente; confirme se estão aqui:
   - `frontend-design`, `dataviz`;
   - `design-skills:design-elevation`, `design-skills:interaction-design`, `design-skills:accessibility-audit`;
   - `21st:21st-ui` (componentes do 21st.dev);
   - de processo: `superpowers:brainstorming`, `superpowers:writing-plans`, `superpowers:test-driven-development`, `superpowers:verification-before-completion`.

   Carregue cada skill antes da fase em que ela se aplica, e não antes.
4. Entregue `docs/PLANO.md` com:
   - arquitetura;
   - fases;
   - riscos;
   - a lista de skills que vai usar e onde.

**Portão 0:** espere meu ok.

---

## 2. Stack (alinhada ao Celest.ia — confirme na Fase 0 se o repositório mostrar algo diferente)

| Camada | Escolha | Motivo |
|---|---|---|
| Frontend | Next.js (App Router, a mesma versão major do Celest.ia) + TypeScript strict + Tailwind + shadcn/ui | Mesma base visual e de componentes do Celest.ia |
| Estado e dados no cliente | TanStack Query (cache e estados de loading/erro) + estado dos filtros na URL (`nuqs` ou equivalente) | Abas e filtros sem perder estado; links reproduzíveis |
| Gráficos | Apache ECharts (`echarts-for-react`): curvas, barras, mapas coropléticos do Brasil por UF e do mundo, séries temporais | Uma biblioteca para todos os tipos, inclusive mapas; tema customizável com os tokens do Celest.ia |
| Animação | Framer Motion, com moderação | Transições entre abas e entrada dos cartões |
| Backend | Python 3.12 + FastAPI + Pydantic v2 | Mesma stack do Celest.ia; Python lida melhor com o ETL |
| Dados | DuckDB + Parquet (artefatos pré-computados e versionados) | Consultas de milissegundos, sem servidor de banco |
| ETL | CLI em Typer (`calc-data`) com etapas idempotentes | Reprodutível e auditável |
| Contrato | OpenAPI do FastAPI → cliente TS gerado (`openapi-typescript` + `openapi-fetch`) | Front e back nunca divergem de tipo |
| Testes | pytest + hypothesis (back); Vitest + Testing Library (front); Playwright (e2e e regressão visual) | Ver seção 9 |
| Deploy | Docker Compose → Coolify no meu VPS Hostinger, domínio `calculadorasocial.celest-ia.com` | Já é o meu ambiente de deploy |

Estrutura do repositório:

```
calculadora-posicao-social/
├── calculadora-base/          # pacote recebido (não editar; é a fonte da verdade inicial)
├── data/                      # ETL
│   ├── raw/                   # downloads (gitignored), com manifest de checksums
│   ├── staging/               # normalizado
│   ├── release/<versao>/      # Parquet final + manifest.json
│   └── calc_data/             # pacote Python do ETL (CLI Typer)
├── api/                       # FastAPI
│   ├── app/{routers,engine,schemas,services}/
│   └── tests/
├── web/                       # Next.js
│   ├── app/(tabs)/...
│   ├── components/{ui,charts,cards,filters,layout}/
│   ├── lib/{api,format,state}/
│   └── tests/
├── docs/
└── docker-compose.yml
```

---

## 3. Regras de dados (inegociáveis; valem para todas as fases)

1. **Universos separados.** Cada resultado declara seu universo: "entre declarantes de IR", "entre residentes no Brasil", "entre famílias americanas", "no mundo, em US$ PPP". Nenhuma distribuição responde pela outra.
2. **Só `estatistica = limite_superior` posiciona alguém.**
   - Média e mediana de faixa servem só para validar e para os resumos.
   - Soma e participação servem só para os gráficos de concentração (Lorenz).
3. **Interpolação** entre limiares: monotônica, em log(valor).
   - Abaixo do primeiro limiar, interpole a partir de 0.
   - Acima do último limiar real, devolva `"acima de P<último>"` com flag `cauda_aberta=true`, sem extrapolar.
   - Nas linhas 100, 110 e 120 da RFB, o "limite" é o máximo absoluto do grupo: nunca use como corte.
4. **Sem percentil condicional inventado.** Sem distribuição conjunta (ex.: idade × UF), o motor devolve `disponivel=false` com o motivo. Nunca multiplique marginais.
5. **Moeda e tempo explícitos.**
   - SIDRA 7438: preços médios do ano de referência. Deflacione a renda do usuário pelo número-índice do IPCA (BCB SGS 433 → índice encadeado) até a média do ano da distribuição.
   - EUA: US$ constantes de 2025.
   - Mundo (PIP): US$ PPP 2021 por pessoa/dia. Para converter, deflacione a BRL 2021 pelo IPCA e depois divida pelo fator de PPC de consumo privado 2021.
   - Conversão para os EUA: dois modos selecionáveis, PPC (padrão) ou câmbio de mercado (PTAX média anual). O modo ativo aparece sempre na tela.
6. **Rastreabilidade.** Todo número que sai da API leva `dataset_id`, `ano_ref`, `fonte`, `url` e `localizacao`. A interface expõe isso num popover "Fonte".
7. **Dados não verificados.** Linhas de `distribuicoes_extraidas_pdf.csv` cuja coluna `verificacao` não comece com "verificado" ficam **fora do release** até você baixar a fonte primária e conferir. Registre cada conferência em `docs/VERIFICACOES.md`.
8. **Privacidade.**
   - Os valores digitados não são logados nem persistidos no servidor.
   - O link de compartilhamento leva, por padrão, só os filtros. Os valores entram apenas se o usuário marcar "incluir meus valores".

---

## 4. Fase 1 — Pipeline de dados (`data/`)

Comandos da CLI `calc-data`, cada um idempotente e com log estruturado:

1. `fetch`
   - Baixa todas as URLs de `fontes.csv` cujo status seja INGERIDO ou PENDENTE.
   - Grava em `raw/`, com `sha256`, tamanho, data e URL em `raw/manifest.json`.
   - Faz retry com backoff e respeita timeouts.
   - Se uma fonte falhar, o comando segue com as outras e registra a falha. A fonte falha não entra no release.
2. `extract`
   - Porta o `calculadora-base/ingest.py` para o pacote, mantendo **exatamente** a lógica de layout já validada (120 linhas e 60 colunas na RFB; centil hierárquico B/C/D na tabela de bens; `c1019` na SIDRA).
   - Antes de ler qualquer planilha, valide o cabeçalho esperado. Layout mudou → erro explícito, nunca leitura silenciosa.
3. Pendentes, em ordem de prioridade:
   1. **World Bank 1000-bin** (771 MB). Processe em streaming ou com DuckDB direto sobre o CSV e gere a CDF global por ano: 1.000 bins × países, ponderada por população, já ordenada → `release/.../mundo_cdf.parquet` (alvo: < 5 MB).
   2. **SIDRA 7526** (renda das pessoas). Leia antes `https://servicodados.ibge.gov.br/api/v3/agregados/7526/metadados` para descobrir a classificação de percentis.
   3. **Microdados da PNAD Contínua anual (2025).** Confirme a variável de peso no dicionário (o Gemini cita `V1032`, sem verificação). Gere limiares de P1–P99 de renda domiciliar per capita e de renda pessoal **condicionados** a faixa etária × sexo × UF (e Brasil), com o tamanho amostral de cada célula. Células com n < 100 → `disponivel=false`. Valide contra a SIDRA 7438: o P50 do Brasil precisa bater dentro da tolerância de arredondamento.
   4. **SCF 2025 Summary Extract** (`scfp2025excel.zip`). Calcule percentis de patrimônio líquido e de renda por faixa etária usando as 5 imputações e o peso `WGT`, conforme o codebook. Valide contra a Tabela A.2 já verificada.
   5. **Fatores de PPC** (`PA.NUS.PRVT.PP`, Brasil e EUA, 2021 e o ano mais recente) e **PTAX** média anual (BCB SGS). Mostre a fonte.
   6. **Grandes Números AC2024:** médias por idade × sexo × UF, para os benchmarks (não percentil).
   7. **Malhas:** GeoJSON das UFs (API de malhas do IBGE, simplificado) e mundo (Natural Earth 1:110m).
4. `validate` — checagens automáticas que bloqueiam o release:
   - limiares estritamente crescentes por distribuição;
   - soma das contagens = total publicado;
   - nenhum `valor` vazio;
   - moedas e anos coerentes;
   - os testes-ouro da seção 9.1.
5. `build`
   - Escreve `release/<AAAA-MM-DD>/*.parquet` e `manifest.json` (versão, checksums, contagem de linhas por `dataset_id`, data de cada fonte).
   - A API carrega sempre o release ativo, apontado por `release/ACTIVE`.

**Portão 1:** saída de `calc-data validate` e o manifest.

---

## 5. Fase 2 — Motor de cálculo (`api/app/engine/`)

- Funções puras, sem I/O, totalmente testadas:
  - `percentil(valor, distribuicao) -> Resultado`, com `percentil`, `faixa`, `cauda_aberta`, `disponivel`, `motivo`;
  - `inverso(percentil, distribuicao) -> valor`, para "quanto falta para o P90";
  - `deflacionar`, `converter_moeda`, `renda_per_capita`, `renda_diaria_ppp`.
- Um **registro de camadas**. Cada camada declara: universo, unidade, entradas exigidas, conversões e datasets. Adicionar uma camada nova = registrar, sem mexer no núcleo.
- Camadas iniciais:

| Camada | Dataset | Entrada |
|---|---|---|
| `br_populacao_pc` | SIDRA 7438 (BR e UF) | renda familiar mensal ÷ pessoas |
| `br_populacao_pessoal` | SIDRA 7526 / microdados | renda pessoal mensal |
| `br_condicional` | microdados PNAD | renda + idade + sexo + UF |
| `br_irpf` | RFB AC2024, conceito selecionável (padrão RB4), BR e UF | renda pessoal anual total |
| `br_patrimonio_fiscal` | RFB bens T3 (2021, entre quem tem bens > 0) | bens brutos |
| `eua_renda` | Census T6 2025 | renda familiar convertida |
| `eua_patrimonio` | SCF 2025 (geral e por idade) | bens − dívidas |
| `mundo_bem_estar` | CDF 1000-bin (+ PIP Brasil/EUA para as curvas nacionais) | renda per capita diária PPP |
| `benchmarks` | SPE 2025, Grandes Números | idade, sexo (só médias; rotulado "referência", nunca "percentil") |

- Dívida e patrimônio líquido são métricas separadas. Patrimônio líquido negativo é tratado, não descartado.

**Portão 2:** `pytest -q` com os testes da seção 9.1 verdes, e a cobertura do `engine/` ≥ 95%.

---

## 6. Fase 3 — API (`api/`)

Endpoints (todos versionados em `/api/v1`, com respostas tipadas em Pydantic):

| Método | Rota | Função |
|---|---|---|
| POST | `/posicao` | Recebe o perfil + filtros; devolve todas as camadas aplicáveis, cada uma com resultado, metadados de fonte, avisos e `disponivel` |
| GET | `/distribuicoes/{camada}` | Curva pronta para o gráfico (pontos x/y, opcionalmente subamostrados), filtrável por ano, UF, sexo e faixa etária |
| GET | `/concentracao/{camada}` | Pontos de Lorenz e participações (top 1/10/50%) |
| GET | `/mapa/{camada}` | Valor por UF ou país (ex.: P50 por UF; percentil do usuário em cada UF) |
| GET | `/serie/{camada}` | O percentil do usuário ano a ano (deflacionado), para a série temporal |
| GET | `/metadados/fontes`, `/metadados/release` | Catálogo, versão dos dados e data de cada fonte |
| GET | `/saude` | Liveness/readiness, incluindo o release carregado |

Requisitos:
- **Validação de entrada:** limites razoáveis, valores negativos só onde fazem sentido (patrimônio líquido), mensagens de erro em português.
- **Erros** em formato único (`{codigo, mensagem, detalhe, camada}`). Uma camada que falha não derruba as outras: ela volta com `disponivel=false`.
- **Desempenho:** `/posicao` com p95 < 150 ms no VPS. Release carregado em memória no startup, com cache LRU nas curvas e `ETag` nos GETs.
- **Operação:** rate limit leve por IP; CORS restrito ao domínio; logs sem os valores do usuário.
- **Cliente:** gerar o cliente TypeScript a partir do OpenAPI a cada mudança (script `pnpm gen:api`). O front nunca escreve tipos de API à mão.

**Portão 3:** suíte de contrato (schemathesis contra o OpenAPI) + medição de latência.

---

## 7. Fase 4 — Sistema de design (antes de qualquer tela)

1. Carregue `frontend-design` e `design-skills:design-elevation`, se disponíveis.
2. Converta `docs/design-tokens-celestia.md` em tokens do Tailwind e CSS variables (tema escuro padrão; tema claro só se o Celest.ia tiver).
3. Monte uma página interna `/_design` com todos os componentes e estados (hover, focus, disabled, loading, erro, vazio):
   - botões (primário, secundário, fantasma, ícone, segmentado);
   - inputs monetários (máscara BRL/USD, separador brasileiro);
   - slider de idade;
   - seletor de UF com busca;
   - chips de filtro;
   - tabs;
   - cartões de resultado;
   - popover de fonte;
   - skeletons;
   - toasts.
4. Tema do ECharts derivado dos mesmos tokens (fundo, grade, tipografia, paleta categórica e sequencial). Se a skill `dataviz` existir, use-a para validar o contraste da paleta.
5. Critérios contra a "cara de artefato genérico":
   - nada de gradientes roxos padrão, nem de cartões com sombra genérica e borda arredondada em tudo;
   - tipografia com hierarquia clara e números tabulares (`font-variant-numeric: tabular-nums`) em todo valor;
   - grid consistente;
   - microinterações discretas (o número do percentil "conta" até o valor; a transição de aba preserva o layout);
   - foco visível e contraste AA.

**Portão 4:** screenshots da `/_design` (desktop 1440 px e mobile 390 px).

---

## 8. Fase 5 — Produto (abas, filtros, gráficos, resumos)

### 8.1 Layout

- **Desktop:** barra lateral (ou topo, conforme o padrão do Celest.ia) com as abas; painel de perfil fixo à esquerda (recolhível); conteúdo à direita.
- **Mobile:** perfil em sheet inferior; abas em barra rolável.
- O perfil é preenchido uma vez e vale para todas as abas. Campos opcionais em branco desligam as camadas que dependem deles, com a explicação "preencha X para ver isto".

### 8.2 Abas

| Aba | Conteúdo principal |
|---|---|
| **Resumo** | Cartão-herói com a posição principal; grade de cartões, um por camada (percentil, frase direta, universo, ano); radar ou barras horizontais comparando os percentis em todos os universos; resumo textual |
| **Brasil** | Posição na população (renda per capita e pessoal); curva de distribuição com o marcador do usuário; Lorenz; "quanto falta para P75/P90/P99"; série temporal 2012–2025 (o mesmo poder de compra em cada ano) |
| **Por UF** | Mapa coroplético (P50 por UF, ou o percentil do usuário se morasse em cada UF); ranking de UFs em barras; comparação lado a lado de até 3 UFs |
| **Declarantes de IR** | Seletor de conceito (RTB, RB1…RB10, com a explicação de cada um; padrão RB4); posição BR e UF; zoom do topo (P99 → P99,99); composição da renda por centil (salário × lucros e dividendos × isentos) |
| **Patrimônio** | Patrimônio fiscal entre declarantes (2021, com aviso); patrimônio líquido e dívida separados; comparação com o SCF por idade |
| **Idade e perfil** | Percentil condicional (microdados) quando disponível; benchmarks por idade e sexo (rotulados como referência); curva "posição ao longo do ciclo de vida" |
| **EUA** | Renda domiciliar e patrimônio; seletor de conversão PPC/câmbio; equivalente em dólares com explicação |
| **Mundo** | Percentil global de bem-estar; mapa-múndi (renda per capita diária equivalente por país ou a posição nacional do usuário); curva global com o marcador |
| **Comparar** | Até 3 cenários lado a lado (ex.: "eu hoje", "eu com +30% de renda", "casal") com o delta de percentil por camada |
| **Metodologia e fontes** | Tabela de fontes com data, versão do release, links; regras da seção 3 em linguagem simples; correções conhecidas (`CORRECOES.md`) |

### 8.3 Filtros (barra fixa no topo do conteúdo, todos refletidos na URL)

- Ano de referência (anos disponíveis por camada; padrão = o mais recente).
- Recorte geográfico: Brasil, UF, comparar UFs.
- Unidade de renda: pessoal, domiciliar total, per capita.
- Conceito de renda IR: RTB a RB10.
- Faixa etária e sexo (aplicam-se às camadas condicionais e aos benchmarks).
- Moeda e conversão: BRL, USD PPC, USD câmbio.
- Escala do gráfico: linear ou log.
- Modo de exibição: percentil, "acima de N pessoas", posição em população equivalente ("se o Brasil tivesse 100 pessoas…").
- Busca no topo (command palette `⌘K`) para pular para aba, UF, conceito ou fonte.

### 8.4 Modos de visualização (alternáveis por gráfico)

- Curva de distribuição (CDF) com o marcador do usuário e as linhas P50/P90/P99.
- Histograma ou densidade por faixas.
- Curva de Lorenz com a área de concentração.
- Barras de ranking (UFs, países, camadas).
- Mapas coropléticos (Brasil por UF; mundo).
- Série temporal.
- "100 pessoas" (pictograma da posição).
- Tabela com os dados do gráfico + exportar CSV.
- Exportar cada gráfico em PNG e o relatório completo em PDF (gerado no cliente).

### 8.5 Resumos

- Texto gerado **de forma determinística por templates** a partir dos números calculados. Sem LLM em tempo de execução.
- Exemplos: "Sua renda per capita está acima de 87% dos residentes de São Paulo (2025)"; "Para chegar ao P90 da sua UF faltam R$ X por mês por pessoa".
- Cada frase cita o universo e o ano.
- Avisos (cauda aberta, camada indisponível, dado de 2021) aparecem junto do resultado, nunca escondidos em rodapé.

### 8.6 Estados obrigatórios

Para cada aba e cada gráfico, cobrir:
- loading (skeleton com o formato do gráfico);
- vazio (perfil incompleto);
- erro parcial (uma camada falhou);
- erro total (API fora), com retry;
- cauda aberta;
- indisponível.

**Portão 5:** a cada 2–3 abas prontas, screenshots + e2e verdes. Não entregue todas as abas de uma vez.

---

## 9. Qualidade

### 9.1 Testes-ouro do motor (devem passar exatamente)

| Dataset | Valor | Resultado esperado |
|---|---|---|
| `RFB_CENTIS_AC2024_RB4`, Brasil | R$ 65.677,09/ano | P50 |
| | R$ 241.692,83 | P90 |
| | R$ 1.027.602,90 | P99 |
| `IBGE_SIDRA_7438`, Brasil 2025 | R$ 1.490/mês per capita | P50 |
| | R$ 4.609 | P90 |
| | R$ 15.214 | P99 |
| `IBGE_SIDRA_7438`, São Paulo 2025 | R$ 1.797 | P50 |
| `CENSUS_P60_289_T6`, 2025 | US$ 87.460 | P50 |
| | US$ 261.300 | P90 |
| `FED_SCF_2025_NW_CUT` | US$ 215.900 | P50 |
| | US$ 2.539.200 | P90 |
| `RFB_BENS_CENTIS_T3`, 2021 | R$ 120.101,19 | P50 |
| | R$ 906.500 | P90 |

Casos de borda:
- Valor acima do máximo → `cauda_aberta=true`, sem número extrapolado.
- Combinação sem distribuição conjunta → `disponivel=false`.

### 9.2 Testes de propriedade (hypothesis)

- O percentil é monotônico no valor.
- `inverso(percentil(x)) ≈ x` dentro da faixa.
- O percentil fica sempre em [0, 100].
- A deflação de ida e volta preserva o valor.

### 9.3 Frontend

- **Vitest:** formatação BRL/USD, parse dos inputs, serialização do estado na URL.
- **Playwright:**
  - fluxo completo (perfil → todas as abas);
  - troca de filtros;
  - compartilhamento por link;
  - estado de API fora;
  - regressão visual com screenshots das abas em 1440 px e 390 px.
- **Acessibilidade:** `axe` sem violações sérias; navegação completa por teclado. Se `design-skills:accessibility-audit` existir, rode-a no Portão 5.
- **Desempenho:** Lighthouse mobile ≥ 90 em performance e acessibilidade; LCP < 2,5 s; ECharts importado por módulo (tree-shaking), mapas carregados sob demanda.

### 9.4 CI

GitHub Actions com lint (ruff, eslint), typecheck (mypy, tsc), testes back e front, `calc-data validate`, build do Docker e e2e. Um PR só entra com tudo verde.

---

## 10. Fase 6 — Deploy

1. `docker-compose.yml`:
   - `api` (uvicorn com workers, healthcheck em `/api/v1/saude`);
   - `web` (Next.js standalone);
   - o release de dados como volume read-only.
2. Deploy pelo Coolify no VPS, domínio `calculadorasocial.celest-ia.com`, HTTPS automático.
3. **Atualização de dados:** `calc-data fetch && validate && build` gera um release novo, e só então `ACTIVE` passa a apontar para ele. Se o `validate` falhar, o release anterior continua ativo.
4. Monitoramento mínimo: healthcheck no Coolify; log de erros da API sem os payloads.

**Portão 6:** URL no ar + checklist de smoke test (todas as abas, filtros, export, link compartilhado).

---

## 11. Forma de trabalhar

- Uma fatia por vez, com teste antes da implementação no motor e na API.
- **Nunca declare uma fase pronta sem a saída real dos comandos de verificação.**
- Se uma fonte, layout ou número divergir do pacote, **pare e me mostre a divergência** com os dois valores. Não resolva em silêncio.
- Commits pequenos, com mensagens claras, num branch por fase.
