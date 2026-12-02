/**
 * Tema dos gráficos, derivado dos MESMOS tokens de `lib/design/tokens.ts` (que um teste confere
 * contra `app/globals.css`). Nenhuma cor nasce aqui: tudo é `tokenCor(...)`. O teste
 * `tests/unit/charts-theme.test.ts` falha se a paleta do tema divergir das CSS variables.
 *
 * Regras do método (skill dataviz): fundo transparente (o cartão é a superfície), grade e eixos
 * em linha fina sólida um passo acima da superfície, linhas de 2 px, barras de no máximo 24 px
 * com ponta arredondada de 4 px, marcador ≥ 8 px com anel de 2 px na cor da superfície, texto
 * sempre em tinta de texto (nunca na cor da série).
 */
import { SOMBRAS, tokenCor, TOKENS_COR } from "@/lib/design/tokens";

const cor = (nome: Parameters<typeof tokenCor>[0]) => tokenCor(nome).hex;

/** Ordem fixa, nunca reciclada: a série N usa `chart-N`. */
export const PALETA_CATEGORICA: readonly string[] = TOKENS_COR.filter((t) => t.grupo === "gráfico").map((t) => t.hex);

/** Do valor mais baixo (perto da superfície) ao mais alto (mais claro). */
export const PALETA_SEQUENCIAL: readonly string[] = TOKENS_COR.filter((t) => t.grupo === "sequencial").map((t) => t.hex);

/** Papéis de cor dos gráficos. Componentes usam estes nomes, nunca hex. */
export const CORES = {
  superficie: cor("surface"),
  fundo: cor("background"),
  grade: cor("border"),
  eixo: cor("border"),
  texto: cor("foreground"),
  textoSuave: cor("foreground-soft"),
  textoSecundario: cor("muted-foreground"),
  /** Série única / item em destaque (slot 1). */
  destaque: cor("chart-1"),
  /** Itens fora do destaque: cinza abaixo de 3:1 de propósito, com alívio pelo rótulo na ponta e pela tabela. */
  neutro: cor("input"),
  /** Linhas de referência (P50/P90/P99, igualdade): tinta de texto secundário, não é série. */
  referencia: cor("muted-foreground"),
  /** Marcador do usuário: ponto claro com anel da superfície, legível sobre qualquer série. */
  usuario: cor("foreground"),
  semDado: cor("muted"),
  hachura: cor("input"),
  tooltipFundo: cor("surface-raised"),
} as const;

export const FONTE_PADRAO = "Inter, ui-sans-serif, system-ui, sans-serif";

/** Tamanhos (px) da escala tipográfica: 2xs para eixos, xs para rótulos diretos. */
export const TAMANHO = { eixo: 11, rotulo: 12 } as const;

export const NOME_TEMA = "calculadora";

/** Estilo do tooltip HTML (mesmo painel flutuante dos tooltips da interface). */
export const TOOLTIP = {
  backgroundColor: CORES.tooltipFundo,
  borderWidth: 0,
  padding: [8, 10],
  textStyle: { color: CORES.textoSuave, fontSize: TAMANHO.rotulo },
  extraCssText: `box-shadow: ${SOMBRAS.overlay[0]}; border-radius: 6px; font-variant-numeric: tabular-nums; line-height: 1.45;`,
  confine: true,
} as const;

/** Raio de 4 px na ponta da barra, reto na linha de base. */
export const RAIO_BARRA_VERTICAL: [number, number, number, number] = [4, 4, 0, 0];
export const RAIO_BARRA_HORIZONTAL: [number, number, number, number] = [0, 4, 4, 0];
export const BARRA_MAX = 24;

export const MARCADOR_USUARIO = {
  symbol: "circle",
  symbolSize: 12,
  itemStyle: { color: CORES.usuario, borderColor: CORES.superficie, borderWidth: 2 },
} as const;

/**
 * Tema registrado no ECharts. `fonte` vem do runtime (a família que o next/font gerou), porque o
 * canvas não resolve CSS variables.
 */
export function criarTema(fonte: string = FONTE_PADRAO) {
  const eixo = {
    axisLine: { show: true, lineStyle: { color: CORES.eixo, width: 1 } },
    axisTick: { show: false },
    axisLabel: { color: CORES.textoSecundario, fontSize: TAMANHO.eixo, fontFamily: fonte },
    splitLine: { show: true, lineStyle: { color: CORES.grade, width: 1, type: "solid" } },
    nameTextStyle: { color: CORES.textoSecundario, fontSize: TAMANHO.eixo, fontFamily: fonte },
  };
  return {
    color: [...PALETA_CATEGORICA],
    backgroundColor: "transparent",
    textStyle: { fontFamily: fonte, color: CORES.textoSuave, fontSize: TAMANHO.rotulo },
    grid: { left: 8, right: 16, top: 16, bottom: 8, containLabel: true },
    categoryAxis: { ...eixo, splitLine: { show: false } },
    valueAxis: { ...eixo, axisLine: { show: false } },
    logAxis: { ...eixo, axisLine: { show: false } },
    tooltip: TOOLTIP,
    line: {
      lineStyle: { width: 2, cap: "round", join: "round" },
      symbol: "circle",
      symbolSize: 8,
      showSymbol: false,
      smooth: false,
      emphasis: { focus: "none", lineStyle: { width: 2 } },
    },
    bar: { barMaxWidth: BARRA_MAX, itemStyle: { borderRadius: RAIO_BARRA_VERTICAL } },
    scatter: { symbolSize: 10, itemStyle: { borderColor: CORES.superficie, borderWidth: 2 } },
    markLine: { symbol: "none", silent: true },
  };
}

/** Escapa texto vindo da API antes de pô-lo no HTML do tooltip. */
export function escaparHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Linha do tooltip: amostra da cor (marca) + rótulo em tinta de texto + valor tabular. */
export function linhaTooltip(rotulo: string, valor: string, amostra?: string): string {
  const marca = amostra
    ? `<span style="display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:6px;background:${amostra}"></span>`
    : "";
  return `<div style="display:flex;justify-content:space-between;gap:16px;align-items:center"><span>${marca}${escaparHtml(rotulo)}</span><span style="color:${CORES.texto};font-weight:500">${escaparHtml(valor)}</span></div>`;
}

export function tituloTooltip(texto: string): string {
  return `<div style="color:${CORES.texto};font-weight:600;margin-bottom:4px">${escaparHtml(texto)}</div>`;
}

let cacheHachura: { image: HTMLCanvasElement; repeat: "repeat" } | undefined;

/**
 * Padrão hachurado a 45° para "sem dado" e cauda aberta: traço fino na cor de `input` sobre
 * `muted`. Só existe no navegador (usa canvas).
 */
export function padraoHachura(): { image: HTMLCanvasElement; repeat: "repeat" } | string {
  if (typeof document === "undefined") return CORES.semDado;
  if (cacheHachura) return cacheHachura;
  const lado = 8;
  const canvas = document.createElement("canvas");
  canvas.width = lado;
  canvas.height = lado;
  const ctx = canvas.getContext("2d");
  if (!ctx) return CORES.semDado;
  ctx.fillStyle = CORES.semDado;
  ctx.fillRect(0, 0, lado, lado);
  ctx.strokeStyle = CORES.hachura;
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
  cacheHachura = { image: canvas, repeat: "repeat" };
  return cacheHachura;
}
