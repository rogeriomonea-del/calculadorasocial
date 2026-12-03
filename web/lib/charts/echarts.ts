/**
 * ECharts importado por módulo: só o núcleo, os tipos de gráfico e os componentes que a
 * calculadora usa, com renderer canvas. Mapas ficam fora daqui (veja `echarts-mapa.ts`, carregado
 * sob demanda), para não entrarem no chunk inicial.
 */
import { BarChart, CustomChart, LineChart, ScatterChart } from "echarts/charts";
import { GridComponent, MarkAreaComponent, MarkLineComponent, MarkPointComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";

import type { Tema } from "@/lib/design/tokens";

import { criarTema, FONTE_PADRAO, lerCores, nomeTema } from "./theme";

echarts.use([
  LineChart,
  BarChart,
  ScatterChart,
  CustomChart,
  GridComponent,
  TooltipComponent,
  MarkLineComponent,
  MarkPointComponent,
  MarkAreaComponent,
  CanvasRenderer,
]);

const temasRegistrados = new Set<Tema>();

/** Família real do texto gerada pelo next/font (o canvas não lê `var(--font-texto)`). */
function fonteDoDocumento(): string {
  if (typeof document === "undefined") return FONTE_PADRAO;
  const familia = getComputedStyle(document.body).fontFamily;
  return familia || FONTE_PADRAO;
}

/** Registra o tema ECharts do tema ativo (uma vez por tema), já com a fonte do documento. */
export function garantirTema(tema: Tema): string {
  if (!temasRegistrados.has(tema)) {
    echarts.registerTheme(nomeTema(tema), criarTema(lerCores(tema), fonteDoDocumento()));
    temasRegistrados.add(tema);
  }
  return nomeTema(tema);
}

export { echarts };
export type { EChartsType } from "echarts/core";
