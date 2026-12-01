# Calculadora de Posição Social — Plano mestre

**Objetivo:** produto web multiabas que posiciona a pessoa em distribuições oficiais (Brasil população, declarantes de IR, UF, patrimônio, EUA, mundo), com padrão de produto e identidade do Celest.ia.

**Especificação:** `PROMPT_CLAUDE_CODE.md` (seções 0 a 11). Este plano não a repete; registra o que o reconhecimento encontrou, as decisões que dependem de você e como cada fase será executada.

**Estado:** Fase 1 concluída em 2026-12-01, aguardando o Portão 1. Release `2026-12-01` em `data/release/`; conferências em `docs/VERIFICACOES.md`. Cada fase seguinte começa com um plano de tarefas próprio (teste antes da implementação) em `docs/planos/fase-N.md`, escrito só depois do seu ok no portão anterior.

---

## 1. O que o reconhecimento encontrou

Trabalho feito por 9 agentes somente-leitura; os tokens de design e os testes-ouro foram reconferidos por um segundo agente com método independente.

### 1.1 Divergências que precisam da sua decisão

| # | O briefing diz | O que existe | Proposta |
|---|---|---|---|
| D1 | Celest.ia é Next.js 14 + shadcn, **tema escuro** por padrão | Nenhum front-end do repositório é as duas coisas. O único Next.js 14 (`painel_demo`) é **claro**; o único escuro é um Vite de 2025 com gradientes roxos. Detalhes em `docs/design-tokens-celestia.md` | Usar os tokens do `painel_demo`. Tema: você escolhe entre A (claro, fiel), B (escuro derivado por mim) ou C (me aponta outro repositório/print) |
| D2 | Pacote em `calculadora-base/`, repositório `calculadora-posicao-social/` | Os 7 arquivos estão na **raiz** do repositório `calculadorasocial` | Decidido: ficam na raiz (ver seção 6) |
| D3 | SIDRA 7526 = "renda das pessoas" (camada `br_populacao_pessoal`) | A 7526 é a **mesma** renda domiciliar per capita da 7438, só que a preços médios do último ano (2025). Mesma classificação `c1019`, P5–P99. Brasil 2025 é idêntico nas duas (P50 1.490, P90 4.609, P99 15.214) | `br_populacao_pessoal` sai só dos microdados da PNADC. A 7526 entra como validação cruzada da nossa deflação pelo IPCA na série temporal |
| D4 | `validate` exige limiares **estritamente crescentes** | 58 de 607 séries não são (24 sem contar as linhas-máximo 100/110/120). Causas reais: limiar zero nos primeiros centis (RB9 tem 93 centis em zero, RB5 84, RB10 45), valores redondos repetidos nos bens, e 2013/2017 em dobro no Census | Regra: não decrescente; empates viram um platô. Quem está exatamente no valor do platô recebe o **maior** percentil do platô e o resultado traz `faixa` com os dois extremos. Decréscimo continua bloqueando o release |
| D5 | Interpolação "em log(valor)", a partir de 0 abaixo do primeiro limiar | log(0) não existe | Abaixo do primeiro limiar positivo, interpolação **linear** de (0, P0) até ele; daí em diante, log |
| D6 | Deflacionar pelo número-índice do IPCA (SGS 433) | O CSV só tem variação **anual** de 2017 a 2025 (9 linhas). Falta a série mensal e faltam 2006–2016, necessários para bens (2006–2021) e SIDRA (2012–2025) | Fase 1 baixa a SGS 433 mensal completa e gera o índice encadeado. A série responde até out/2026 |
| D7 | Census 2013 e 2017 | Cada ano aparece duas vezes na planilha (quebra de série), com valores diferentes (2013 P50: 71.670 e 69.470) | Manter a versão da metodologia nova (a que se liga aos anos seguintes) e registrar a outra como nota. Confirmo qual é qual nas notas de rodapé da planilha antes de fixar |
| D8 | Benchmarks vêm de "SPE 2025" | As 23 linhas da SPE têm `verificacao` começando com "parcial" ou "nao verificado": pela regra 7 ficam **fora** do release | Fase 1 baixa o PDF da SPE, confere linha a linha e registra em `docs/VERIFICACOES.md`. O que não bater não entra |
| D9 | Skill `frontend-design` | Não está instalada nesta sessão | Usar `design-skills:design-systems` e `design-skills:design-elevation` no lugar |

### 1.2 Confirmado

- **Testes-ouro:** os 13 batem com os CSVs por dois métodos independentes. Onze estão em `distribuicoes.csv`; os dois do SCF estão em `distribuicoes_extraidas_pdf.csv` com `verificacao = "verificado: Tabela A.2 do scf26.pdf"`. Três cuidados para o motor: comparar como número (o P99 da RB4 está gravado `1027602.9`); filtrar por `dataset_id` exato (o Census 2025 também existe num dataset "substituido" do CSV de PDF); e, no SCF, filtrar `variavel = net_worth`.
- **Volume:** `distribuicoes.csv` tem 43.267 linhas em 17 datasets. O CSV de PDF tem 354 linhas em 31 datasets, das quais só 42 linhas (6 datasets: 5 do SCF e o IPCA) entram no release hoje.
- **Fontes:** todas as URLs de `fontes.csv` e todos os pendentes da Fase 1 respondem deste ambiente. Nenhum host bloqueado.
- **PPC:** a API do Banco Mundial responde. `PA.NUS.PRVT.PP` do Brasil = **2,44986 em 2021** e 2,58149 em 2025; EUA = 1. O "2,55" do Gemini é outro indicador (`PA.NUS.PPP`, base PIB).
- **PTAX média anual:** SGS **3694** (2024 = 5,3920; 2025 = 5,5855), conferida contra a média dos diários da SGS 1. A 3698 é mensal. O nome oficial da 3694 não pôde ser lido no catálogo do BCB; a identificação é pela conferência numérica.
- **PNADC:** peso `V1032` confirmado no dicionário de 2025. Arquivo mais recente: `PNADC_2025_visita1_20260923.zip` (181 MB). 2020 e 2021 só existem na visita 5.
- **SCF:** `scfp2025excel.zip` (2,1 MB) e `scf26.pdf` (10,2 MB) localizados.
- **Deploy:** Coolify 4.7.10 no VPS Hostinger KVM 8 (8 vCPU, 32 GB, IP 82.112.244.246). Há precedente de stack docker-compose com subdomínio e HTTPS (`cfo.celestiaflights.com`). `celest-ia.com` está na conta, mas aponta para uma página de domínio estacionado; não existe registro `calculadorasocial`.
- **Ambiente:** Python 3.12.3, uv, Node 22, pnpm e Docker (cliente) presentes. DuckDB, pyarrow e xlrd são instaláveis pelo PyPI.

### 1.3 Limites dos dados que a interface vai ter de mostrar

| Camada | Limite | Consequência |
|---|---|---|
| SIDRA 7438 | Só 12 pontos: P5, P10, P20…P90, P95, P99 | Acima de P99 é cauda aberta; a curva entre pontos é interpolada |
| Census T6 | Só P10–P90 e P95 | Acima de P95 é cauda aberta até os microdados ou outra tabela entrarem |
| SCF A.2 | Só P25, P50, P75, P90 | Percentis finos de patrimônio dependem do Summary Extract (Fase 1, item 4) |
| RFB bens | P50 é entre declarantes **com bens > 0**; 34,9% dos declarantes de 2021 têm bens zerados | A camada declara esse universo; um percentil entre todos os declarantes é outro número e será rotulado como tal |
| RFB centis | Linhas 100/110/120 trazem o máximo do grupo (RB4: R$ 3,73 bilhões) | Último corte real é P99,99; acima disso, "top 0,01%" sem número |
| PIP nacional | Brasil sem 1991, 1994, 2000 e 2010 | Série temporal com lacunas explícitas |
| Chaves | SIDRA usa nome da UF, RFB usa sigla, a malha do IBGE só tem `codarea`; BRA e EUA compartilham `recorte_geo = national` no PIP | Tabela única de UFs (código, sigla, nome) e `pais` sempre na chave |

---

## 2. Arquitetura

Stack conforme a seção 2 do briefing, com as versões confirmadas no `painel_demo`: Next.js 14.2 (App Router), React 18.3, Tailwind 3.4, Radix + cva + `tailwind-merge`, lucide. O que muda em relação ao `painel_demo`: ECharts no lugar de Recharts (pedido do briefing) e cores como CSS variables.

```
fontes oficiais ──fetch──> data/raw (sha256) ──extract──> data/staging
                                                   │
                                           validate (bloqueia)
                                                   │
                                  data/release/<data>/*.parquet + manifest.json
                                                   │  release/ACTIVE
                                                   ▼
        api/app/services (carrega o release em memória no startup)
                    │
        api/app/engine (funções puras + registro de camadas)
                    │
        api/app/routers  /api/v1  ──OpenAPI──>  web/lib/api (cliente gerado)
                                                   │
                              web: TanStack Query + filtros na URL + ECharts
```

Decisões de fronteira:

- **O motor não lê arquivo.** Recebe distribuições já carregadas (limiares ordenados + metadados de fonte) e devolve `Resultado`. Isso é o que torna a cobertura de 95% e os testes de propriedade viáveis.
- **Uma distribuição = uma chave completa:** `dataset_id, pais, recorte_geo, ano_ref, variavel` e, quando houver, `faixa_idade, sexo`. A chave é validada como única no `validate`.
- **Toda conversão (IPCA, PPC, PTAX) é uma tabela do release**, com a própria fonte. O motor recebe o fator; não o calcula a partir de constantes no código.
- **Camada que falha devolve `disponivel=false` com motivo**; nunca derruba as demais nem devolve número parcial.
- **Privacidade por construção:** `/posicao` é POST sem log de corpo; o link compartilhado serializa só filtros, salvo opção explícita.

Estrutura de pastas: a da seção 2 do briefing, com a raiz sendo este repositório.

---

## 3. Fases

Cada fase vive num branch próprio, termina com a saída real dos comandos de verificação e para para sua revisão.

| Fase | Entrega | Portão (comando e critério) | Skills |
|---|---|---|---|
| 0 | Este plano e `docs/design-tokens-celestia.md` | Sua leitura e as decisões D1–D9 | `superpowers:writing-plans` |
| 1 | CLI `calc-data` (fetch, extract, validate, build); pendentes na ordem do briefing; `docs/VERIFICACOES.md` | `calc-data validate` verde + `manifest.json` | `superpowers:test-driven-development`, `superpowers:verification-before-completion` |
| 2 | `api/app/engine/`: percentil, inverso, deflação, conversões, registro de camadas | `pytest -q` com os 13 testes-ouro e os casos de borda; cobertura do `engine/` ≥ 95% | `superpowers:test-driven-development` |
| 3 | API `/api/v1`, cliente TS gerado | schemathesis contra o OpenAPI + p95 de `/posicao` < 150 ms | `superpowers:test-driven-development` |
| 4 | Tokens, componentes, tema do ECharts, página `/_design` | Screenshots em 1440 px e 390 px | `design-skills:design-systems`, `design-skills:design-elevation`, `21st:21st-ui`, `dataviz` |
| 5 | Dez abas, filtros, resumos, estados; entregue em lotes de 2–3 abas | Screenshots + e2e verdes por lote; `axe` e Lighthouse no último | `design-skills:interaction-design`, `dataviz`, `design-skills:accessibility-audit` |
| 6 | Compose, Coolify, DNS, rotina de atualização de dados | URL no ar + checklist de smoke test | `hostinger:deploy-to-hosting` se couber; `superpowers:verification-before-completion` |

Ordem dos lotes da Fase 5: (1) Resumo, Brasil, Metodologia; (2) Por UF, Declarantes de IR, Patrimônio; (3) Idade e perfil, EUA, Mundo; (4) Comparar, exportações, command palette.

A CI (seção 9.4) entra na Fase 1 com lint, typecheck e testes do que existir, e cresce a cada fase.

### Fase 1 em detalhe (a próxima)

Ordem de trabalho, do que destrava os testes-ouro para o que é mais pesado:

1. Esqueleto do pacote `calc_data` com Typer; CI mínima.
2. `fetch` com manifest, retry e falha isolada por fonte.
3. `extract` portando o `ingest.py` bloco a bloco. O script hoje **não lê nenhum cabeçalho** (colunas E, F, H, W, AR, AS, BH por posição; filtros `isinstance` que descartam linhas em silêncio; dívida vazia vira 0). Antes de portar, levanto os textos reais das linhas 1–7 de cada planilha para servirem de âncora, e o teste de aceitação é: a saída do `extract` reproduz `distribuicoes.csv` linha a linha.
4. IPCA mensal → índice; PPC; PTAX.
5. `validate` com as regras da seção 4.4 (ajustadas por D4) e os testes-ouro.
6. `build` e `release/ACTIVE`.
7. Pendentes pesados: 1000-bin (809 MB, DuckDB direto no CSV), PNADC 2025, SCF Summary Extract, Grandes Números, malhas.
8. Conferência das linhas não verificadas que o produto usa (SPE primeiro).

---

## 4. Riscos

| Risco | Probabilidade | Efeito | Mitigação |
|---|---|---|---|
| Identidade visual errada (D1) | alta sem sua resposta | Retrabalho de toda a Fase 4 | Decidir no Portão 0; tokens como CSS variables tornam a troca de tema barata |
| A renda per capita dos microdados não reproduz a SIDRA 7438 | média | Camada condicional sem validação | O dicionário tem quatro candidatas (`VD5008`, `VD5011`, `VD5002`, `VD5005`); testar as quatro contra P50 = 1.490 e parar com os valores lado a lado se nenhuma bater |
| Células idade × sexo × UF com n < 100 | certa em UFs pequenas | Muitas combinações indisponíveis | Faixas etárias largas; mensagem com o motivo; nunca multiplicar marginais |
| Layout de planilha muda numa atualização | média | Leitura silenciosa errada | Âncoras de cabeçalho obrigatórias no `extract`; release anterior continua ativo se o `validate` falhar |
| SCF: 5 imputações e peso `WGT` | média | Percentis de patrimônio errados | Validar contra a Tabela A.2 (P25, P50, P75, P90) antes de publicar qualquer percentil por idade |
| 1000-bin de 809 MB | baixa | Tempo e disco | Há 60 GB livres e 15 GB de RAM; DuckDB lê em streaming; alvo < 5 MB em Parquet |
| Platôs em zero (RB5, RB9, RB10) confundem o usuário | alta | "Renda 0 = P93" parece erro | Texto próprio para platô; RB4 como padrão, onde só o centil 1 é zero |
| Docker indisponível neste ambiente | média | Build de imagem não testável aqui | Build na CI do GitHub; aqui, rodar API e web direto |
| DNS de `celest-ia.com` | certa | Deploy bloqueado | Criar o registro A `calculadorasocial` → 82.112.244.246 na Fase 6, com sua confirmação (é escrita em produção) |
| Lighthouse mobile ≥ 90 com ECharts e mapas | média | Portão 5 falha | Import por módulo, mapas sob demanda, GeoJSON simplificado (UFs: 98 KB) |

---

## 5. Decisões que peço no Portão 0

1. **D1, tema:** A (claro, fiel ao `painel_demo`), B (escuro derivado) ou C (outro repositório/print)?
2. **D3:** confirma `br_populacao_pessoal` só por microdados e a 7526 como validação?
3. **D4 e D5:** confirma a regra de platô e a interpolação linear abaixo do primeiro limiar?
4. **D2:** posso mover o pacote para `calculadora-base/`?
5. **Renda pessoal na PNADC:** qual conceito é o padrão — `VD4052` (todas as fontes, habitual do trabalho + efetivo das demais) ou `VD4019` (só trabalho, habitual)? Recomendo `VD4052`, que é o conceito mais próximo de "renda pessoal total" que o usuário digita.

---

## 6. Decisões do Portão 0 (2026-12-01)

| # | Decisão |
|---|---|
| D1 | **Tema escuro (opção B).** Derivado por mim: neutros slate do front-end legado como base escura, marca indigo e paleta de gráficos do `painel_demo`. Será apresentado como derivação na Fase 4, não como token extraído |
| D2 | **Não mover os arquivos.** O pacote-base fica na raiz como está; este repositório é a calculadora social. Nada de pasta `calculadora-base/` |
| D3 | Renda pessoal só por microdados da PNADC. A deflação oficial continua pelo IPCA (regra 5); a SIDRA 7526, que o IBGE deflaciona com índices regionais, entra só como validação cruzada. Se a diferença entre as duas passar de 2% em alguma UF, isso vira aviso na série temporal em vez de ficar escondido |
| D4, D5 | Aprovadas: platô recebe o maior percentil com a faixa indicada; interpolação linear abaixo do primeiro limiar positivo |
| Renda pessoal | `VD4052` (todas as fontes) |
| Branch | O ambiente desta sessão só permite publicar em `claude/modest-wozniak-rlu8o4`; as fases ficam separadas por commits e pelo histórico do PR, não por branch |
