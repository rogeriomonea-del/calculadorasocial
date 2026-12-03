# Tokens de design da Calculadora social

Dois temas de primeira classe, **claro** e **escuro**, com a cara de uma reportagem de dados (papel e tinta), não de painel SaaS. O claro é o padrão quando o sistema pede claro (ou não pede nada); o escuro vale quando o sistema pede escuro. O seletor no cabeçalho (sistema, claro, escuro) grava a escolha em `localStorage` e a aplica como `data-tema` no `<html>` antes da primeira pintura. Base estrutural: candidato `painel_demo` do Celest.ia (Next 14.2, Tailwind 3.4, padrão shadcn, raio `xl` 0,875rem, cartões com borda de 1 px, nav de topo com pills, `profit`/`loss`, `tabular-nums`); as cores deixaram de ser as dele (o slate de fábrica e o indigo-400 foram trocados).

Implementação: `web/app/globals.css` (CSS variables em canais RGB: `:root` e `[data-tema="claro"]`, `[data-tema="escuro"]` e `@media (prefers-color-scheme: dark) { :root:not([data-tema]) }`), `web/tailwind.config.ts` (mapeamento semântico, sempre por variável) e `web/lib/design/tokens.ts` (registro com um valor por tema, lido pela página `/_design`). Os gráficos leem as variáveis computadas do tema ativo (`web/lib/charts/theme.ts`) e se redesenham quando o tema muda. O teste `web/tests/unit/tokens.test.ts` falha se os três blocos do CSS divergirem do registro e deste documento, ou se algum par declarado ficar abaixo do contraste mínimo em **qualquer** dos dois temas.

Convenção da coluna **origem**: "derivado: …" = valor criado aqui, com o motivo. Razões de contraste são WCAG 2.x, citadas como claro / escuro, medidas por `web/lib/design/tokens.ts`.

Metas: texto e texto secundário >= 4,5:1; elementos gráficos e bordas de controle >= 3:1; nos dois temas.

## Cores

### Superfícies e linhas

| token | claro | escuro | origem |
|---|---|---|---|
| `background` | `#f5f0e4` | `#0e1a1f` | derivado: claro = papel de jornal (off-white de matiz creme, nem branco puro nem cinza-azulado); escuro = azul-petróleo profundo, no lugar do slate #0f172a de fábrica (que vinha do legado). Foreground sobre ele: 15,07:1 (claro), 15,42:1 (escuro) |
| `surface` | `#fbf8f0` | `#14252b` | derivado: cartão. Claro: um tom acima do papel, sem sombra; escuro: um degrau mais claro que o fundo |
| `surface-raised` | `#fffdf8` | `#1c3038` | derivado: popover, tooltip, item ativo. Claro: quase branco quente; escuro: mais um degrau (elevação pela luminosidade) |
| `border` | `#ddd3bf` | `#2b414a` | derivado: fio discreto e quente (claro) ou petróleo (escuro). Decorativo (1,31:1 e 1,65:1 sobre `background`): quem precisa de 3:1 usa `input` |
| `input` | `#8a7f6a` | `#5f7e88` | derivado: borda de campo, 3:1 (WCAG 1.4.11). Claro 3,47:1 sobre `background` e 3,72:1 sobre `surface`; escuro 4,07:1 e 3,63:1 |
| `ring` | `#1f1b14` | `#f4efe2` | derivado: anel de foco na tinta de texto, visível também sobre a marca (15,07:1 claro, 15,42:1 escuro), com recuo de 2 px na cor do fundo |
| `muted` | `#ebe4d3` | `#1c3038` | derivado: preenchimento neutro (hover, trilho); igual a `surface-raised` no escuro, um tom abaixo do papel no claro |

### Texto

| token | claro | escuro | origem |
|---|---|---|---|
| `foreground` | `#1f1b14` | `#f4efe2` | derivado: claro = quase-preto quente (tinta); escuro = marfim. 15,07:1 / 15,42:1 sobre `background` |
| `foreground-soft` | `#3e382d` | `#d0cbbb` | derivado: corpo de texto, um degrau abaixo do título. 10,21:1 / 10,91:1 |
| `muted-foreground` | `#645c4c` | `#9db0b4` | derivado: rótulos, legendas, eixos. 5,81:1 / 7,84:1 sobre `background`; 6,50:1 / 6,08:1 sobre `surface-raised` (mínimo 4,5:1) |

### Marca (o acento)

| token | claro | escuro | origem |
|---|---|---|---|
| `primary` | `#4338ca` | `#9aa3ff` | derivado: o único acento saturado, parente do indigo da marca Celest.ia (#4f46e5), afinado por tema: mais profundo no claro (indigo-700, 6,95:1 sobre `background`), mais luminoso no escuro (7,64:1). Reservado ao "Você", a foco e a links |
| `primary-foreground` | `#fffdf8` | `#0e1a1f` | derivado: papel sobre o acento no claro (7,77:1), tinta de fundo sobre o acento no escuro (7,64:1) |
| `secondary` | `#ebe4d3` | `#1c3038` | derivado: neutro (pill de navegação ativa), igual a `muted`; a marca fica só para o primário e o "Você" |
| `secondary-foreground` | `#1f1b14` | `#f4efe2` | derivado: tinta de texto sobre `secondary` |
| `accent` | `#ebe4d3` | `#1c3038` | derivado: neutro, como `secondary`; realce de item em menu e paleta |
| `accent-foreground` | `#1f1b14` | `#f4efe2` | derivado: tinta de texto sobre `accent` |

### Estados

| token | claro | escuro | origem |
|---|---|---|---|
| `destructive` | `#b3203a` | `#ff8296` | derivado: carmim profundo no claro (5,80:1), rosa-claro no escuro (7,49:1) sobre `background` |
| `destructive-foreground` | `#fffdf8` | `#0e1a1f` | derivado: papel (claro, 6,49:1) ou tinta de fundo (escuro, 7,49:1) sobre `destructive` |
| `success` | `#1a6b47` | `#4cd698` | derivado: verde-floresta no claro (5,70:1), verde-menta no escuro (9,59:1) |
| `success-foreground` | `#fffdf8` | `#0e1a1f` | derivado: papel (6,38:1) ou tinta de fundo (9,59:1) sobre `success` |
| `warning` | `#8a5300` | `#f0b53a` | derivado: âmbar queimado no claro (5,57:1; âmbar claro não passa de 4,5:1 sobre papel), âmbar luminoso no escuro (9,59:1) |
| `warning-foreground` | `#fffdf8` | `#0e1a1f` | derivado: papel (6,23:1) ou tinta de fundo (9,59:1) sobre `warning` |
| `profit` | `#1a6b47` | `#4cd698` | derivado: igual a `success` |
| `loss` | `#b3203a` | `#ff8296` | derivado: igual a `destructive` |

### Gráficos (categórica, atribuída por índice)

Oito matizes sem o do acento (a série 1 é petróleo, não indigo), um conjunto por tema, todos >= 3:1 sobre `background` e `surface`: claro >= 4,14:1 e >= 4,44:1; escuro >= 5,67:1 e >= 5,06:1. Linhas e barras usam até 8 na ordem fixa, nunca recicladas; formas em que qualquer par pode se encostar levam no máximo 2 séries. "Referência" e "outros" não são série: usam `muted-foreground` e `input`. Texto nunca usa a cor da série. Distinção entre vizinhas conferida por matiz e luminosidade; **a simulação de daltonismo (validador da skill `dataviz`) não foi rodada nesta fase**.

| token | claro | escuro | origem |
|---|---|---|---|
| `chart-1` | `#0e7490` | `#38bdd8` | derivado: petróleo: nenhuma série tem o matiz do acento (o teste exige 25° de distância no círculo cromático) |
| `chart-2` | `#b45309` | `#e08a24` | derivado: âmbar |
| `chart-3` | `#be123c` | `#f0617f` | derivado: carmim |
| `chart-4` | `#4d7c0f` | `#a3c93a` | derivado: oliva |
| `chart-5` | `#7e22ce` | `#b07cf5` | derivado: violeta |
| `chart-6` | `#15803d` | `#3fcf8e` | derivado: verde |
| `chart-7` | `#c026d3` | `#e879f9` | derivado: magenta |
| `chart-8` | `#7c5e45` | `#c7a78a` | derivado: terra (marrom-acinzentado) |

### Sequencial (mapas)

Um só matiz, **ocre** (OKLCH, matiz 80°), longe do indigo do acento, com luminância monotônica nos dois temas: no claro, valor maior = mais escuro (mais tinta no papel); no escuro, valor maior = mais claro. A ponta baixa fica a 2,03:1 (claro) e 2,62:1 (escuro) de `surface` (mínimo 2:1). Entre regiões do mapa vai um contorno de 1 px na cor do fundo; região sem dado usa `muted` com hachura de `input` e aparece na legenda como "sem dado".

| token | claro | escuro | origem |
|---|---|---|---|
| `sequential-1` | `#ccac76` | `#785f32` | derivado: passo 1 de 6, OKLCH, matiz 80° |
| `sequential-2` | `#b69255` | `#9c7a3d` | derivado: passo 2 de 6, OKLCH, matiz 80° |
| `sequential-3` | `#9f7932` | `#bf9752` | derivado: passo 3 de 6, OKLCH, matiz 80° |
| `sequential-4` | `#876114` | `#dcb46e` | derivado: passo 4 de 6, OKLCH, matiz 80° |
| `sequential-5` | `#694900` | `#f0cf98` | derivado: passo 5 de 6, OKLCH, matiz 80° |
| `sequential-6` | `#483000` | `#fae9ce` | derivado: passo 6 de 6, OKLCH, matiz 80° |

## Pares de contraste verificados

O teste lista os pares em `PARES_CONTRASTE` (`web/lib/design/tokens.ts`) e os confere nos dois temas; usar um par novo na interface exige acrescentá-lo lá.

| par | mínimo |
|---|---|
| `foreground`, `foreground-soft`, `muted-foreground` sobre `background`, `surface`, `surface-raised` | 4,5:1 |
| `primary`, `profit`, `loss`, `warning`, `destructive`, `success` sobre `background` e `surface` | 4,5:1 |
| cada `*-foreground` sobre o seu preenchimento; `foreground` e `muted-foreground` sobre `muted` | 4,5:1 |
| `ring` sobre `background`, `surface`, `surface-raised`; `input` sobre `background` e `surface` | 3:1 |
| `chart-1` … `chart-8` sobre `background` e `surface` | 3:1 |

Não declarado (e portanto proibido como texto): `primary` sobre `surface-raised`.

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
| `shadow-overlay` | `0 12px 32px -8px rgb(20 14 6 / 0.4), 0 0 0 1px rgb(var(--border))` | derivado: sombra quente (serve aos dois temas) para dropdown/tooltip, com contorno de 1 px |

## Movimento

| token | valor | origem |
|---|---|---|
| duração padrão | `150ms` | derivado: `transition-colors` do painel_demo usa o padrão de 150 ms do Tailwind |
| curva padrão | `cubic-bezier(0.2, 0, 0, 1)` | derivado: desaceleração curta, para microinterações discretas |
| animações | `tailwindcss-animate` | extraído do painel_demo (único plugin) |
| movimento reduzido | `prefers-reduced-motion` zera animações e transições | derivado: acessibilidade |

## Proibições (do briefing)

Gradiente roxo padrão (o logo e o hero do painel_demo usavam `from-indigo-600 to-violet-600`; aqui a marca é sólida), glassmorphism (o `bg-white/90 backdrop-blur` do header do painel_demo virou fundo opaco), sombra genérica em tudo e canto arredondado em tudo.
