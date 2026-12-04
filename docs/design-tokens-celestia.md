# Tokens de design do Celest.ia

Extraído em 2026-12-01 do repositório `rogeriomonea-del/Celest.ia-v2-Alpha` (clone raso de todas as 15 branches). O outro repositório da conta, `rogeriomonea-del/celestia` (privado), está **vazio** (sem commits). Nenhum valor abaixo foi inventado: cada token traz a origem `ref:caminho:linha`. Um segundo agente conferiu cerca de 390 itens das seções 1 e 2 contra o código; os 9 erros que encontrou (contagens e três strings de classe truncadas) já estão corrigidos aqui. A seção 3 não passou por essa conferência.

## Divergência em relação ao briefing — precisa de decisão

O briefing descreve o Celest.ia como "Next.js 14 + Tailwind + shadcn/ui, tema escuro por padrão". **Nenhum front-end do repositório é as duas coisas ao mesmo tempo.** Há três candidatos:

| # | Candidato | Ref | Next.js 14 | Tailwind | Padrão shadcn | Tema | Data |
|---|---|---|---|---|---|---|---|
| 1 | `painel_demo` (plataforma de investimentos) | `origin/claude/investment-intelligence-os-f01zs0` | sim (14.2.35) | sim (3.4.10) | sim (Radix + cva + `cn`), sem `components.json` | **claro** | 2026-07-29 |
| 2 | `celestia_dashboard` (busca de voos) | `origin/main` e `origin/claude/quirky-fermi-jj682q` | não (Vite 5) | sim (3.4) | não | **claro** | 2026-11-06 |
| 3 | `frontend` legado | `origin/feat/integracao-estrutura` | não (Vite 4) | não (CSS puro) | não | **escuro**, com gradientes roxos | 2025-08-18 |

Fatos comuns a 1 e 2 (os dois recentes): Inter 400–800, neutros slate, marca indigo `#4f46e5` (indigo-600) com gradiente indigo→violet no logo, navegação no topo com pills, cartões com borda de 1 px e `shadow-sm`, ícones lucide. O único tema escuro é o do candidato 3, que usa justamente os gradientes roxos que o briefing proíbe e está incompleto (classes de layout sem CSS).

Também não há evidência externa: o Coolify não tem aplicação do Celest.ia implantada e `celest-ia.com` é uma página de domínio estacionado da Hostinger.

**Proposta (aguarda seu ok no Portão 0):** adotar o candidato 1 como fonte dos tokens — é o único Next.js 14 com padrão shadcn e já tem paleta de gráficos, `profit`/`loss` e `tabular-nums`. Sobre o tema, as opções são:

- **A. Claro, fiel ao código atual.** Zero invenção.
- **B. Escuro por padrão.** Exige derivar tokens que não existem em nenhum candidato recente; a única base escura real são os neutros slate do candidato 3 (`#0f172a`, `#1e293b`, `#334155`, texto `#f8fafc`/`#cbd5e1`/`#64748b`). A derivação seria minha, não do Celest.ia.
- **C. Existe outro repositório ou versão** (local, em outra conta) com o tema escuro: nesse caso preciso do caminho, do `globals.css` ou de um print.

Diferenças entre o candidato 1 e a stack do briefing, a resolver na Fase 4: as cores são hex fixos no `tailwind.config.ts` e viram CSS variables; não há `components.json`; faltam em `components/ui` select, popover, tooltip, sheet, toast e slider; o gráfico de lá é Recharts e aqui será ECharts, reaproveitando a paleta `chart.1`–`chart.6`.

---

# 1. Candidato proposto

## painel_demo (plataforma de investimentos, Next.js)

Ref: `origin/claude/investment-intelligence-os-f01zs0`, diretório `painel_demo`. Abaixo, `REF` abrevia `origin/claude/investment-intelligence-os-f01zs0:painel_demo`. Contagens feitas com grep sobre os 41 arquivos `.tsx` de `app/` e `components/` da ref.

### Veredito sobre a crença "Next.js 14 + Tailwind + shadcn/ui, tema escuro por padrão"

| Afirmação | Neste candidato | Origem |
|---|---|---|
| Next.js 14 | VERDADE: `next` 14.2.35 (App Router) | `REF/package.json:23` |
| Tailwind | VERDADE: `tailwindcss` 3.4.10 (v3, config em TS) | `REF/package.json:41` |
| shadcn/ui | PARCIAL: os componentes de `components/ui/*` seguem o padrão shadcn (Radix + cva + `cn`), mas `components.json` é AUSENTE e as cores NÃO são CSS variables (hex fixo no tailwind.config) | `REF/components/ui/button.tsx:6`, `REF/tailwind.config.ts:14` |
| Tema escuro por padrão | FALSO: tema claro. `color-scheme: light`, fundo `#f8fafc`, comentário "tema claro slate + marca indigo/violet" | `REF/app/globals.css:7`, `REF/tailwind.config.ts:13-14` |
| Dark mode implementado | NÃO: `darkMode: "class"` está configurado, mas há 0 classes `dark:`, nenhum toggle, nenhum `next-themes`, e `<html>` não recebe classe `dark` | `REF/tailwind.config.ts:4`, `REF/app/layout.tsx:26` |

### 1. Framework e versões

| Item | Valor | Origem |
|---|---|---|
| next | 14.2.35 | `REF/package.json:23` |
| react / react-dom | 18.3.1 / 18.3.1 | `REF/package.json:25-26` |
| tailwindcss | 3.4.10 | `REF/package.json:41` |
| tailwindcss-animate | 1.0.7 (único plugin) | `REF/package.json:29`, `REF/tailwind.config.ts:124` |
| Radix | react-dialog 1.1.1, react-label 2.1.0, react-progress 1.1.0, react-separator 1.1.0, react-slot 1.1.0, react-tabs 1.1.0 | `REF/package.json:14-19` |
| class-variance-authority | 0.7.0 | `REF/package.json:20` |
| clsx / tailwind-merge | 2.1.1 / 2.5.2 (`cn = twMerge(clsx(...))`) | `REF/package.json:21,28`, `REF/lib/utils.ts:4-6` |
| Gráficos | recharts 2.12.7 | `REF/package.json:27` |
| Ícones | lucide-react 0.441.0 | `REF/package.json:22` |
| Fontes | Inter via `<link>` do Google Fonts (não usa `next/font`) | `REF/app/layout.tsx:38` |
| typescript | 5.5.4 | `REF/package.json:42` |
| postcss / autoprefixer | 8.4.41 / 10.4.20 | `REF/package.json:40,37` |
| components.json | AUSENTE | — |

### 2. Cores

As cores NÃO são CSS variables: são literais hex em `theme.extend.colors` do tailwind.config. `:root` declara apenas `color-scheme: light` (`REF/app/globals.css:6-8`). Não há nenhum `var(--...)` de cor em `app/`, `components/` ou `lib/`.

| Token | Valor | Origem |
|---|---|---|
| background | #f8fafc | `REF/tailwind.config.ts:14` |
| surface (DEFAULT) | #ffffff | `REF/tailwind.config.ts:16` |
| surface.raised | #f8fafc | `REF/tailwind.config.ts:17` |
| surface.overlay | #ffffff | `REF/tailwind.config.ts:18` |
| border | #e2e8f0 | `REF/tailwind.config.ts:20` |
| input | #cbd5e1 | `REF/tailwind.config.ts:21` |
| ring | #4f46e5 | `REF/tailwind.config.ts:22` |
| foreground | #0f172a | `REF/tailwind.config.ts:23` |
| muted / muted.foreground | #f1f5f9 / #64748b | `REF/tailwind.config.ts:25-26` |
| primary / primary.foreground | #4f46e5 / #ffffff | `REF/tailwind.config.ts:29-30` |
| secondary / secondary.foreground | #eef2ff / #4338ca | `REF/tailwind.config.ts:33-34` |
| destructive / destructive.foreground | #e11d48 / #fff1f2 | `REF/tailwind.config.ts:37-38` |
| accent / accent.foreground | #eef2ff / #312e81 | `REF/tailwind.config.ts:41-42` |
| card / card.foreground | #ffffff / #0f172a | `REF/tailwind.config.ts:45-46` |
| popover / popover.foreground | #ffffff / #0f172a | `REF/tailwind.config.ts:49-50` |
| profit | #059669 | `REF/tailwind.config.ts:52` |
| loss | #e11d48 | `REF/tailwind.config.ts:53` |
| chart.1 … chart.6 | #4f46e5, #d97706, #7c3aed, #0891b2, #e11d48, #059669 | `REF/tailwind.config.ts:55-60` |
| ::selection | rgba(79, 70, 229, 0.2) | `REF/app/globals.css:24` |
| scrollbar thumb | #cbd5e1 | `REF/app/globals.css:31,44` |
| themeColor (meta) | #4f46e5 | `REF/app/layout.tsx:17` |
| Gradiente de marca (logo) | `bg-gradient-to-br from-indigo-600 to-violet-600` | `REF/components/site-header.tsx:77` |
| Gradiente do hero | `bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-600` | `REF/components/investment-os/shared.tsx:139` |
| Terminal de agente (fundo) | `bg-[#0a0a0c]` (único bloco escuro) | `REF/components/agent-terminal.tsx:131` |

Classes utilitárias de cor mais usadas (top 25, ocorrências em `app/` + `components/`):

| # | Classe | Ocorrências |
|---|---|---|
| 1 | text-muted-foreground | 220 |
| 2 | border-border | 68 |
| 3 | text-primary | 50 |
| 4 | bg-surface-raised | 31 |
| 5 | text-muted-foreground/70 | 29 |
| 6 | text-loss | 25 |
| 7 | text-profit | 20 |
| 8 | bg-surface | 17 |
| 9 | border-amber-300 | 16 |
| 10 | bg-amber-50 | 15 |
| 11 | text-foreground | 12 |
| 12 | text-amber-600 | 12 |
| 13 | focus-visible:ring-ring | 12 |
| 14 | hover:text-foreground | 10 |
| 15 | bg-loss/10 | 9 |
| 16 | bg-slate-100 | 7 |
| 17 | text-muted-foreground/60 | 7 |
| 18 | border-loss/30 | 7 |
| 19 | bg-primary/15 | 7 |
| 20 | text-white | 6 |
| 21 | hover:bg-slate-50 | 6 |
| 22 | bg-slate-200/70 | 6 |
| 23 | text-secondary-foreground | 5 |
| 24 | ring-primary/30 | 5 |
| 25 | hover:border-slate-300 | 5 |

Observação: o uso é dominado por tokens semânticos (muted-foreground, border, primary, surface, profit/loss); classes de paleta crua aparecem só para slate (neutros de hover) e amber (avisos). `bg-indigo-*` cru praticamente não é usado fora dos gradientes de marca (`to-violet-600`: 3).

### 3. Tipografia

| Item | Valor | Origem |
|---|---|---|
| Família sans | Inter, system-ui, -apple-system, Segoe UI, sans-serif | `REF/tailwind.config.ts:68-74` |
| Família mono | JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace | `REF/tailwind.config.ts:75-81` |
| Pesos carregados (Inter) | 400, 500, 600, 700, 800 | `REF/app/layout.tsx:38` |
| JetBrains Mono carregada? | NÃO: declarada no config, mas nenhum `<link>`/`next/font` a carrega (cai no fallback do sistema) | `REF/app/layout.tsx:28-40` |
| Corpo | `bg-background text-foreground font-sans` + antialiased | `REF/app/globals.css:16`, `REF/app/layout.tsx:42` |
| Título de página (h1) | `text-2xl font-semibold tracking-tight` | `REF/components/investment-os/shared.tsx:181`, `REF/app/page.tsx:127` |
| Título do hero | `text-3xl font-extrabold tracking-tight sm:text-4xl` | `REF/components/investment-os/shared.tsx:154` |
| Título de cartão | `font-semibold leading-none tracking-tight` (sem tamanho fixo) | `REF/components/ui/card.tsx:37` |
| Título de diálogo | `text-lg font-semibold leading-none tracking-tight` | `REF/components/ui/dialog.tsx:87` |
| Valor de KPI | `break-words text-xl font-semibold leading-tight tabular-nums tracking-tight xl:text-[1.35rem]` | `REF/components/stat-card.tsx:29` |
| Rótulo de KPI / legenda | `text-xs font-medium uppercase tracking-wider text-muted-foreground` | `REF/components/stat-card.tsx:24` |
| Cabeçalho de tabela | `text-xs font-medium uppercase tracking-wider text-muted-foreground` | `REF/components/ui/table.tsx:75` |
| Descrição | `text-sm text-muted-foreground` | `REF/components/ui/card.tsx:49` |
| Logo | `text-lg font-extrabold tracking-tight` | `REF/components/site-header.tsx:80` |
| Eixos de gráfico | fontSize 11 | `REF/components/charts/cashflow-chart.tsx:94` |
| Utilitário tabular-nums | redeclarado em `@layer utilities` (`font-variant-numeric: tabular-nums`) | `REF/app/globals.css:48-50` |

Escala de tamanhos em uso (ocorrências): text-sm 143, text-xs 124, text-base 48, text-[11px] 33, text-lg 9, text-2xl 7, text-xl 4, text-[10px] 4, text-3xl 2, text-4xl 1, text-[9px] 1, text-[12.5px] 1, text-[1.35rem] 1.
Pesos em uso: font-medium 86, font-semibold 36, font-mono 36, font-normal 7, font-extrabold 3, font-bold 3.
Numerais e tracking: tabular-nums 95, uppercase 32, tracking-wider 29, tracking-tight 14, tracking-wide 2, tracking-widest 1; leading-relaxed 8.

### 4. Raio de borda

| Token | Valor | Origem |
|---|---|---|
| borderRadius.xl | 0.875rem (sobrescreve o padrão 0.75rem) | `REF/tailwind.config.ts:64` |
| borderRadius.2xl | 1.125rem (sobrescreve o padrão 1rem) | `REF/tailwind.config.ts:65` |
| `--radius` (padrão shadcn) | AUSENTE | — |
| Demais (sm, md, lg, 3xl, full) | padrões do Tailwind v3 | — |

Classes mais usadas: rounded-xl 89, rounded-full 19, rounded 4, rounded-[3px] 7, rounded-br-md 1, rounded-2xl 8, rounded-lg 6, rounded-3xl 1, rounded-md 1, rounded-sm 1. Marcadores de legenda usam `rounded-[3px]` (`REF/components/charts/chart-tooltip.tsx:28`).
Padrão: cartões, botões, inputs, skeleton e tooltip = `rounded-xl`; pills de navegação = `rounded-full`; badges, botão sm e aba = `rounded-lg`; diálogo e dropdown = `rounded-2xl`; hero = `rounded-3xl`.

### 5. Sombras

Tokens de sombra customizados: AUSENTE (`boxShadow` não é estendido no tailwind.config). Usa as sombras padrão do Tailwind.

| Uso | Classe | Origem |
|---|---|---|
| Cartão (elevação padrão) | `shadow-sm` + `border border-border` | `REF/components/ui/card.tsx:11` |
| Botão default | `shadow` | `REF/components/ui/button.tsx:12` |
| Botão destructive/outline/secondary | `shadow-sm` | `REF/components/ui/button.tsx:14,16,18` |
| Input | `shadow-sm` | `REF/components/ui/input.tsx:12` |
| Aba ativa | `data-[state=active]:shadow` | `REF/components/ui/tabs.tsx:31` |
| Diálogo | `shadow-lg` | `REF/components/ui/dialog.tsx:37` |
| Dropdown "Mais" e menu mobile | `shadow-xl` | `REF/components/site-header.tsx:208,255` |
| Tooltip de gráfico | `shadow-xl` | `REF/components/charts/chart-tooltip.tsx:21` |
| Hero | `shadow-lg` | `REF/components/investment-os/shared.tsx:139` |

Contagem: shadow-sm 10, shadow-xl 3, shadow-lg 2, shadow 2. Elevação baixa: cartões planos com borda de 1px e `shadow-sm`; sombras fortes só em camadas flutuantes.

### 6. Espaçamento e grid

| Item | Valor | Origem |
|---|---|---|
| Container da página | `mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8` | `REF/app/layout.tsx:57` |
| Container do header | `mx-auto flex h-16 max-w-7xl ... px-4 sm:px-6` | `REF/components/site-header.tsx:158` |
| Container do footer | `mx-auto ... max-w-7xl ... px-4 py-8 sm:px-6` | `REF/components/site-footer.tsx:7` |
| Padding de cartão | `p-6` (header) / `p-6 pt-0` (content) | `REF/components/ui/card.tsx:25,59` |
| Padding de cartão KPI | `p-5` | `REF/components/stat-card.tsx:22` |
| Grid de KPIs | `grid gap-4 sm:grid-cols-2 lg:grid-cols-4` (ou `xl:grid-cols-4`) | `REF/app/carteira/page.tsx:264`, `REF/app/page.tsx:110` |
| Grid de seções | `grid gap-6 lg:grid-cols-2` | `REF/app/visao-geral/page.tsx:221`, `REF/app/carteira/page.tsx:488` |
| Grid assimétrico | `grid gap-6 lg:grid-cols-[1.4fr_1fr]` | `REF/app/page.tsx:181` |
| Altura padrão de gráfico | `h-64` | `REF/components/charts/cashflow-chart.tsx:82` |

Gaps recorrentes (ocorrências): gap-2 82, gap-3 35, space-y-6 29, gap-4 23, space-y-1.5 23, space-y-1 22, space-y-4 21, space-y-3 20, gap-1.5 16, gap-6 15. Paddings: px-4 34, py-3 29, px-3 24, p-3 19, py-2 13, p-4 11, p-6 8. Ritmo vertical de página: `space-y-6`; grids: `gap-4` (KPIs) e `gap-6` (seções).

### 7. Navegação

Componente: `SiteHeader` em `REF/components/site-header.tsx` (client component). Padrão: barra de TOPO; sidebar lateral é AUSENTE.

| Item | Valor | Origem |
|---|---|---|
| Barra | `sticky top-0 z-40 border-b border-border bg-white/90 backdrop-blur`, altura `h-16` | `REF/components/site-header.tsx:157-158` |
| Logo | quadrado 36px `rounded-xl` com gradiente indigo-600→violet-600 + ícone `Sparkles` branco; texto "celest" + ".ia" em `text-primary` | `REF/components/site-header.tsx:77-81` |
| Itens primários (6 pills) | Visão geral, Tesouro, Macro, Ativos B3, Carteira, Pergunte à IA | `REF/components/site-header.tsx:30-37` |
| Dropdown "Mais" (7 itens) | `w-80 animate-pop rounded-2xl border border-border bg-popover p-2 shadow-xl`; fecha com clique fora e Esc | `REF/components/site-header.tsx:40-48,208,133-147` |
| Pill base | `whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition-colors` | `REF/components/site-header.tsx:173` |
| Estado ativo | `bg-secondary text-secondary-foreground` + `aria-current="page"` | `REF/components/site-header.tsx:171,175` |
| Estado inativo/hover | `text-muted-foreground hover:bg-muted hover:text-foreground` | `REF/components/site-header.tsx:176` |
| Regra de ativo | `href === "/" ? pathname === "/" : pathname.startsWith(href)` | `REF/components/site-header.tsx:70-72` |
| Selo por item | "API" (`bg-primary/10 text-primary ring-1 ring-primary/25`) ou "Simulado" (`bg-amber-100 text-amber-800 ring-1 ring-amber-200`), `text-[9px]` uppercase | `REF/components/site-header.tsx:54-57` |
| Lado direito | selo "Demonstração" (amber), indicador "BRL · pt-BR" com ícone Globe (oculto abaixo de sm) | `REF/components/site-header.tsx:227,235` |
| Mobile | nav desktop `hidden lg:flex`; abaixo de `lg` um botão hambúrguer (Menu/X, `h-9 w-9 rounded-full`) abre painel empilhado abaixo da barra com todos os 13 itens: `max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-border bg-white px-3 py-3 shadow-xl lg:hidden` | `REF/components/site-header.tsx:162,245,255,258` |
| Item de menu (dropdown/mobile) | `flex items-center gap-3 rounded-xl px-3 py-2.5`; ativo `bg-secondary`, hover `bg-muted`; título `text-sm font-semibold` + descrição `text-xs text-muted-foreground` | `REF/components/site-header.tsx:103-116` |
| Rodapé | `border-t border-border bg-white`, logo reduzido (28px, `rounded-lg`), avisos em `text-xs leading-relaxed` | `REF/components/site-footer.tsx:6-17` |
| Toggle de tema | AUSENTE | — |

### 8. Botões (cva)

Origem: `REF/components/ui/button.tsx:6-34`.

Base (linha 7):
```
inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0
```

| Variante | Classes | Origem |
|---|---|---|
| default | `bg-primary text-primary-foreground shadow hover:bg-primary/90` | `REF/components/ui/button.tsx:12` |
| destructive | `bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90` | `REF/components/ui/button.tsx:14` |
| outline | `border border-border bg-transparent shadow-sm hover:bg-slate-100 hover:text-foreground` | `REF/components/ui/button.tsx:16` |
| secondary | `bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80` | `REF/components/ui/button.tsx:18` |
| ghost | `hover:bg-slate-100 hover:text-foreground` | `REF/components/ui/button.tsx:19` |
| link | `text-primary underline-offset-4 hover:underline` | `REF/components/ui/button.tsx:20` |

| Tamanho | Classes | Origem |
|---|---|---|
| default | `h-9 px-4 py-2` | `REF/components/ui/button.tsx:23` |
| sm | `h-8 rounded-lg px-3 text-xs` | `REF/components/ui/button.tsx:24` |
| lg | `h-10 rounded-xl px-8` | `REF/components/ui/button.tsx:25` |
| icon | `h-9 w-9` | `REF/components/ui/button.tsx:26` |

Estados: hover por variante (opacidade /90, /80 ou slate-100); focus = anel 2px `ring` (#4f46e5) com offset 2px na cor de fundo; disabled = `pointer-events-none` + `opacity-50`. Estado `active:`/loading dedicado: AUSENTE. Suporta `asChild` (Radix Slot).

### 9. Cartões, inputs, tabs, badges, skeleton, tooltip

| Componente | Classes-base | Origem |
|---|---|---|
| Card | `rounded-xl border border-border bg-surface text-card-foreground shadow-sm` | `REF/components/ui/card.tsx:11` |
| CardHeader | `flex flex-col space-y-1.5 p-6` | `REF/components/ui/card.tsx:25` |
| CardTitle (h3) | `font-semibold leading-none tracking-tight` | `REF/components/ui/card.tsx:37` |
| CardDescription | `text-sm text-muted-foreground` | `REF/components/ui/card.tsx:49` |
| CardContent / CardFooter | `p-6 pt-0` / `flex items-center p-6 pt-0` | `REF/components/ui/card.tsx:59,69` |
| StatCard | `Card` + `flex items-start justify-between gap-4 p-5`; ícone em `h-9 w-9 rounded-xl ring-1` com tons default (`bg-slate-100 text-muted-foreground ring-slate-200`), profit (`bg-profit/10 text-profit ring-profit/20`), loss (`bg-loss/10 text-loss ring-loss/20`) | `REF/components/stat-card.tsx:22,42-45` |
| Input | `flex h-9 w-full rounded-xl border border-border bg-surface-raised px-3 py-1 text-sm shadow-sm transition-colors ... placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50` | `REF/components/ui/input.tsx:12` |
| Label | `text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70` | `REF/components/ui/label.tsx:9` |
| TabsList | `inline-flex h-9 items-center justify-center rounded-xl bg-muted p-1 text-muted-foreground` | `REF/components/ui/tabs.tsx:16` |
| TabsTrigger | `... rounded-lg px-3 py-1 text-sm font-medium ... data-[state=active]:bg-white data-[state=active]:text-foreground data-[state=active]:shadow` | `REF/components/ui/tabs.tsx:31` |
| TabsContent | `mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2` | `REF/components/ui/tabs.tsx:46` |
| Badge (base) | `inline-flex items-center rounded-lg border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2` | `REF/components/ui/badge.tsx:6` |
| Badge variantes | default `border-transparent bg-primary/15 text-primary`; secondary `bg-secondary text-secondary-foreground`; destructive `bg-loss/15 text-loss`; outline `border-border text-foreground`; warning `bg-amber-100 text-amber-800`; muted `bg-slate-100 text-muted-foreground` | `REF/components/ui/badge.tsx:11-20` |
| Skeleton | `animate-pulse rounded-xl bg-slate-200/70` | `REF/components/ui/skeleton.tsx:9` |
| Progress | trilho `relative h-2 w-full overflow-hidden rounded-full bg-slate-200`; indicador `bg-primary transition-all` | `REF/components/ui/progress.tsx:16,23` |
| Separator | `shrink-0 bg-slate-200`, 1px | `REF/components/ui/separator.tsx:20-21` |
| Dialog overlay | `fixed inset-0 z-50 bg-black/70 backdrop-blur-sm` + animate-in/out | `REF/components/ui/dialog.tsx:20` |
| Dialog content | `... max-w-lg ... gap-4 border border-border bg-surface p-6 shadow-lg duration-200 ... sm:rounded-2xl` | `REF/components/ui/dialog.tsx:37` |
| Table row | `border-b border-border transition-colors hover:bg-slate-50 data-[state=selected]:bg-slate-100` | `REF/components/ui/table.tsx:60` |
| Table head / cell | `h-10 px-3 text-left align-middle text-xs font-medium uppercase tracking-wider text-muted-foreground` / `px-3 py-3 align-middle` | `REF/components/ui/table.tsx:75,90` |
| Tooltip de gráfico (`ChartTooltipFrame`) | `rounded-xl border border-border bg-popover px-3 py-2.5 shadow-xl`; título `text-xs font-medium text-muted-foreground`; linhas `text-sm` com marcador `h-2.5 w-2.5 rounded-[3px]` e valor `font-medium tabular-nums` | `REF/components/charts/chart-tooltip.tsx:21-34` |
| Componentes shadcn não presentes | select, dropdown-menu, tooltip (Radix), sheet, toast, checkbox, switch, accordion, avatar: AUSENTE em `components/ui/` | — |

### 10. Tema

| Item | Valor | Origem |
|---|---|---|
| Tema efetivo | claro (slate + indigo/violet) | `REF/tailwind.config.ts:13`, `REF/app/globals.css:7` |
| `darkMode` no config | `"class"` (configurado, sem uso) | `REF/tailwind.config.ts:4` |
| Classes `dark:` | 0 ocorrências em `app/` e `components/` | — |
| Toggle de tema / next-themes | AUSENTE | `REF/package.json:13-31` |
| Classe `dark` no `<html>` | AUSENTE (`<html lang="pt-BR">`) | `REF/app/layout.tsx:26` |
| components.json | AUSENTE | — |
| Resíduos de um tema escuro anterior | `CHART_GRID_COLOR = "rgba(255,255,255,0.06)"` (grade branca, invisível sobre fundo branco); cursores de tooltip `rgba(255,255,255,0.04)`/`0.15`; terminal `bg-[#0a0a0c]` com `text-amber-300`; overlay `bg-black/70` | `REF/components/charts/chart-tooltip.tsx:58`, `REF/components/charts/cashflow-chart.tsx:108`, `REF/components/charts/equity-area.tsx:110`, `REF/components/agent-terminal.tsx:131` |

### 11. Animações e keyframes

| Nome | Definição | Animation | Origem |
|---|---|---|---|
| accordion-down | height 0 → var(--radix-accordion-content-height) | 0.2s ease-out | `REF/tailwind.config.ts:84-87,114` |
| accordion-up | inverso | 0.2s ease-out | `REF/tailwind.config.ts:88-91,115` |
| fade-in-up | opacity 0 + translateY(12px) → 1 / 0 | 0.35s ease-out both | `REF/tailwind.config.ts:92-95,116` |
| fade-in | opacity 0 → 1 | 0.3s ease-out both | `REF/tailwind.config.ts:96-99,117` |
| shimmer | backgroundPosition -400px → 400px | 1.6s linear infinite | `REF/tailwind.config.ts:100-103,118` |
| pulse-dot | opacity 1 → 0.35 → 1 | 1.2s ease-in-out infinite | `REF/tailwind.config.ts:104-107,119` |
| pop | opacity 0 + translateY(6px) scale(0.98) → 1 | 0.16s ease-out | `REF/tailwind.config.ts:108-111,120` |

Uso real: animate-spin 7, animate-pulse 6, animate-fade-in-up 4, animate-pulse-dot 3, animate-in/out 2 cada (diálogo, via tailwindcss-animate), animate-pop 1 (dropdown do header). `shimmer`, `fade-in` e `accordion-*` estão declarados mas sem uso (o pacote Radix accordion nem está instalado). Keyframes em CSS (`@keyframes` no globals.css): AUSENTE.

### 12. Paleta de gráficos

Biblioteca: recharts 2.12.7. As constantes ficam em `REF/components/charts/chart-tooltip.tsx` e duplicam `colors.chart.*` do tailwind.config (mesmos hex).

| Token | Valor | Origem |
|---|---|---|
| CHART_COLORS[0] | #4f46e5 (indigo) | `REF/components/charts/chart-tooltip.tsx:50` |
| CHART_COLORS[1] | #d97706 (amber) | `REF/components/charts/chart-tooltip.tsx:51` |
| CHART_COLORS[2] | #7c3aed (violet) | `REF/components/charts/chart-tooltip.tsx:52` |
| CHART_COLORS[3] | #0891b2 (cyan) | `REF/components/charts/chart-tooltip.tsx:53` |
| CHART_COLORS[4] | #e11d48 (rose) | `REF/components/charts/chart-tooltip.tsx:54` |
| CHART_COLORS[5] | #059669 (emerald) | `REF/components/charts/chart-tooltip.tsx:55` |
| CHART_GRID_COLOR | rgba(255,255,255,0.06) | `REF/components/charts/chart-tooltip.tsx:58` |
| CHART_AXIS_COLOR | #64748b | `REF/components/charts/chart-tooltip.tsx:59` |
| CHART_SURFACE | #ffffff (contorno das fatias e dos activeDots) | `REF/components/charts/chart-tooltip.tsx:60` |
| PROFIT_COLOR / PROFIT_SERIES_COLOR | #059669 | `REF/components/charts/chart-tooltip.tsx:61-62` |
| LOSS_COLOR | #e11d48 | `REF/components/charts/chart-tooltip.tsx:63` |
| NEUTRAL_SERIES_COLOR | #64748b (série de referência, tracejada `5 4`, 1.5px) | `REF/components/charts/chart-tooltip.tsx:64`, `REF/components/charts/equity-area.tsx:115-117` |
| VOLATILITY_HUE | #4f46e5 | `REF/components/charts/volatility-chart.tsx:20` |
| Barras | cantos `radius={[4,4,0,0]}` (verticais) / `[0,4,4,0]` (horizontais) | `REF/components/charts/cashflow-chart.tsx:113`, `REF/components/charts/volatility-chart.tsx:92` |
| Eixos | linha `stroke="transparent"`, ticks `fontSize: 11` em #64748b; grade só horizontal | `REF/components/charts/cashflow-chart.tsx:90-94` |
| Donut | `strokeWidth={2}` com `stroke=CHART_SURFACE`; rótulo central `text-[11px] uppercase tracking-wider` + valor `text-lg font-semibold tabular-nums` | `REF/components/charts/allocation-donut.tsx:64-65,75,78` |
| Atribuição de cor | por índice: `CHART_COLORS[index % CHART_COLORS.length]` | `REF/components/charts/allocation-donut.tsx:49` |


---

# 2. Referência cruzada

## celestia_dashboard (busca de voos, Vite+React) — versão mais recente

Ref: `origin/claude/quirky-fermi-jj682q`, diretório `celestia_dashboard`. Contagens de classes feitas por grep sobre `src/**/*.{ts,tsx}`, `server/**/*.ts`, `index.html` e `privacidade.html` da ref, excluindo testes e fixtures.

### Crença do dono x realidade neste candidato

| Crença | Realidade | Origem |
|---|---|---|
| Next.js 14 | FALSO. Vite 5 (`vite ^5.4.10`), SPA com `index.html` + `src/main.tsx`; `next` AUSENTE do package.json, sem `next.config.*` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/package.json:34 ; origin/claude/quirky-fermi-jj682q:celestia_dashboard/index.html:20 |
| Tailwind | VERDADEIRO. `tailwindcss ^3.4.14` (v3, via PostCSS) | origin/claude/quirky-fermi-jj682q:celestia_dashboard/package.json:32 ; origin/claude/quirky-fermi-jj682q:celestia_dashboard/postcss.config.js:3 |
| shadcn/ui | FALSO. `components.json` AUSENTE; Radix, cva, clsx, tailwind-merge AUSENTES; componentes escritos à mão com strings de classes | origin/claude/quirky-fermi-jj682q:celestia_dashboard/package.json:13 (bloco dependencies, linhas 13-19) |
| Tema escuro por padrão | FALSO. Tema claro único: `body` com `bg-slate-50 text-slate-900`; nenhuma classe `dark:`, sem `darkMode` no config, sem toggle | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/index.css:12 ; origin/claude/quirky-fermi-jj682q:celestia_dashboard/tailwind.config.js:5 |

### Comparação com origin/main (3 linhas)

1. `src/index.css` é idêntico entre `origin/main` e a ref (sem diff).
2. `tailwind.config.js` muda só a linha `content` (+2/-1): passa a incluir `./privacidade.html` e `./server/**/*.ts` (origin/claude/quirky-fermi-jj682q:celestia_dashboard/tailwind.config.js:4).
3. Nenhum token visual (fonte, keyframes, animações) mudou; a identidade visual é a mesma de main.

### 1. Framework e versões

| Token | Valor | Origem |
|---|---|---|
| Bundler | vite ^5.4.10 + @vitejs/plugin-react ^4.3.3 | origin/claude/quirky-fermi-jj682q:celestia_dashboard/package.json:34 ; :28 |
| Next.js | AUSENTE | — |
| React | react ^18.3.1 / react-dom ^18.3.1 | origin/claude/quirky-fermi-jj682q:celestia_dashboard/package.json:16 ; :17 |
| Tailwind | tailwindcss ^3.4.14, postcss ^8.4.47, autoprefixer ^10.4.20 | origin/claude/quirky-fermi-jj682q:celestia_dashboard/package.json:32 ; :31 ; :29 |
| TypeScript | ~5.6.3 | origin/claude/quirky-fermi-jj682q:celestia_dashboard/package.json:33 |
| Radix UI | AUSENTE | — |
| class-variance-authority (cva) | AUSENTE | — |
| Lib de gráficos | AUSENTE nas dependências. `MilhasChart.jsx` (solto na raiz da pasta, fora de `src/`, não importado por nada) importa `recharts`, que não está no package.json | origin/claude/quirky-fermi-jj682q:celestia_dashboard/MilhasChart.jsx:4 |
| Ícones | lucide-react ^0.460.0 | origin/claude/quirky-fermi-jj682q:celestia_dashboard/package.json:15 |
| Fonte | Inter via Google Fonts (link no HTML, sem pacote npm) | origin/claude/quirky-fermi-jj682q:celestia_dashboard/index.html:14 |
| Outras | @supabase/supabase-js ^2.119.0, zod ^3.25.76, vitest ^2.1.9 | origin/claude/quirky-fermi-jj682q:celestia_dashboard/package.json:14 ; :18 ; :35 |

### 2. Cores

Não há tokens de cor declarados: `tailwind.config.js` não tem `theme.extend.colors` e `src/index.css` não tem `:root` nem CSS variables. As cores NÃO são CSS variables; são a paleta padrão do Tailwind usada direto nas classes.

| Token | Valor | Origem |
|---|---|---|
| Fundo da página | `bg-slate-50` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/index.css:12 |
| Texto base | `text-slate-900` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/index.css:12 |
| Primária (ação) | `bg-indigo-600`, hover `bg-indigo-700` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/SearchBar.tsx:127 |
| Primária suave (ativo) | `bg-indigo-50` + `text-indigo-700` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/Header.tsx:26 |
| Gradiente de marca (logo) | `bg-gradient-to-br from-indigo-600 to-violet-600` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/Header.tsx:15 |
| Gradiente do hero | `bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-600` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/App.tsx:318 |
| Superfície | `bg-white` com `border-slate-200` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FlightCard.tsx:179 |
| Sucesso / direto | `text-green-600`; alerta/escala `text-amber-600`, ponto `bg-amber-500` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FlightCard.tsx:61 ; :46 |
| Erro | `text-red-600` / `text-red-700` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/SearchBar.tsx:117 ; origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/auth/LoginDialog.tsx:186 |
| Aviso (banner) | `border-amber-300 bg-amber-50 text-amber-800` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/App.tsx:403 |
| Overlay de modal | `bg-slate-900/50` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/auth/LoginDialog.tsx:132 |
| Hex literais (únicos) | botão Google `border-[#747775]`, `text-[#1F1F1F]`; logo Google `#EA4335 #4285F4 #FBBC05 #34A853` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/auth/LoginDialog.tsx:175 ; :20 ; :24 ; :28 ; :32 |
| Scrollbar | thumb `bg-slate-300`, 6px | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/index.css:26 ; :18 |

Classes de cor realmente usadas (top 25, contagem por grep):

| # | Classe | Ocorrências |
|---|---|---|
| 1 | text-slate-500 | 54 |
| 2 | text-slate-900 | 49 |
| 3 | border-slate-200 | 31 |
| 4 | bg-slate-100 | 29 |
| 5 | bg-white | 27 |
| 6 | text-slate-600 | 19 |
| 7 | text-slate-700 | 18 |
| 8 | text-indigo-600 | 17 |
| 9 | text-slate-400 | 16 |
| 10 | text-white | 15 |
| 11 | text-indigo-700 | 12 |
| 12 | border-slate-300 | 12 |
| 13 | bg-indigo-600 | 12 |
| 14 | border-indigo-600 | 8 |
| 15 | bg-slate-50 | 8 |
| 16 | bg-indigo-50 | 8 |
| 17 | ring-indigo-500 | 7 |
| 18 | border-slate-100 | 7 |
| 19 | bg-indigo-700 | 7 |
| 20 | text-red-700 | 6 |
| 21 | bg-slate-200 | 6 |
| 22 | shadow-slate-900/10 | 5 |
| 23 | ring-indigo-600/20 | 4 |
| 24 | bg-amber-50 | 4 |
| 25 | to-violet-600 / text-red-600 / text-amber-700 / from-indigo-600 / bg-slate-300 / bg-red-50 | 3 cada |

Por matiz (todas as utilitárias): slate 263, indigo 93, amber 20, red 15, emerald 9, green 6, violet 5; os demais (sky, blue, rose, etc.) aparecem 1-2 vezes, só na paleta de logos de companhia aérea.

### 3. Tipografia

| Token | Valor | Origem |
|---|---|---|
| Família sans | Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif | origin/claude/quirky-fermi-jj682q:celestia_dashboard/tailwind.config.js:8 (linhas 8-18) |
| Aplicação | `font-sans` no body | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/index.css:12 |
| Pesos carregados | 400, 500, 600, 700, 800 | origin/claude/quirky-fermi-jj682q:celestia_dashboard/index.html:14 |
| Suavização | antialiased / grayscale | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/index.css:7 ; :8 |
| Família mono/serif | AUSENTE | — |
| H1 (hero) | `text-3xl font-extrabold tracking-tight text-white sm:text-4xl` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/App.tsx:325 |
| H2 (seção de resultados) | `text-lg font-bold text-slate-900` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/App.tsx:351 |
| Título de diálogo | `text-xl font-bold tracking-tight text-slate-900` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/auth/LoginDialog.tsx:157 |
| Título de painel | `text-base font-bold text-slate-900` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FilterSidebar.tsx:86 |
| Preço (número de destaque) | `text-2xl font-extrabold tracking-tight text-slate-900` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FlightCard.tsx:235 |
| Horários no cartão | `text-lg font-bold tracking-tight text-slate-900` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FlightCard.tsx:211 |
| Corpo | `text-sm` (85 ocorrências, tamanho dominante) | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/auth/LoginDialog.tsx:160 |
| Legenda | `text-xs text-slate-500` (text-xs: 40 ocorrências) | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FlightCard.tsx:238 |
| Rótulo de seção (overline) | `text-xs font-bold uppercase tracking-wide text-slate-500` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FilterSidebar.tsx:46 |
| Rótulo de campo | `text-[11px] font-semibold uppercase tracking-wide text-slate-500` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/AirportInput.tsx:143 |
| Logotipo | `text-lg font-extrabold tracking-tight`, sufixo ".ia" em `text-indigo-600` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/Header.tsx:18 ; :19 |
| Contagem de tamanhos | text-sm 85, text-xs 40, text-xl 14, text-base 11, text-lg 5, text-[11px] 4, text-4xl 2, text-3xl 2, text-2xl 2, text-[10px] 1 | grep na ref |
| Contagem de pesos | font-semibold 58, font-bold 33, font-medium 16, font-normal 6, font-extrabold 6 | grep na ref |
| Tracking | tracking-wide 15, tracking-tight 9 | grep na ref |
| tabular-nums | AUSENTE (0 ocorrências) | — |
| Entrelinha | `leading-7` 23x, todas no texto longo de `privacidade.html` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/privacidade.html:75 |

### 4. Raio de borda

Nenhum token de raio customizado (sem `borderRadius` no config, sem `--radius`). Escala padrão do Tailwind.

| Classe | Ocorrências | Uso típico | Origem |
|---|---|---|---|
| rounded-full | 28 | pills, botão CTA, avatar, badge | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/Badge.tsx:24 |
| rounded-xl | 21 | botões, inputs, tabs, logo | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/AirportInput.tsx:138 |
| rounded (4px) | 16 | checkbox, link do rodapé | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FilterSidebar.tsx:118 |
| rounded-lg | 14 | botões de login, itens de menu | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/auth/LoginDialog.tsx:122 |
| rounded-2xl | 14 | cartões, painéis, diálogos, popovers | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FlightCard.tsx:179 |
| rounded-md | 2 | barra do skeleton, chip de código IATA | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/Skeletons.tsx:4 |

### 5. Sombras

Nenhum token de sombra customizado (sem `boxShadow` no config).

| Classe | Ocorrências | Uso | Origem |
|---|---|---|---|
| shadow-sm | 23 | elevação padrão de cartões e botões | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FlightCard.tsx:179 |
| shadow-xl | 7 | diálogos, popovers, menu do usuário | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/auth/LoginDialog.tsx:145 |
| shadow-slate-900/10 | 5 | cor de sombra dos painéis flutuantes | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/AirportInput.tsx:180 |
| shadow-lg | 2 | painel de busca e CTA | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/SearchBar.tsx:48 ; :127 |
| shadow-indigo-600/30 (hover /40) | 1 + 1 | brilho colorido do CTA "Buscar voos" | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/SearchBar.tsx:127 |
| hover:shadow-md | 1 | cartão de voo sobe de `shadow-sm` para `shadow-md` no hover (`transition-shadow`) | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FlightCard.tsx:179 |
| shadow-none | 1 | CTA desabilitado | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/SearchBar.tsx:127 |

### 6. Espaçamento e grid

| Token | Valor | Origem |
|---|---|---|
| Container do header/rodapé/resultados | `mx-auto max-w-7xl px-4 sm:px-6` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/Header.tsx:12 ; origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/App.tsx:348 |
| Container do hero/busca | `mx-auto max-w-6xl px-4 sm:px-6` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/App.tsx:323 |
| Container de texto longo | `max-w-3xl px-4 py-10 sm:px-6 sm:py-14` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/privacidade.html:67 |
| Altura do header | `h-16` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/Header.tsx:12 |
| Padding vertical do hero | `pb-16 pt-12 sm:pt-16` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/App.tsx:318 |
| Grid de resultados | `grid grid-cols-1 gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]` (sidebar de 18rem) | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/App.tsx:438 |
| Grid do formulário de busca | `grid grid-cols-1 gap-3 xl:grid-cols-[1.05fr_auto_1.05fr_1.5fr_1.05fr]` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/SearchBar.tsx:68 |
| Grid interno do cartão | `grid grid-cols-1 items-center gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_auto] md:gap-6` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FlightCard.tsx:206 |
| Lista de cartões | `space-y-4` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/App.tsx:456 |
| Padding de cartão | `p-4 sm:p-5` (cartão), `p-5` (sidebar), `p-6` (diálogo) | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FlightCard.tsx:179 ; origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FilterSidebar.tsx:84 ; origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/auth/LoginDialog.tsx:145 |
| Gaps recorrentes | gap-2 (19), gap-3 (18), gap-1 (10), gap-6 (4), gap-4 (4), gap-1.5 (4); space-y-2 (12) | grep na ref |
| Paddings recorrentes | px-4 (25), py-2 (22), p-4 (10), py-2.5 (8), sm:px-6 (7), px-3 (7) | grep na ref |
| Breakpoints usados | sm: 30, md: 13, lg: 5, xl: 1 | grep na ref |

### 7. Navegação

| Aspecto | Valor | Origem |
|---|---|---|
| Padrão | Navegação no TOPO; não há sidebar de navegação (a lateral é só de filtros) | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/Header.tsx:11 |
| Header | `sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/Header.tsx:11 |
| Estrutura | esquerda: logo (tile gradiente 36px com ícone Sparkles + wordmark) e `<nav>`; direita: `UserMenu` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/Header.tsx:13 ; :22 ; :33 |
| Itens | um único link, "Voos" | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/Header.tsx:28 |
| Estado ativo | pill `rounded-full bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700` com `aria-current="page"` (fixo no código; sem roteador) | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/Header.tsx:25 ; :26 |
| Mobile | `nav` some abaixo de md (`hidden ... md:flex`); menu hambúrguer/drawer AUSENTE | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/Header.tsx:22 |
| Filtros no mobile | sidebar oculta abaixo de lg, aberta por botão "Filtros" (`lg:hidden`) | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/App.tsx:440 ; :385 |
| Sidebar fixa (desktop) | `lg:sticky lg:top-20` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/App.tsx:441 |
| Rodapé | `mt-16 border-t border-slate-200 bg-white`, texto `text-sm text-slate-500` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/Footer.tsx:6 ; :7 |

### 8. Botões

Não existe componente `Button` nem cva; cada botão repete sua string de classes. Variantes de fato:

| Variante | Classes | Origem |
|---|---|---|
| Primário CTA (pill, grande) | `inline-flex items-center gap-2 rounded-full bg-indigo-600 px-8 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-600/30 transition-all hover:bg-indigo-700 hover:shadow-indigo-600/40 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/SearchBar.tsx:127 |
| Primário (padrão) | `rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-indigo-700` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FlightCard.tsx:249 ; origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/App.tsx:534 |
| Secundário (contorno) | `inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:border-slate-300 disabled:cursor-not-allowed disabled:opacity-60` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/App.tsx:371 |
| Ghost (texto) | `rounded-full px-4 py-2 text-sm font-semibold text-indigo-700 transition-colors hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/auth/UserMenu.tsx:139 |
| Link | `text-xs font-semibold text-indigo-600 transition-colors hover:text-indigo-800` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FlightCard.tsx:303 |
| Toggle pill (segmentado) | base `rounded-full px-4 py-1.5 text-sm font-semibold transition-colors`; ativo `bg-indigo-600 text-white shadow-sm`; inativo `bg-slate-100 text-slate-600 hover:bg-slate-200` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/SearchBar.tsx:56 ; :58 ; :59 |
| Ícone circular (contorno) | `flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm transition-all duration-300 hover:border-indigo-600 hover:text-indigo-600` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/SearchBar.tsx:82 |
| Ícone circular (ghost, fechar) | `flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/auth/LoginDialog.tsx:152 |
| Provedor de login (base) | `flex h-11 w-full items-center justify-center gap-3 rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/auth/LoginDialog.tsx:122 |
| Provedor Google / Apple | `border border-[#747775] bg-white text-[#1F1F1F] hover:bg-slate-50` / `bg-black text-white hover:bg-neutral-800` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/auth/LoginDialog.tsx:175 ; :182 |
| Destrutivo (ícone) | `flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 focus:bg-red-50 focus:text-red-600 focus:outline-none` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/auth/UserMenu.tsx:210 |

Tamanhos de fato: grande `px-8 py-3`; padrão `px-5 py-2.5`; compacto `px-4 py-2`; pill `px-4 py-1.5`; alturas fixas `h-11`, `h-10`, `h-9`, `h-8`. Foco: padrão `focus-visible:ring-2 focus-visible:ring-indigo-500` (7 ocorrências), mas vários botões (CTA de busca, "primário padrão", secundário) NÃO declaram estilo de foco. Disabled: `disabled:cursor-not-allowed` (6) com `opacity-30/50/60` ou `bg-slate-300`, sem padrão único.

### 9. Cartões, inputs, tabs, badges, skeleton, tooltip

| Componente | Classes-base | Origem |
|---|---|---|
| Cartão (voo) | `animate-fade-up rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FlightCard.tsx:179 |
| Painel (sidebar de filtros) | `space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FilterSidebar.tsx:84 |
| Painel de busca | `relative rounded-2xl border border-slate-200 bg-white p-4 pb-9 shadow-lg shadow-slate-900/10 sm:p-6 sm:pb-10` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/SearchBar.tsx:48 |
| Área expandida do cartão | `mt-4 rounded-xl bg-slate-50 p-4` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FlightCard.tsx:314 |
| Estado vazio | `flex flex-col items-center rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/App.tsx:526 |
| Diálogo | `relative w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl` sobre `fixed inset-0 z-50 ... bg-slate-900/50 p-4` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/auth/LoginDialog.tsx:145 ; :132 |
| Input (campo com rótulo interno) | `group flex h-full cursor-text items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 transition-colors hover:border-slate-300 focus-within:border-indigo-600 focus-within:ring-2 focus-within:ring-indigo-600/20` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/AirportInput.tsx:138 |
| Input (texto interno) | `w-full truncate border-none bg-transparent p-0 text-sm font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-0` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/AirportInput.tsx:157 |
| Popover/dropdown | `... animate-pop overflow-y-auto rounded-2xl border border-slate-200 bg-white py-2 shadow-xl shadow-slate-900/10` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/AirportInput.tsx:180 |
| Checkbox | `h-4 w-4 rounded border-slate-300 text-indigo-600 accent-indigo-600 focus:ring-indigo-600` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FilterSidebar.tsx:118 |
| Range slider | `w-full accent-indigo-600` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FilterSidebar.tsx:143 |
| Chip selecionável (filtro) | base `flex flex-col items-center gap-0.5 rounded-xl border px-2 py-2.5 text-xs font-semibold transition-colors`; ativo `border-indigo-600 bg-indigo-50 text-indigo-700`; inativo `border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/FilterSidebar.tsx:167 ; :169 ; :170 |
| Tabs (container) | `grid grid-cols-3 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/SortTabs.tsx:24 |
| Tab | `border-b-2 px-3 py-3 text-left transition-colors sm:px-5`; ativa `border-indigo-600 bg-indigo-50/50` + título `text-indigo-700`; inativa `border-transparent hover:bg-slate-50` + `text-slate-700`; subtítulo `text-xs text-slate-500` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/SortTabs.tsx:36 ; :38 ; :39 ; :44 ; :49 |
| Badge (base) | `inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/Badge.tsx:24 |
| Badge (tons) | green `bg-green-50 text-green-700 ring-green-600/20`; red `bg-red-50 text-red-700 ring-red-600/20`; indigo `bg-indigo-50 text-indigo-700 ring-indigo-600/20`; amber `bg-amber-50 text-amber-700 ring-amber-600/20`; slate `bg-slate-100 text-slate-600 ring-slate-500/20`; emerald `bg-emerald-50 text-emerald-700 ring-emerald-600/20` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/Badge.tsx:7 a :12 |
| Skeleton (barra) | `animate-pulse rounded-md bg-slate-200` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/Skeletons.tsx:4 |
| Skeleton (bloco) | `h-10 w-10 animate-pulse rounded-xl bg-slate-200`, dentro do mesmo invólucro de cartão | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/Skeletons.tsx:12 ; :9 |
| Avatar (iniciais) | `flex h-9 w-9 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/auth/UserMenu.tsx:50 |
| Tooltip de gráfico | AUSENTE como estilo próprio: só `<Tooltip />` padrão do recharts em arquivo órfão | origin/claude/quirky-fermi-jj682q:celestia_dashboard/MilhasChart.jsx:25 |

### 10. Tema

| Item | Valor | Origem |
|---|---|---|
| Tema | Somente claro | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/index.css:12 |
| `darkMode` no tailwind.config | AUSENTE | origin/claude/quirky-fermi-jj682q:celestia_dashboard/tailwind.config.js:5 |
| Classes `dark:` | AUSENTE (0 ocorrências) | grep na ref |
| Toggle de tema / `prefers-color-scheme` / `data-theme` | AUSENTE | grep na ref |
| `components.json` | AUSENTE | `git ls-tree` da ref |
| Plugins Tailwind | nenhum (`plugins: []`) | origin/claude/quirky-fermi-jj682q:celestia_dashboard/tailwind.config.js:36 |

### 11. Animações e keyframes

| Token | Valor | Origem |
|---|---|---|
| keyframes `pop` | 0%: opacity 0, translateY(6px) scale(0.98) → 100%: opacity 1, translateY(0) scale(1) | origin/claude/quirky-fermi-jj682q:celestia_dashboard/tailwind.config.js:21 |
| keyframes `fade-up` | 0%: opacity 0, translateY(10px) → 100%: opacity 1, translateY(0) | origin/claude/quirky-fermi-jj682q:celestia_dashboard/tailwind.config.js:25 |
| `animate-pop` | `pop 0.16s ease-out` (popovers; 4 usos) | origin/claude/quirky-fermi-jj682q:celestia_dashboard/tailwind.config.js:31 |
| `animate-fade-up` | `fade-up 0.35s ease-out both` (entrada do cartão; 1 uso) | origin/claude/quirky-fermi-jj682q:celestia_dashboard/tailwind.config.js:32 |
| Nativas do Tailwind | `animate-pulse` (5), `animate-spin` (2) | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/Skeletons.tsx:4 ; origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/auth/LoginDialog.tsx:124 |
| Transições | `transition-colors` (35), `transition-all` (3), `transition-shadow` (2), `transition-transform` (1), `duration-300` (1) | grep na ref |
| Keyframes em CSS (`@keyframes`) | AUSENTE em `src/index.css` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/index.css:1 |

### 12. Paleta de gráficos

| Token | Valor | Origem |
|---|---|---|
| Paleta de gráficos do produto | AUSENTE: nenhum gráfico é renderizado pelo app | — |
| Série "LATAM" (arquivo órfão) | `#8884d8` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/MilhasChart.jsx:26 |
| Série "Azul" (arquivo órfão) | `#82ca9d` | origin/claude/quirky-fermi-jj682q:celestia_dashboard/MilhasChart.jsx:27 |
| Grade (arquivo órfão) | `strokeDasharray="3 3"`, sem cor definida | origin/claude/quirky-fermi-jj682q:celestia_dashboard/MilhasChart.jsx:22 |
| Paleta categórica existente (logos de cia. aérea, gradientes `bg-gradient-to-br`) | rose-600→red-800, sky-500→blue-700, orange-500→amber-600, emerald-500→green-700, indigo-600→blue-900, amber-400→yellow-600, cyan-500→sky-700, violet-500→purple-700, fuchsia-500→pink-700, teal-500→emerald-700 | origin/claude/quirky-fermi-jj682q:celestia_dashboard/server/mapOffer.ts:7 a :16 ; aplicada em origin/claude/quirky-fermi-jj682q:celestia_dashboard/src/components/AirlineLogo.tsx:27 |

As duas cores de `MilhasChart.jsx` são os padrões de exemplo da documentação do recharts, em um arquivo que não é importado e cuja dependência não está instalada; não devem ser lidas como decisão de marca.

---

# 3. Único candidato escuro (não conferido por segundo agente)

## Candidato: frontend legado escuro (2025, Vite, CSS puro)

Ref: `origin/feat/integracao-estrutura` (commit 56f8c7f, 18/08/2025), diretório `frontend`. Todas as origens abaixo têm o prefixo `origin/feat/integracao-estrutura:frontend/` omitido por brevidade (ex.: `src/styles/globals.css:11` = `origin/feat/integracao-estrutura:frontend/src/styles/globals.css:11`).

O diretório tem apenas 15 arquivos: 5 JSX, 5 CSS, `package.json`, `vite.config.js`, `index.html`, `Dockerfile`, `README.md`.

### Crença do dono x realidade neste candidato

| Crença | Realidade | Origem |
|---|---|---|
| Next.js 14 | FALSO. Vite ^4.3.9 + @vitejs/plugin-react ^4.0.0; SPA sem roteador | package.json:15-16; vite.config.js:1-9 |
| Tailwind | FALSO. Não há tailwind no package.json nem tailwind.config/postcss.config; CSS puro com CSS variables | package.json:9-17 |
| shadcn/ui | FALSO. Sem components.json, sem Radix, sem cva, sem clsx/tailwind-merge | package.json:9-17 |
| Tema escuro por padrão | VERDADEIRO (único tema; fundo #0f172a fixo no :root) | src/styles/globals.css:22, 64 |

### Avisos de integridade (o candidato está incompleto/quebrado na ref)

| Problema | Detalhe | Origem |
|---|---|---|
| Entry point ausente | index.html carrega `/src/main.jsx`, que não existe na ref | index.html:10 |
| Serviço ausente | App importa `./services/api`, que não existe na ref | src/App.jsx:6 |
| `--bg-glass` usada 12x e nunca declarada | Só existe a classe `.bg-glass`; `background: var(--bg-glass)` é inválido, então todos os cartões "glass" ficam sem fundo próprio (transparentes sobre #0f172a) | uso: src/styles/Dashboard.css:16, 104, 159, 211; classe: src/styles/globals.css:222-226 |
| Classes do layout sem CSS | `dashboard-nav`, `nav-brand`, `nav-tabs`, `nav-tab`, `nav-status`, `dashboard-content`, `dashboard-footer`, `footer-links`, `tab-label`, `online` não têm nenhuma regra em src/styles/ | src/components/layout/Dashboard.jsx:14-43 |
| CSS órfão | `.tab-navigation`, `.tab-button`, `.header-content`, `.logo`, `.main-container`, `.stats-grid`, `.stat-card`, `.chart-card`, `.period-button`, `.recent-searches`, `.activity-feed` estão estilizadas mas nenhum JSX as usa | src/styles/App.css:20-144; src/styles/Dashboard.css:8-255 |
| PriceChart quebrado | Usa `<AreaChart>`/`<Area>` sem importá-los do recharts | src/components/charts/PriceChart.jsx:2, 53, 81 |
| Marca grafada "Celes.ia" | Título, nav e rodapé usam "Celes.ia" (não "Celest.ia"); rodapé "© 2024" | index.html:5; src/components/layout/Dashboard.jsx:16, 42 |

### 1. Framework e versões

| Item | Valor | Origem |
|---|---|---|
| Bundler | vite ^4.3.9 | package.json:16 |
| Plugin React | @vitejs/plugin-react ^4.0.0 | package.json:15 |
| react / react-dom | ^18.2.0 | package.json:10-11 |
| Gráficos | recharts ^2.8.0 | package.json:12 |
| next | AUSENTE | package.json |
| tailwindcss | AUSENTE | package.json |
| @radix-ui/* | AUSENTE | package.json |
| class-variance-authority | AUSENTE | package.json |
| Lib de ícones | AUSENTE (ícones são emojis no JSX) | src/components/layout/Dashboard.jsx:6-9 |
| Fontes | `'Inter'` só citada no font-family; nenhum @import, @font-face, link do Google Fonts ou pacote de fonte, logo cai no fallback do sistema | src/styles/globals.css:63; index.html:1-12 |
| TypeScript | AUSENTE (arquivos .jsx) | - |

### 2. Cores

As cores SÃO CSS variables, declaradas em um único `:root` em valores hex/rgba (não são triplas HSL estilo shadcn). Não há tailwind.config.

| Token | Valor | Origem |
|---|---|---|
| --primary-purple | #8b5cf6 | src/styles/globals.css:11 |
| --primary-cyan | #06b6d4 | src/styles/globals.css:12 |
| --primary-amber | #f59e0b | src/styles/globals.css:13 |
| --primary-emerald | #10b981 | src/styles/globals.css:14 |
| --gradient-primary | linear-gradient(135deg, #667eea 0%, #764ba2 100%) | src/styles/globals.css:17 |
| --gradient-purple | linear-gradient(135deg, #a855f7 0%, #6366f1 100%) (declarado, 0 usos) | src/styles/globals.css:18 |
| --gradient-cyber | linear-gradient(135deg, #00d4ff 0%, #5b73db 100%) (declarado, 0 usos) | src/styles/globals.css:19 |
| --bg-primary | #0f172a | src/styles/globals.css:22 |
| --bg-secondary | #1e293b | src/styles/globals.css:23 |
| --bg-tertiary | #334155 | src/styles/globals.css:24 |
| --bg-card | rgba(30, 41, 59, 0.8) (declarado, 0 usos) | src/styles/globals.css:25 |
| --bg-overlay | rgba(15, 23, 42, 0.95) | src/styles/globals.css:26 |
| --bg-glass | AUSENTE como variável (usada 12x) | - |
| --text-primary | #f8fafc | src/styles/globals.css:29 |
| --text-secondary | #cbd5e1 | src/styles/globals.css:30 |
| --text-muted | #64748b | src/styles/globals.css:31 |
| --border-primary | #475569 | src/styles/globals.css:34 |
| --border-secondary | #334155 | src/styles/globals.css:35 |
| --success | #10b981 | src/styles/globals.css:38 |
| --warning | #f59e0b | src/styles/globals.css:39 |
| --error | #ef4444 | src/styles/globals.css:40 |
| --info | #06b6d4 (declarado, 0 usos) | src/styles/globals.css:41 |

Classes utilitárias de cor estilo Tailwind (`bg-indigo-600` etc.): AUSENTES, 0 ocorrências nos 5 JSX. O equivalente é o uso de `var(--token)` nos 5 arquivos CSS (contagem por grep, inclui o uso dentro do próprio globals.css):

| # | Token usado | Ocorrências |
|---|---|---|
| 1 | var(--border-secondary) | 26 |
| 2 | var(--text-primary) | 23 |
| 3 | var(--text-secondary) | 17 |
| 4 | var(--primary-purple) | 17 |
| 5 | var(--radius-lg) | 15 |
| 6 | var(--bg-secondary) | 14 |
| 7 | var(--gradient-primary) | 12 |
| 8 | var(--bg-glass) (não declarada) | 12 |
| 9 | var(--radius-xl) | 8 |
| 10 | var(--radius-md) | 7 |
| 11 | var(--border-primary) | 7 |
| 12 | var(--transition-fast) | 6 |
| 13 | var(--text-muted) | 6 |
| 14 | var(--bg-tertiary) | 6 |
| 15 | var(--transition-normal) | 5 |
| 16 | var(--error) | 5 |
| 17 | var(--success) | 3 |
| 18 | var(--shadow-xl) | 3 |
| 19 | var(--primary-cyan) | 3 |
| 20 | var(--bg-primary) | 2 |
| 21 | var(--warning) | 1 |
| 22 | var(--shadow-sm) | 1 |
| 23 | var(--shadow-md) | 1 |
| 24 | var(--shadow-lg) | 1 |
| 25 | var(--shadow-glow), --primary-amber, --bg-overlay | 1 cada |

Literais de cor fora do :root (CSS): `rgba(139, 92, 246, 0.1)` 3x (tint de hover/focus roxo, ex. src/styles/FlightSearch.css:84, 228), `#a855f7` 1x (hover da scrollbar, src/styles/globals.css:120), fundo radial roxo+ciano a 15% em `.app` (src/styles/App.css:4-6, classe não usada no JSX).

Utilitárias próprias de cor: `.text-gradient`, `.text-purple`, `.text-cyan`, `.text-amber`, `.text-success`, `.text-warning`, `.text-error`, `.bg-glass`, `.shadow-glow` (src/styles/globals.css:191-230). Nenhuma é usada nos JSX; o JSX usa `text-green` e `text-red`, que não existem no CSS (src/components/charts/PriceChart.jsx:43, 47).

### 3. Tipografia

| Item | Valor | Origem |
|---|---|---|
| Família | 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif | src/styles/globals.css:63 |
| Pesos carregados | AUSENTE (nenhuma fonte é carregada) | - |
| Pesos usados | 500 (15x), 600 (14x), 700 (4x) | grep em src/styles/*.css |
| line-height do corpo | 1.6 | src/styles/globals.css:66 |
| Headings h1-h6 | weight 600, line-height 1.25, margin-bottom 0.5rem | src/styles/globals.css:76-80 |
| h1 | 2.5rem, texto em gradiente (--gradient-primary via background-clip) | src/styles/globals.css:82-88 |
| h2 | 2rem | src/styles/globals.css:90-93 |
| h3 | 1.5rem | src/styles/globals.css:95-98 |
| h1/h2/h3 em <=768px | 2rem / 1.75rem / 1.25rem | src/styles/globals.css:233-245 |
| h1/h2/h3 em <=480px | 1.75rem / 1.5rem / 1.125rem | src/styles/globals.css:247-259 |
| p | cor --text-secondary, margin-bottom 1rem (tamanho herdado 16px) | src/styles/globals.css:100-103 |
| Valor de KPI (.stat-value) | 2.5rem / 700 / line-height 1 / gradiente | src/styles/Dashboard.css:77-86 |
| Rótulo/legenda (.stat-label) | 0.875rem / 500 / uppercase / letter-spacing 0.05em | src/styles/Dashboard.css:88-94 |
| Título de gráfico (.chart-title) | 1.25rem / 600 | src/styles/Dashboard.css:122-125 |
| Legendas pequenas | 0.75rem (.route-date, .activity-time) | src/styles/Dashboard.css:199-202, 252-255 |
| Escala (contagem) | 0.875rem 20x; 1rem 8x; 1.5rem 8x; 1.125rem 7x; 2rem 5x; 1.25rem 5x; 0.75rem 5x; 1.75rem 4x; 2.5rem 2x; 3rem 1x; 0.8rem 1x | grep em src/styles/*.css |
| tracking | só `letter-spacing: 0.05em` (3x, sempre com uppercase) | src/styles/Dashboard.css:93; src/styles/FlightSearch.css:65; src/styles/PriceChart.css:271 |
| tabular-nums | AUSENTE | - |

### 4. Raio de borda

| Token | Valor | Origem |
|---|---|---|
| --radius-sm | 0.375rem (0 usos) | src/styles/globals.css:56 |
| --radius-md | 0.5rem (7 usos) | src/styles/globals.css:57 |
| --radius-lg | 0.75rem (15 usos) | src/styles/globals.css:58 |
| --radius-xl | 1rem (8 usos, cartões) | src/styles/globals.css:59 |
| 50% | 7 usos (dots, spinners, botões circulares) | ex. src/styles/Dashboard.css:233 |
| 4px | 1 uso (scrollbar thumb) | src/styles/globals.css:116 |
| 8px (inline) | tooltip do Recharts | src/components/charts/PriceChart.jsx:77 |

Classes `rounded-*`: AUSENTES.

### 5. Sombras

| Token | Valor | Origem |
|---|---|---|
| --shadow-sm | 0 1px 2px 0 rgba(0,0,0,0.05) (1 uso) | src/styles/globals.css:44 |
| --shadow-md | 0 4px 6px -1px rgba(0,0,0,0.1) (1 uso) | src/styles/globals.css:45 |
| --shadow-lg | 0 10px 15px -3px rgba(0,0,0,0.1) (1 uso) | src/styles/globals.css:46 |
| --shadow-xl | 0 20px 25px -5px rgba(0,0,0,0.1) (3 usos) | src/styles/globals.css:47 |
| --shadow-glow | 0 0 20px rgba(139,92,246,0.3) (1 uso) | src/styles/globals.css:48 |
| Anel de foco | 0 0 0 3px rgba(139,92,246,0.1) | src/styles/FlightSearch.css:84 |

Elevação de cartões: em repouso NÃO há sombra; o cartão é borda 1px `--border-secondary` + raio `--radius-xl` + `backdrop-filter: blur(12px)` + faixa de 3px em gradiente no topo (src/styles/Dashboard.css:15-24, 32-40). No hover: `translateY(-2px)`, `--shadow-xl` e borda roxa (src/styles/Dashboard.css:26-30). Classes `shadow-*` do Tailwind: AUSENTES.

### 6. Espaçamento e grid

| Item | Valor | Origem |
|---|---|---|
| Container max-width | 1400px, margin 0 auto (`.header-content`, `.main-container`; classes não usadas no JSX) | src/styles/App.css:21-22, 78-79 |
| Padding de página | 2rem; 1rem em <=768px | src/styles/App.css:80, 161-163 |
| Padding do header | 1.5rem 2rem; 1rem em <=768px | src/styles/App.css:13, 148-150 |
| Padding de cartão | 2rem; 1.5rem em <=768px | src/styles/Dashboard.css:20, 273-283 |
| Wrapper `.dashboard` | display grid, gap 2rem (1.5rem em <=768px) | src/styles/Dashboard.css:2-6, 269-271 |
| Grid de KPIs | repeat(auto-fit, minmax(280px, 1fr)), gap 1.5rem; minmax 240px em <=1024px; 1 coluna em <=768px | src/styles/Dashboard.css:8-13, 263-265, 285-288 |
| Grid de gráficos | 2fr 1fr, gap 2rem; 1 coluna em <=1024px | src/styles/Dashboard.css:96-101, 258-261 |
| Gaps recorrentes | 1rem 18x; 0.5rem 13x; 0.75rem 7x; 2rem 3x; 1.5rem 3x; 0.25rem 3x | grep em src/styles/*.css |
| Breakpoints | 1024px, 768px, 480px (max-width, desktop-first) | src/styles/Dashboard.css:258, 268, 291 |

### 7. Navegação

| Item | Valor | Origem |
|---|---|---|
| Componente | `Dashboard` (shell: `<nav>` + conteúdo + `<footer>`), navegação por abas via estado, sem roteador | src/components/layout/Dashboard.jsx:4-51; src/App.jsx:14, 34 |
| Estrutura | marca `<h2>🌟 Celes.ia</h2>`, lista de 4 abas (Search Flights, Analysis, Trends, Settings) com emoji, status "AI System Online" | src/components/layout/Dashboard.jsx:5-10, 15-34 |
| Topo ou lateral | INDETERMINADO pelo código: as classes `dashboard-nav`/`nav-tabs`/`nav-tab` não têm CSS; sem estilo, renderiza como bloco empilhado no topo | src/components/layout/Dashboard.jsx:14-18 |
| Estado ativo (JSX) | classe `active` em `.nav-tab`, sem CSS correspondente | src/components/layout/Dashboard.jsx:22 |
| Estado ativo (CSS órfão `.tab-button.active`) | fundo --gradient-primary, texto branco, --shadow-md, translateY(-1px), halo desfocado em ::before | src/styles/App.css:117-136 |
| Header (CSS) | `.app-header` sticky top 0, z-index 100, blur 20px, borda inferior, --shadow-lg | src/styles/App.css:9-18 |
| Mobile | sem menu hambúrguer; no CSS órfão as abas viram coluna em <=768px, min-height 44px | src/styles/App.css:109, 165-173 |

### 8. Botões

Sem cva e sem componente Button; são classes CSS avulsas. `btn-primary`/`btn-secondary` aparecem no JSX (src/components/search/FlightSearch.jsx:208, 211) mas NÃO têm CSS.

| Variante | Classes-base | Origem |
|---|---|---|
| Primário (`.search-button`, único de fato usado e estilizado) | `padding: 1rem 2.5rem; border: none; border-radius: var(--radius-lg); background: var(--gradient-primary); color: white; font-size: 1.125rem; font-weight: 600; min-width: 180px; transition: all var(--transition-normal)` | src/styles/FlightSearch.css:170-187 |
| Primário hover / active | `transform: translateY(-2px); box-shadow: var(--shadow-xl)` / `translateY(0)` | src/styles/FlightSearch.css:189-196 |
| Primário disabled | `opacity: 0.7; cursor: not-allowed; transform: none` | src/styles/FlightSearch.css:198-202 |
| Contorno (`.clear-button`, órfão) | `padding: 1rem 2rem; border: 2px solid var(--border-secondary); border-radius: var(--radius-lg); background: transparent; color: var(--text-secondary)`; hover: borda/texto roxos + fundo rgba(139,92,246,0.1) | src/styles/FlightSearch.css:213-229 |
| Pequeno/segmentado (`.period-button`, órfão) | `padding: 0.5rem 1rem; border: 1px solid var(--border-secondary); border-radius: var(--radius-md); font-size: 0.875rem`; ativo: fundo e borda --primary-purple, texto branco | src/styles/Dashboard.css:136-156 |
| Ícone circular (`.counter-button`, órfão) | 40x40, border 2px, radius 50%; hover roxo + scale(1.05); disabled opacity 0.5 | src/styles/FlightSearch.css:126-153 |
| Focus visível em botões | AUSENTE (nenhum :focus/:focus-visible em botões) | - |

### 9. Cartões, inputs, tabs, badges, skeleton, tooltip

| Componente | Classes-base | Origem |
|---|---|---|
| Cartão (`.stat-card`, `.chart-card`, `.price-chart`, `.search-form`) | `background: var(--bg-glass)` (inválido); `backdrop-filter: blur(12px); border: 1px solid var(--border-secondary); border-radius: var(--radius-xl); padding: 2rem` + faixa superior de 3px em gradiente | src/styles/Dashboard.css:15-40, 103-111; src/styles/PriceChart.css:2-22; src/styles/FlightSearch.css:6-25 |
| Input/select (`.form-input`, `.form-select`, classes não usadas no JSX) | `padding: 1rem 1.25rem; border: 2px solid var(--border-secondary); border-radius: var(--radius-lg); background: var(--bg-secondary); font-size: 1rem; outline: none`; focus: borda roxa + anel 3px rgba(139,92,246,0.1) + fundo --bg-tertiary | src/styles/FlightSearch.css:71-90 |
| Label (`.form-label`) | 0.875rem / 600 / uppercase / 0.05em | src/styles/FlightSearch.css:60-69 |
| Tabs (`.tab-navigation` + `.tab-button`, órfão) | trilho `--bg-secondary`, padding 0.5rem, raio lg, borda; botão flex:1, padding 0.875rem 1.5rem, raio md | src/styles/App.css:83-115 |
| Toggle segmentado (`.chart-toggle`/`.toggle-button`) | trilho --bg-secondary raio lg padding 0.25rem; ativo --primary-purple + --shadow-sm | src/styles/PriceChart.css:55-84 |
| Badge (`.stat-trend`) | `font-size: 0.875rem; font-weight: 500; padding: 0.25rem 0.5rem; border-radius: var(--radius-md)`; positivo: --success sobre rgba(16,185,129,0.1); negativo: --error sobre rgba(239,68,68,0.1) | src/styles/Dashboard.css:57-75 |
| Pílula de status (`.status-indicator` + `.status-dot`) | padding 0.5rem 1rem, raio lg, fundo --bg-secondary; dot 8px verde com pulse | src/styles/App.css:57-75 |
| Skeleton | AUSENTE. Só spinners (`.loading-spinner-large` 48px, `.chart-spinner` 40px, borda superior roxa, spin 1s) e a classe `.loading` (pulse) | src/styles/FlightSearch.css:293-301; src/styles/PriceChart.css:120-127; src/styles/globals.css:170-172 |
| Tooltip de gráfico (CSS, seletores `.recharts-tooltip-content/-label/-item`, que não são as classes reais do Recharts 2.x) | fundo --bg-overlay, borda --border-primary, raio lg, --shadow-xl, blur 12px | src/styles/PriceChart.css:295-312 |
| Tooltip de gráfico (inline, o que de fato se aplica) | CLARO: `backgroundColor: '#ffffff'`, `border: '1px solid #e5e7eb'`, `borderRadius: '8px'`, sombra 0 4px 6px -1px rgba(0,0,0,0.1) | src/components/charts/PriceChart.jsx:74-79 |

### 10. Tema

| Item | Valor | Origem |
|---|---|---|
| Tema | Somente escuro, fixo no :root (slate 900/800/700 + texto slate 50) | src/styles/globals.css:22-31, 62-65 |
| Tema claro | AUSENTE | - |
| Classes `dark:` / darkMode config | AUSENTE (não há Tailwind) | - |
| `prefers-color-scheme` / `[data-theme]` / toggle | AUSENTE | - |
| components.json | AUSENTE | - |
| Efeito "glass" | `.bg-glass`: rgba(30,41,59,0.8) + blur(12px) + borda rgba(255,255,255,0.1) | src/styles/globals.css:222-226 |
| Scrollbar | 8px, trilho --bg-secondary, thumb --primary-purple | src/styles/globals.css:106-121 |

### 11. Animações / keyframes

| Keyframe | Definição | Origem | Uso |
|---|---|---|---|
| pulse | opacity 1 -> 0.5 -> 1 | src/styles/globals.css:124-131 | `.loading` 2s cubic-bezier(0.4,0,0.6,1) infinite (globals.css:171); `.status-dot` 2s infinite (App.css:74) |
| spin | rotate(360deg) | src/styles/globals.css:133-137 | spinners 1s linear infinite (FlightSearch.css:210, 299; PriceChart.css:126) |
| fadeIn | opacity 0 + translateY(20px) -> 1 / 0 | src/styles/globals.css:139-148 | 0.6s ease-out em `.dashboard`, `.flight-search`, `.price-chart` (Dashboard.css:5; FlightSearch.css:3; PriceChart.css:11); 0.5s em `.tab-content` (App.css:143) |
| slideInRight | opacity 0 + translateX(30px) -> 1 / 0 | src/styles/globals.css:150-159 | `.miles-chart` 0.5s ease-out (PriceChart.css:276) |
| glow | box-shadow roxo 20px/0.3 <-> 30px/0.5 | src/styles/globals.css:161-168 | `.glow` 2s ease-in-out infinite (globals.css:187), não usada no JSX |
| --transition-fast / normal / slow | 0.15s ease / 0.3s ease / 0.5s ease (slow: 0 usos) | src/styles/globals.css:51-53 | - |

### 12. Paleta de gráficos

Não há tokens de gráfico (sem `--chart-*`); as cores são hex fixos no JSX, fora da paleta roxa do :root.

| Uso | Valor | Origem |
|---|---|---|
| Série de preço (linha, pontos e gradiente da área) | #3b82f6; gradiente de opacidade 0.3 -> 0.1; strokeWidth 2 | src/components/charts/PriceChart.jsx:56-57, 84-88 |
| Grade (PriceChart) | #e5e7eb, tracejado 3 3 | src/components/charts/PriceChart.jsx:60 |
| Eixos (PriceChart) | #6b7280 | src/components/charts/PriceChart.jsx:64, 69 |
| Série LATAM (milheiro) | #8884d8 (padrão dos exemplos do Recharts) | src/components/charts/MilhasChart.jsx:26 |
| Série Azul (milheiro) | #82ca9d (padrão dos exemplos do Recharts) | src/components/charts/MilhasChart.jsx:27 |
| Override CSS da grade | stroke --border-secondary (#334155), tracejado 3 3, !important | src/styles/PriceChart.css:315-319 |
| Override CSS dos ticks | fill --text-muted (#64748b), 0.75rem | src/styles/PriceChart.css:322-326 |
| Altura dos gráficos | 300 (ResponsiveContainer) | src/components/charts/PriceChart.jsx:52; src/components/charts/MilhasChart.jsx:19 |

