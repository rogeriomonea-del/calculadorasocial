/**
 * Registro dos tokens de cor, nos dois temas (claro, o padrão quando o sistema pede claro, e escuro).
 * É a fonte que a página /_design mostra e que os testes conferem contra `app/globals.css` e
 * `docs/design-tokens-calculadora.md`. Os valores em CSS são canais RGB ("15 23 42") para que o
 * Tailwind aceite modificadores de opacidade (`bg-primary/15`); aqui ficam em hex, que é como as
 * pessoas leem.
 */

export type GrupoCor = "superfície" | "texto" | "marca" | "estado" | "gráfico" | "sequencial";

export type Tema = "claro" | "escuro";
export const TEMAS: readonly Tema[] = ["claro", "escuro"];

export interface TokenCor {
  /** Nome do token; a CSS variable é `--${nome}`. */
  nome: string;
  claro: `#${string}`;
  escuro: `#${string}`;
  grupo: GrupoCor;
  uso: string;
}

export const TOKENS_COR = [
  // Superfícies. Claro: papel quente e cartões um tom acima dele (sem sombra). Escuro: azul-petróleo
  // profundo; a elevação vem da luminosidade da superfície.
  { nome: "background", claro: "#f5f0e4", escuro: "#0e1a1f", grupo: "superfície", uso: "Fundo da página" },
  { nome: "surface", claro: "#fbf8f0", escuro: "#14252b", grupo: "superfície", uso: "Cartões e painéis" },
  { nome: "surface-raised", claro: "#fffdf8", escuro: "#1c3038", grupo: "superfície", uso: "Popover, tooltip, item ativo" },
  { nome: "border", claro: "#ddd3bf", escuro: "#2b414a", grupo: "superfície", uso: "Fios: divisórias e borda de cartão" },
  { nome: "input", claro: "#8a7f6a", escuro: "#5f7e88", grupo: "superfície", uso: "Borda de campo de formulário" },
  { nome: "ring", claro: "#1f1b14", escuro: "#f4efe2", grupo: "superfície", uso: "Anel de foco (tinta de texto: visível também sobre a marca)" },
  { nome: "muted", claro: "#ebe4d3", escuro: "#1c3038", grupo: "superfície", uso: "Preenchimento neutro (hover, trilho)" },

  // Texto
  { nome: "foreground", claro: "#1f1b14", escuro: "#f4efe2", grupo: "texto", uso: "Títulos e valores" },
  { nome: "foreground-soft", claro: "#3e382d", escuro: "#d0cbbb", grupo: "texto", uso: "Corpo de texto" },
  { nome: "muted-foreground", claro: "#645c4c", escuro: "#9db0b4", grupo: "texto", uso: "Rótulos, legendas, eixos" },

  // Marca: o único acento saturado, reservado ao "Você" e ao foco/links
  { nome: "primary", claro: "#4338ca", escuro: "#9aa3ff", grupo: "marca", uso: "Ação principal, links, \"Você\"" },
  { nome: "primary-foreground", claro: "#fffdf8", escuro: "#0e1a1f", grupo: "marca", uso: "Texto sobre primary" },
  { nome: "secondary", claro: "#ebe4d3", escuro: "#1c3038", grupo: "marca", uso: "Pill de navegação ativa (neutro: a marca fica para o primário e o \"Você\")" },
  { nome: "secondary-foreground", claro: "#1f1b14", escuro: "#f4efe2", grupo: "marca", uso: "Texto sobre secondary" },
  { nome: "accent", claro: "#ebe4d3", escuro: "#1c3038", grupo: "marca", uso: "Destaque de item em menu" },
  { nome: "accent-foreground", claro: "#1f1b14", escuro: "#f4efe2", grupo: "marca", uso: "Texto sobre accent" },

  // Estados
  { nome: "destructive", claro: "#b3203a", escuro: "#ff8296", grupo: "estado", uso: "Ação destrutiva, erro" },
  { nome: "destructive-foreground", claro: "#fffdf8", escuro: "#0e1a1f", grupo: "estado", uso: "Texto sobre destructive" },
  { nome: "success", claro: "#1a6b47", escuro: "#4cd698", grupo: "estado", uso: "Confirmação" },
  { nome: "success-foreground", claro: "#fffdf8", escuro: "#0e1a1f", grupo: "estado", uso: "Texto sobre success" },
  { nome: "warning", claro: "#8a5300", escuro: "#f0b53a", grupo: "estado", uso: "Aviso, dado estimado" },
  { nome: "warning-foreground", claro: "#fffdf8", escuro: "#0e1a1f", grupo: "estado", uso: "Texto sobre warning" },
  { nome: "profit", claro: "#1a6b47", escuro: "#4cd698", grupo: "estado", uso: "Variação positiva" },
  { nome: "loss", claro: "#b3203a", escuro: "#ff8296", grupo: "estado", uso: "Variação negativa" },

  // Gráficos (categórica, atribuída por índice). Nenhuma é o matiz do acento: a série 1 é azul-petróleo.
  { nome: "chart-1", claro: "#0e7490", escuro: "#38bdd8", grupo: "gráfico", uso: "Série 1 (petróleo)" },
  { nome: "chart-2", claro: "#b45309", escuro: "#e08a24", grupo: "gráfico", uso: "Série 2 (âmbar)" },
  { nome: "chart-3", claro: "#be123c", escuro: "#f0617f", grupo: "gráfico", uso: "Série 3 (carmim)" },
  { nome: "chart-4", claro: "#4d7c0f", escuro: "#a3c93a", grupo: "gráfico", uso: "Série 4 (oliva)" },
  { nome: "chart-5", claro: "#7e22ce", escuro: "#b07cf5", grupo: "gráfico", uso: "Série 5 (violeta)" },
  { nome: "chart-6", claro: "#15803d", escuro: "#3fcf8e", grupo: "gráfico", uso: "Série 6 (verde)" },
  { nome: "chart-7", claro: "#c026d3", escuro: "#e879f9", grupo: "gráfico", uso: "Série 7 (magenta)" },
  { nome: "chart-8", claro: "#7c5e45", escuro: "#c7a78a", grupo: "gráfico", uso: "Série 8 (terra)" },

  // Sequencial para mapas: um só matiz (ocre, longe do acento), luminância monotônica.
  // Claro: valor maior = mais escuro (mais tinta no papel). Escuro: valor maior = mais claro.
  { nome: "sequential-1", claro: "#ccac76", escuro: "#785f32", grupo: "sequencial", uso: "Faixa mais baixa" },
  { nome: "sequential-2", claro: "#b69255", escuro: "#9c7a3d", grupo: "sequencial", uso: "Faixa 2" },
  { nome: "sequential-3", claro: "#9f7932", escuro: "#bf9752", grupo: "sequencial", uso: "Faixa 3" },
  { nome: "sequential-4", claro: "#876114", escuro: "#dcb46e", grupo: "sequencial", uso: "Faixa 4" },
  { nome: "sequential-5", claro: "#694900", escuro: "#f0cf98", grupo: "sequencial", uso: "Faixa 5" },
  { nome: "sequential-6", claro: "#483000", escuro: "#fae9ce", grupo: "sequencial", uso: "Faixa mais alta" },
] as const satisfies readonly TokenCor[];

export type NomeTokenCor = (typeof TOKENS_COR)[number]["nome"];

/** Limite WCAG 2.x: 4,5 para texto normal; 3 para texto grande, ícones, gráficos e anel de foco. */
export type Limite = 4.5 | 3;

export interface ParContraste {
  frente: NomeTokenCor;
  fundo: NomeTokenCor;
  minimo: Limite;
  uso: string;
}

const FUNDOS_DE_TEXTO = ["background", "surface", "surface-raised"] as const;

/**
 * Todos os pares frente/fundo que a interface usa. Usar um par fora desta lista exige
 * acrescentá-lo aqui — e o teste de contraste passa a cobri-lo.
 */
export const PARES_CONTRASTE: readonly ParContraste[] = [
  // Texto neutro em qualquer superfície
  ...FUNDOS_DE_TEXTO.flatMap((fundo) =>
    (["foreground", "foreground-soft", "muted-foreground"] as const).map((frente) => ({
      frente,
      fundo,
      minimo: 4.5 as const,
      uso: "texto",
    })),
  ),
  // Texto de estado (valores de ganho/perda, avisos) em fundo e cartão
  ...(["background", "surface"] as const).flatMap((fundo) =>
    (["primary", "profit", "loss", "warning", "destructive", "success"] as const).map((frente) => ({
      frente,
      fundo,
      minimo: 4.5 as const,
      uso: "texto colorido",
    })),
  ),
  // Texto sobre preenchimentos
  { frente: "primary-foreground", fundo: "primary", minimo: 4.5, uso: "botão principal" },
  { frente: "secondary-foreground", fundo: "secondary", minimo: 4.5, uso: "pill ativa" },
  { frente: "accent-foreground", fundo: "accent", minimo: 4.5, uso: "item de menu destacado" },
  { frente: "destructive-foreground", fundo: "destructive", minimo: 4.5, uso: "botão destrutivo" },
  { frente: "success-foreground", fundo: "success", minimo: 4.5, uso: "selo de sucesso" },
  { frente: "warning-foreground", fundo: "warning", minimo: 4.5, uso: "selo de aviso" },
  { frente: "muted-foreground", fundo: "muted", minimo: 4.5, uso: "texto em trilho/hover" },
  { frente: "foreground", fundo: "muted", minimo: 4.5, uso: "texto em hover" },
  // Componentes não textuais (WCAG 1.4.11)
  ...FUNDOS_DE_TEXTO.map((fundo) => ({ frente: "ring" as const, fundo, minimo: 3 as const, uso: "anel de foco" })),
  { frente: "input", fundo: "background", minimo: 3, uso: "borda de campo" },
  { frente: "input", fundo: "surface", minimo: 3, uso: "borda de campo em cartão" },
  // Séries de gráfico sobre o fundo e o cartão
  ...(["background", "surface"] as const).flatMap((fundo) =>
    (["chart-1", "chart-2", "chart-3", "chart-4", "chart-5", "chart-6", "chart-7", "chart-8"] as const).map(
      (frente) => ({ frente, fundo, minimo: 3 as const, uso: "série de gráfico" }),
    ),
  ),
];

export function hexParaCanais(hex: string): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`Hex inválido: ${hex}`);
  return [m[1], m[2], m[3]].map((c) => parseInt(c ?? "0", 16)).join(" ");
}

function luminanciaCanal(c: number): number {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

/** Luminância relativa WCAG 2.x. */
export function luminancia(hex: string): number {
  const [r = 0, g = 0, b = 0] = hexParaCanais(hex).split(" ").map(Number);
  return 0.2126 * luminanciaCanal(r) + 0.7152 * luminanciaCanal(g) + 0.0722 * luminanciaCanal(b);
}

/** Razão de contraste WCAG 2.x entre duas cores (1 a 21). */
export function contraste(a: string, b: string): number {
  const la = luminancia(a);
  const lb = luminancia(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export function tokenCor(nome: NomeTokenCor): TokenCor {
  const token = TOKENS_COR.find((t) => t.nome === nome);
  if (!token) throw new Error(`Token desconhecido: ${nome}`);
  return token;
}

/** Hex de um token num tema. */
export function hexDoTema(nome: NomeTokenCor, tema: Tema): string {
  return tokenCor(nome)[tema];
}

/* ------------------------------------------------------------------------------------------ */
/* Tokens não cromáticos: lidos pelo tailwind.config.ts e exibidos em /_design.                */
/* ------------------------------------------------------------------------------------------ */

/** Escala tipográfica: [tamanho, altura de linha, papel]. */
export const ESCALA_TIPOGRAFICA = {
  "2xs": ["0.6875rem", "1rem", "Eixo de gráfico, selo"],
  xs: ["0.75rem", "1rem", "Rótulo, cabeçalho de tabela"],
  sm: ["0.875rem", "1.25rem", "Interface, corpo compacto"],
  base: ["1rem", "1.5rem", "Corpo de texto"],
  lg: ["1.125rem", "1.75rem", "Título de cartão"],
  xl: ["1.25rem", "1.75rem", "Valor de KPI"],
  "2xl": ["1.5rem", "2rem", "Título de página"],
  "3xl": ["1.875rem", "2.25rem", "Valor de destaque"],
  "4xl": ["2.25rem", "2.5rem", "Display"],
} as const;

/** Raios. Só cartões e painéis usam `xl`; controles usam `md`/`lg` — nada de canto redondo em tudo. */
export const RAIOS = {
  none: ["0", "Tabelas, divisórias"],
  sm: ["0.25rem", "Marcador de legenda, selo"],
  md: ["0.375rem", "Campo, botão pequeno"],
  lg: ["0.5rem", "Botão, aba"],
  xl: ["0.875rem", "Cartão, painel"],
  "2xl": ["1.125rem", "Diálogo, popover"],
  full: ["9999px", "Pill de navegação"],
} as const;

/** Passos de espaçamento em uso (escala de 4 px do Tailwind). */
export const ESPACOS = [
  ["1", "0.25rem"],
  ["1.5", "0.375rem"],
  ["2", "0.5rem"],
  ["3", "0.75rem"],
  ["4", "1rem"],
  ["5", "1.25rem"],
  ["6", "1.5rem"],
  ["8", "2rem"],
  ["10", "2.5rem"],
  ["12", "3rem"],
  ["16", "4rem"],
] as const;

/**
 * Sombras: substituem (não estendem) as do Tailwind, para que não exista `shadow-lg` genérico.
 * Cartões não têm sombra; só camadas flutuantes têm.
 */
export const SOMBRAS = {
  none: ["none", "Padrão de cartões e controles"],
  edge: ["inset 0 1px 0 0 rgb(255 255 255 / 0.04)", "Brilho de 1 px no topo de superfície elevada"],
  overlay: ["0 12px 32px -8px rgb(20 14 6 / 0.4), 0 0 0 1px rgb(var(--border))", "Popover, tooltip, diálogo"],
} as const;
