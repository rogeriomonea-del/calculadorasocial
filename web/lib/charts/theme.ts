/**
 * Tema dos gráficos, derivado dos MESMOS tokens de `lib/design/tokens.ts` (que um teste confere
 * contra `app/globals.css`). Nenhuma cor nasce aqui: tudo é `tokenCor(...)`. O teste
 * `tests/unit/charts.test.ts` falha se a paleta do tema divergir das CSS variables. Tamanhos de
 * texto e o raio do tooltip vêm da escala tipográfica e dos raios do mesmo arquivo.
 *
 * Papel fixo da marca: `primary` é SEMPRE "você" (marca de 10 px com anel de 2 px na cor do
 * fundo e rótulo "Você" em `foreground` 12 px semibold). A população fica em neutros.
 *
 * Regras do método (skill dataviz): fundo transparente (a figura fica sobre o fundo), grade e eixos
 * em linha fina sólida um passo acima da superfície, linhas de 2 px, barras de no máximo 24 px
 * com ponta arredondada de 4 px, marcador ≥ 8 px com anel de 2 px na cor da superfície, texto
 * sempre em tinta de texto (nunca na cor da série).
 */
import * as React from "react";

import { ESCALA_TIPOGRAFICA, hexDoTema, RAIOS, SOMBRAS, TOKENS_COR, type NomeTokenCor, type Tema } from "@/lib/design/tokens";

import { temaAtivo, useTemaAtivo } from "./tema-ativo";

/** Papéis de cor dos gráficos: nome do papel → token. Componentes usam os papéis, nunca hex. */
const PAPEL_TOKEN = {
  superficie: "surface",
  fundo: "background",
  grade: "border",
  eixo: "border",
  texto: "foreground",
  textoSuave: "foreground-soft",
  textoSecundario: "muted-foreground",
  /** Série única / item em destaque (slot 1). Não use para "você": esse é `usuario`. */
  destaque: "chart-1",
  /** A população (curva, barras, pessoas que ganham menos): neutro legível, nunca a marca. */
  populacao: "muted-foreground",
  /** População em segundo plano (quem ganha mais, no pictograma). */
  populacaoFraca: "border",
  /** Itens fora do destaque: abaixo de 3:1 de propósito, com alívio pelo rótulo na ponta e pela tabela. */
  neutro: "input",
  /** Linhas de referência (P50/P90/P99, igualdade): tinta de texto secundário, não é série. */
  referencia: "muted-foreground",
  /** "Você": a única coisa na cor da marca em todo gráfico. */
  usuario: "primary",
  /** Texto do rótulo "Você". */
  usuarioTexto: "foreground",
  semDado: "muted",
  hachura: "input",
  tooltipFundo: "surface-raised",
} as const satisfies Record<string, NomeTokenCor>;

export type PapelCor = keyof typeof PAPEL_TOKEN;
export interface Cores extends Record<PapelCor, string> {
  /** Ordem fixa, nunca reciclada: a série N usa `chart-N`. */
  categorica: readonly string[];
  /** Do valor mais baixo ao mais alto (no claro, do mais claro ao mais escuro; no escuro, o inverso). */
  sequencial: readonly string[];
}

function montar(cor: (nome: NomeTokenCor) => string): Cores {
  const papeis = Object.fromEntries(
    (Object.entries(PAPEL_TOKEN) as [PapelCor, NomeTokenCor][]).map(([papel, nome]) => [papel, cor(nome)]),
  ) as Record<PapelCor, string>;
  const grupo = (g: string) => TOKENS_COR.filter((t) => t.grupo === g).map((t) => cor(t.nome));
  return { ...papeis, categorica: grupo("gráfico"), sequencial: grupo("sequencial") };
}

/** Cores de um tema direto do registro (sem DOM): servidor, testes e reserva. */
export function coresDoTema(tema: Tema): Cores {
  return montar((nome) => hexDoTema(nome, tema));
}

function hexDaVariavel(nome: NomeTokenCor): string | null {
  const bruto = getComputedStyle(document.documentElement).getPropertyValue(`--${nome}`);
  const m = /^\s*(\d+)\s+(\d+)\s+(\d+)\s*$/.exec(bruto);
  if (!m) return null;
  return `#${[m[1], m[2], m[3]].map((c) => Number(c).toString(16).padStart(2, "0")).join("")}`;
}

const cacheCores = new Map<Tema, Cores>();

/** Descarta as cores lidas (testes que trocam as variáveis CSS). */
export function esquecerCoresLidas(): void {
  cacheCores.clear();
}

/**
 * Cores do tema ativo, lidas das CSS variables computadas (a mesma fonte que a interface usa). O
 * canvas não resolve `var(--x)`, por isso as cores chegam aqui como hex. Sem DOM, vale o registro.
 */
export function lerCores(tema: Tema = temaAtivo()): Cores {
  if (typeof document === "undefined") return coresDoTema(tema);
  const guardado = cacheCores.get(tema);
  if (guardado) return guardado;
  const lidas = montar((nome) => hexDaVariavel(nome) ?? hexDoTema(nome, tema));
  cacheCores.set(tema, lidas);
  return lidas;
}

/** Cores do tema ativo, reativas: o componente redesenha quando o tema muda. */
export function useCores(): Cores {
  const tema = useTemaAtivo();
  return React.useMemo(() => lerCores(tema), [tema]);
}

export const FONTE_PADRAO = "'Source Sans 3', ui-sans-serif, system-ui, sans-serif";

const PX_POR_REM = 16;
const px = (rem: string) => Number.parseFloat(rem) * PX_POR_REM;

/** Tamanhos (px) da escala tipográfica: 2xs para eixos, xs para rótulos diretos. */
export const TAMANHO = { eixo: px(ESCALA_TIPOGRAFICA["2xs"][0]), rotulo: px(ESCALA_TIPOGRAFICA.xs[0]) } as const;

/** Raio do tooltip: o `md` dos raios (o mesmo do painel de tooltip da interface). */
const RAIO_TOOLTIP = px(RAIOS.md[0]);

/** Nome do tema ECharts de cada tema da interface (o ECharts aplica o tema na criação da instância). */
export const nomeTema = (tema: Tema) => `calculadora-${tema}`;

/** Estilo do tooltip HTML (mesmo painel flutuante dos tooltips da interface). */
export function tooltipBase(cores: Cores) {
  return {
    backgroundColor: cores.tooltipFundo,
    borderWidth: 0,
    padding: [8, 10],
    textStyle: { color: cores.textoSuave, fontSize: TAMANHO.rotulo },
    extraCssText: `box-shadow: ${SOMBRAS.overlay[0]}; border-radius: ${RAIO_TOOLTIP}px; font-variant-numeric: tabular-nums; line-height: 1.45;`,
    confine: true,
  } as const;
}

/** Raio de 4 px na ponta da barra, reto na linha de base. */
export const RAIO_BARRA_VERTICAL: [number, number, number, number] = [4, 4, 0, 0];
export const RAIO_BARRA_HORIZONTAL: [number, number, number, number] = [0, 4, 4, 0];
export const BARRA_MAX = 24;

/** Marca do "você": 10 px na cor da marca, anel de 2 px na cor do fundo que está por baixo. */
export function marcadorUsuario(cores: Cores) {
  return {
    symbol: "circle",
    symbolSize: 10,
    itemStyle: { color: cores.usuario, borderColor: cores.fundo, borderWidth: 2 },
  } as const;
}

/** Rótulo "Você": tinta de texto, 12 px semibold (nunca na cor da série). */
export function rotuloUsuario(cores: Cores) {
  return { color: cores.usuarioTexto, fontSize: TAMANHO.rotulo, fontWeight: 600 } as const;
}

/**
 * Tema registrado no ECharts. `fonte` vem do runtime (a família que o next/font gerou), porque o
 * canvas não resolve CSS variables.
 */
export function criarTema(cores: Cores, fonte: string = FONTE_PADRAO) {
  const eixo = {
    axisLine: { show: true, lineStyle: { color: cores.eixo, width: 1 } },
    axisTick: { show: false },
    axisLabel: { color: cores.textoSecundario, fontSize: TAMANHO.eixo, fontFamily: fonte },
    splitLine: { show: true, lineStyle: { color: cores.grade, width: 1, type: "solid" } },
    nameTextStyle: { color: cores.textoSecundario, fontSize: TAMANHO.eixo, fontFamily: fonte },
  };
  return {
    color: [...cores.categorica],
    backgroundColor: "transparent",
    textStyle: { fontFamily: fonte, color: cores.textoSuave, fontSize: TAMANHO.rotulo },
    grid: { left: 8, right: 16, top: 16, bottom: 8, containLabel: true },
    categoryAxis: { ...eixo, splitLine: { show: false } },
    valueAxis: { ...eixo, axisLine: { show: false } },
    logAxis: { ...eixo, axisLine: { show: false } },
    tooltip: tooltipBase(cores),
    line: {
      lineStyle: { width: 2, cap: "round", join: "round" },
      symbol: "circle",
      symbolSize: 8,
      showSymbol: false,
      smooth: false,
      emphasis: { focus: "none", lineStyle: { width: 2 } },
    },
    bar: { barMaxWidth: BARRA_MAX, itemStyle: { borderRadius: RAIO_BARRA_VERTICAL } },
    scatter: { symbolSize: 10, itemStyle: { borderColor: cores.fundo, borderWidth: 2 } },
    markLine: { symbol: "none", silent: true },
  };
}

/** Escapa texto vindo da API antes de pô-lo no HTML do tooltip. */
export function escaparHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Linha do tooltip: amostra da cor (marca) + rótulo em tinta de texto + valor tabular. */
export function linhaTooltip(rotulo: string, valor: string, amostra?: string): string {
  const cores = lerCores();
  const marca = amostra
    ? `<span style="display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:6px;background:${amostra}"></span>`
    : "";
  return `<div style="display:flex;justify-content:space-between;gap:16px;align-items:center"><span>${marca}${escaparHtml(rotulo)}</span><span style="color:${cores.texto};font-weight:500">${escaparHtml(valor)}</span></div>`;
}

export function tituloTooltip(texto: string): string {
  const cores = lerCores();
  return `<div style="color:${cores.texto};font-weight:600;margin-bottom:4px">${escaparHtml(texto)}</div>`;
}

const cacheHachura = new Map<Tema, { image: HTMLCanvasElement; repeat: "repeat" }>();

/**
 * Padrão hachurado a 45° para "sem dado" e cauda aberta: traço fino na cor de `input` sobre
 * `muted`. Só existe no navegador (usa canvas); um por tema.
 */
export function padraoHachura(): { image: HTMLCanvasElement; repeat: "repeat" } | string {
  const cores = lerCores();
  if (typeof document === "undefined") return cores.semDado;
  const tema = temaAtivo();
  const guardado = cacheHachura.get(tema);
  if (guardado) return guardado;
  const lado = 8;
  const canvas = document.createElement("canvas");
  canvas.width = lado;
  canvas.height = lado;
  const ctx = canvas.getContext("2d");
  if (!ctx) return cores.semDado;
  ctx.fillStyle = cores.semDado;
  ctx.fillRect(0, 0, lado, lado);
  ctx.strokeStyle = cores.hachura;
  ctx.lineWidth = 1;
  ctx.beginPath();
  // Diagonal contínua entre ladrilhos: o traço principal e as duas pontas.
  ctx.moveTo(0, lado);
  ctx.lineTo(lado, 0);
  ctx.moveTo(-1, 1);
  ctx.lineTo(1, -1);
  ctx.moveTo(lado - 1, lado + 1);
  ctx.lineTo(lado + 1, lado - 1);
  ctx.stroke();
  const novo = { image: canvas, repeat: "repeat" as const };
  cacheHachura.set(tema, novo);
  return novo;
}
