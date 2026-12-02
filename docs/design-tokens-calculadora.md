# Tokens de design da Calculadora social

Tema **escuro derivado**, decidido pelo dono do produto no Portão 0 (opção B de `design-tokens-celestia.md`). Base: candidato `painel_demo` do Celest.ia (Next 14.2, Tailwind 3.4, padrão shadcn, Inter, raio `xl` 0,875rem, cartões com borda de 1 px, nav de topo com pills, paleta de gráficos, `profit`/`loss`, `tabular-nums`) e neutros slate do frontend legado.

Implementação: `web/app/globals.css` (CSS variables em canais RGB, só `:root`, sem tema claro), `web/tailwind.config.ts` (mapeamento semântico) e `web/lib/design/tokens.ts` (registro lido pela página `/_design`). O teste `web/tests/unit/tokens.test.ts` falha se os três divergirem deste documento ou se algum par declarado ficar abaixo do contraste mínimo.

Convenção da coluna **origem**: "extraído de …" = valor que existe no Celest.ia (`painel_demo` = `REF` da seção 1; "legado" = candidato 3); "derivado: …" = valor criado aqui, com o motivo. Razões de contraste citadas são WCAG 2.x sobre `background` (#0f172a) salvo indicação.

## Cores

### Superfícies e linhas

| token | valor | origem |
|---|---|---|
| `background` | `#0f172a` | extraído de `foreground` do painel_demo (#0f172a), invertido para fundo; é também o fundo do legado |
| `surface` | `#1e293b` | extraído do legado (#1e293b, slate-800); ocupa o papel de `surface`/`card` do painel_demo |
| `surface-raised` | `#283548` | derivado: ponto médio entre `surface` e `border`; no escuro a elevação vem da luminosidade, não da sombra |
| `border` | `#334155` | extraído do legado (#334155, slate-700); papel de `border` do painel_demo |
| `input` | `#64748b` | extraído de `muted.foreground` do painel_demo (#64748b), reaproveitado como borda de campo: precisa de 3:1 (WCAG 1.4.11) e `border` dá só 1,72:1 (3,75:1 sobre `background`, 3,07:1 sobre `surface`) |
| `ring` | `#f8fafc` | derivado: o `ring` do painel_demo (#4f46e5) dá 2,84:1 no escuro, e indigo-400 (#818cf8) some sobre o botão primário, que tem a mesma cor; o anel passa a ser o `foreground`, com recuo de 2 px na cor do fundo |
| `muted` | `#283548` | derivado: mesmo valor de `surface-raised`, papel de preenchimento neutro (hover, trilho de aba) como `muted` #f1f5f9 do painel_demo |

### Texto

| token | valor | origem |
|---|---|---|
| `foreground` | `#f8fafc` | extraído de `background` do painel_demo (#f8fafc), invertido para texto; é também o texto do legado |
| `foreground-soft` | `#cbd5e1` | extraído do legado (texto #cbd5e1) e de `input`/scrollbar do painel_demo; corpo de texto longo, um degrau abaixo do branco para reduzir brilho |
| `muted-foreground` | `#94a3b8` | derivado: slate-400 no papel de `muted.foreground` (#64748b) do painel_demo; #64748b dá 3,75:1, abaixo de AA; #94a3b8 dá 6,96:1 (4,84:1 sobre `surface-raised`) |

### Marca

| token | valor | origem |
|---|---|---|
| `primary` | `#818cf8` | derivado: `primary` do painel_demo (#4f46e5, indigo-600) clareado para indigo-400 para funcionar como texto e preenchimento no escuro (5,98:1; 4,90:1 sobre `surface`) |
| `primary-foreground` | `#0f172a` | derivado: texto escuro sobre o indigo claro (5,98:1); o branco do painel_demo daria 2,98:1 |
| `secondary` | `#283548` | derivado: neutro (igual a `surface-raised`); o indigo-950 espelhado do painel_demo fazia a marca aparecer em tudo e deixava o botão secundário com 1,1:1 sobre o fundo |
| `secondary-foreground` | `#f8fafc` | derivado: `foreground` sobre `secondary` |
| `accent` | `#283548` | derivado: neutro, como `secondary`; realce de item em menu e paleta |
| `accent-foreground` | `#f8fafc` | derivado: `foreground` sobre `accent` |

### Estados

| token | valor | origem |
|---|---|---|
| `destructive` | `#fb7185` | derivado: `destructive` do painel_demo (#e11d48, rose-600) clareado para rose-400; #e11d48 dá 3,80:1 como texto |
| `destructive-foreground` | `#0f172a` | derivado: texto escuro sobre rose-400 (6,63:1) |
| `success` | `#34d399` | derivado: `profit` do painel_demo (#059669, emerald-600) clareado para emerald-400; o painel_demo não tem `success`, e #059669 dá 4,74:1 sobre o fundo mas só 3,9:1 sobre `surface` |
| `success-foreground` | `#0f172a` | derivado: texto escuro sobre emerald-400 (9,29:1) |
| `warning` | `#fbbf24` | derivado: âmbar dos avisos do painel_demo (`text-amber-600`, #d97706) clareado para amber-400 (10,69:1) |
| `warning-foreground` | `#0f172a` | derivado: texto escuro sobre amber-400 |
| `profit` | `#34d399` | derivado: `profit` do painel_demo (#059669) clareado para emerald-400; igual a `success` |
| `loss` | `#fb7185` | derivado: `loss` do painel_demo (#e11d48) clareado para rose-400; igual a `destructive` |

### Gráficos (categórica, atribuída por índice)

Matizes do painel_demo (`chart.1`–`chart.6`: #4f46e5, #d97706, #7c3aed, #0891b2, #e11d48, #059669) validados com o método da skill `dataviz` (`validate_palette.js`, modo escuro, OKLab ×100, simulação Machado 2009). A primeira versão (tons 400 + slate-400) **reprovou**: claridade fora da faixa escura (L 0,48–0,70) em 7 de 8, `chart-8` cinza demais (C 0,035), CVD adjacente 4,6 (esmeralda↔rosa) e visão normal 14,1 (lima↔esmeralda). A paleta atual saiu de uma busca sobre as rampas do Tailwind (passos 300–600 que cabem na faixa, C ≥ 0,10 e ≥ 3:1 sobre `background` e `surface`), fixando indigo-400 como série 1 e os cinco outros matizes do painel_demo nas posições 2–6, maximizando o pior par adjacente.

| token | valor | origem |
|---|---|---|
| `chart-1` | `#818cf8` | derivado: `chart.1` (indigo) no tom 400, igual a `primary` |
| `chart-2` | `#d97706` | extraído de `chart.2` do painel_demo (âmbar-600) |
| `chart-3` | `#0891b2` | extraído de `chart.4` do painel_demo (ciano-600) |
| `chart-4` | `#e11d48` | extraído de `chart.5` do painel_demo (rosa-600) |
| `chart-5` | `#8b5cf6` | derivado: `chart.3` (#7c3aed, violeta-600) no tom 500, para caber na faixa de claridade |
| `chart-6` | `#059669` | extraído de `chart.6` do painel_demo (esmeralda-600) |
| `chart-7` | `#d946ef` | derivado: fúcsia-500, escolhido pela busca (o painel_demo tem 6 cores) |
| `chart-8` | `#65a30d` | derivado: lima-600, escolhido pela busca |

Resultado do validador (`--mode dark`):

| verificação | `--surface #1e293b` (cartão) | `--surface #0f172a` (fundo) |
|---|---|---|
| faixa de claridade L 0,48–0,70 | PASS, 8 de 8 | PASS |
| croma ≥ 0,10 | PASS | PASS |
| CVD adjacente (alvo ≥ 8) | PASS, pior 16,7 (rosa↔ciano, deutan) | PASS, 16,7 |
| visão normal adjacente (≥ 15) | PASS, pior 27,2 (ciano↔âmbar) | PASS, 27,2 |
| contraste ≥ 3:1 | PASS, menor 3,11:1 (rosa) | PASS, menor 3,80:1 |
| todos os pares, 3 primeiras (`--pairs all`) | FAIL por 0,03: ciano↔indigo 14,97 na visão normal (CVD 10,4 passa) | — |

Consequência: formas em que qualquer par pode se encostar (dispersão, pequenos múltiplos) levam no máximo **2 séries** (`chart-1`, `chart-2`, que passam todos os pares); o resto vira "Outros" ou faceta. Linhas e barras usam até 8 na ordem fixa, nunca recicladas. "Referência" e "outros" não são série: usam `muted-foreground` (linhas de referência) e `input` (barras não destacadas). Texto nunca usa a cor da série.

### Sequencial (mapas)

Um só matiz (indigo da marca), luminância estritamente crescente: valor maior, cor mais clara (no escuro a âncora inverte: o valor baixo fica perto da superfície). A rampa anterior (indigo-900 → indigo-300, 7 passos) **reprovou** no `--ordinal`: passos 900/800/700/600 com ΔL < 0,06 e a ponta baixa a 1,28:1 do cartão. A atual tem 6 passos, indigo-600 → indigo-100, e passa: claridade monotônica, ΔL ≥ 0,06 entre vizinhos, ponta baixa a 2,33:1 de `surface` (2,84:1 de `background`; mínimo 2:1), um só matiz (4° de variação). Entre regiões do mapa vai um contorno de 1 px na cor do fundo (o vão de superfície); região sem dado usa `muted` com hachura de `border` e aparece na legenda como "sem dado".

| token | valor | origem |
|---|---|---|
| `sequential-1` | `#64748b` | derivado: slate-500, faixa mais baixa (escala de mapa neutra: a marca fica só para o "você") |
| `sequential-2` | `#808ea1` | derivado: interpolado entre slate-500 e slate-100 |
| `sequential-3` | `#9ca8b7` | derivado: interpolado |
| `sequential-4` | `#b9c1cd` | derivado: interpolado |
| `sequential-5` | `#d5dbe3` | derivado: interpolado |
| `sequential-6` | `#f1f5f9` | derivado: slate-100, faixa mais alta |

## Pares de contraste verificados

O teste lista os pares em `PARES_CONTRASTE` (`web/lib/design/tokens.ts`); usar um par novo na interface exige acrescentá-lo lá.

| par | mínimo |
|---|---|
| `foreground`, `foreground-soft`, `muted-foreground` sobre `background`, `surface`, `surface-raised` | 4,5:1 |
| `primary`, `profit`, `loss`, `warning`, `destructive`, `success` sobre `background` e `surface` | 4,5:1 |
| cada `*-foreground` sobre o seu preenchimento; `foreground` e `muted-foreground` sobre `muted` | 4,5:1 |
| `ring` sobre `background`, `surface`, `surface-raised`; `input` sobre `background` e `surface` | 3:1 |
| `chart-1` … `chart-8` sobre `background` e `surface` | 3:1 |

Não declarado (e portanto proibido como texto): `primary` sobre `surface-raised` (4,16:1).

## Raio

| token | valor | origem |
|---|---|---|
| `rounded-none` | `0` | derivado: tabelas e divisórias, para não arredondar tudo |
| `rounded-sm` | `0.25rem` | extraído do padrão do Tailwind usado pelo painel_demo; marcador de legenda (lá `rounded-[3px]`) |
| `rounded-md` (e `rounded`) | `0.375rem` | extraído do padrão do Tailwind; campo e botão pequeno |
| `rounded-lg` | `0.5rem` | extraído do padrão do Tailwind (badges, aba, botão sm no painel_demo); aqui também o botão padrão |
| `rounded-xl` | `0.875rem` | extraído de `borderRadius.xl` do painel_demo; só cartões e painéis |
| `rounded-2xl` | `1.125rem` | extraído de `borderRadius.2xl` do painel_demo; diálogo e popover |
| `rounded-full` | `9999px` | extraído do painel_demo: pills de navegação |

Mudança em relação ao painel_demo: lá botões e campos também eram `rounded-xl`; aqui controles usam `md`/`lg` para que o raio grande marque contêineres, não tudo.

## Tipografia

Inter via `next/font/google` (variável `--font-inter`), pesos 400/500/600. Família: `Inter, ui-sans-serif, system-ui, …`. O painel_demo carregava Inter por `<link>` com 400–800; aqui 700 e 800 não são usados (títulos em 600 com `tracking-tight`).

| token | valor | origem |
|---|---|---|
| `text-2xs` | `0.6875rem / 1rem` | extraído de `text-[11px]` do painel_demo (33 usos, eixos de gráfico) promovido a token |
| `text-xs` | `0.75rem / 1rem` | extraído do Tailwind (rótulo, cabeçalho de tabela no painel_demo) |
| `text-sm` | `0.875rem / 1.25rem` | extraído do Tailwind (tamanho mais usado no painel_demo) |
| `text-base` | `1rem / 1.5rem` | extraído do Tailwind; corpo |
| `text-lg` | `1.125rem / 1.75rem` | extraído do Tailwind; título de cartão (lá sem tamanho fixo) |
| `text-xl` | `1.25rem / 1.75rem` | extraído do valor de KPI do painel_demo (`text-xl`) |
| `text-2xl` | `1.5rem / 2rem` | extraído do h1 de página do painel_demo |
| `text-3xl` | `1.875rem / 2.25rem` | extraído do título do hero do painel_demo |
| `text-4xl` | `2.25rem / 2.5rem` | extraído do hero do painel_demo em `sm:` |
| `tabular-nums` | `font-variant-numeric: tabular-nums` | extraído do utilitário do painel_demo; obrigatório em todo valor numérico |

`text-[9px]`, `text-[10px]`, `text-[12.5px]` e `text-[1.35rem]` do painel_demo não viraram tokens (usos isolados).

## Espaçamento e grid

Escala de 4 px do Tailwind, sem valores arbitrários. Passos em uso: 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16.

| token | valor | origem |
|---|---|---|
| `container` | `max-width 80rem; padding 1rem / 1.5rem (sm) / 2rem (lg)` | extraído do container do painel_demo (`max-w-7xl px-4 sm:px-6 lg:px-8`) |
| ritmo de página | `space-y-6`, seções com `py-10` | extraído de `space-y-6` do painel_demo; `py-10` derivado: separar seções da página de fundações |
| grade de KPIs / seções | `gap-4` / `gap-6` | extraído do painel_demo |
| padding de cartão | `p-6` (KPI `p-5`) | extraído do painel_demo |
| altura do header | `h-14` | derivado: o painel_demo usa `h-16` para caber 6 pills e selos; aqui a nav é curta |

## Sombras

Substituem (não estendem) as do Tailwind: `shadow-sm`, `shadow-lg` etc. não existem neste projeto.

| token | valor | origem |
|---|---|---|
| `shadow-none` | `none` | derivado: cartões sem sombra; no painel_demo eram `shadow-sm`, invisível sobre fundo escuro |
| `shadow-edge` | `inset 0 1px 0 0 rgb(255 255 255 / 0.04)` | derivado: brilho de 1 px no topo de superfície elevada, substitui a sombra que o escuro esconde |
| `shadow-overlay` | `0 12px 32px -8px rgb(2 6 23 / 0.6), 0 0 0 1px rgb(var(--border))` | derivado: equivalente escuro do `shadow-xl` de dropdown/tooltip do painel_demo, com contorno de 1 px |

## Movimento

| token | valor | origem |
|---|---|---|
| duração padrão | `150ms` | derivado: `transition-colors` do painel_demo usa o padrão de 150 ms do Tailwind |
| curva padrão | `cubic-bezier(0.2, 0, 0, 1)` | derivado: desaceleração curta, para microinterações discretas |
| animações | `tailwindcss-animate` | extraído do painel_demo (único plugin) |
| movimento reduzido | `prefers-reduced-motion` zera animações e transições | derivado: acessibilidade |

## Proibições (do briefing)

Gradiente roxo padrão (o logo e o hero do painel_demo usavam `from-indigo-600 to-violet-600`; aqui a marca é sólida), glassmorphism (o `bg-white/90 backdrop-blur` do header do painel_demo virou fundo opaco), sombra genérica em tudo e canto arredondado em tudo.
