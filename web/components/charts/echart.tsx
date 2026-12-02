"use client";

import { useReducedMotion } from "framer-motion";
import * as React from "react";

import type { EChartsType } from "@/lib/charts/echarts";
import { CORES } from "@/lib/charts/theme";
import { cn } from "@/lib/utils";

import { useRegistrarExportacao } from "./exportacao";

type Opcao = Parameters<EChartsType["setOption"]>[0];

export interface ContextoOpcao {
  /** Largura do contêiner em px (0 antes da primeira medida). */
  largura: number;
  /** Abaixo de 480 px: menos marcas de eixo, rótulos curtos. */
  compacto: boolean;
}

export interface EChartProps {
  /** Monta a opção do ECharts para a largura atual. Memorize com useCallback. */
  opcao: (ctx: ContextoOpcao) => Opcao;
  /** Altura do gráfico; pode depender da largura. */
  altura: number | ((ctx: ContextoOpcao) => number);
  /** Descrição curta do que o gráfico mostra (nome acessível do canvas). */
  rotulo: string;
  className?: string;
}

/**
 * Invólucro mínimo do ECharts (núcleo por módulo, canvas, tema dos tokens). Redimensiona com o
 * contêiner, desliga animação com `prefers-reduced-motion` e registra a exportação PNG na
 * moldura (ChartFrame) que o contém.
 */
export function EChart({ opcao, altura, rotulo, className }: EChartProps) {
  const elemento = React.useRef<HTMLDivElement>(null);
  const instancia = React.useRef<EChartsType | null>(null);
  const reduzir = useReducedMotion() ?? false;
  const [largura, setLargura] = React.useState(0);
  const registrar = useRegistrarExportacao();
  const [pronto, setPronto] = React.useState(false);

  React.useEffect(() => {
    const el = elemento.current;
    if (!el) return;
    let vivo = true;
    let desregistrar: (() => void) | undefined;
    setLargura(el.clientWidth);
    const observador = new ResizeObserver(() => {
      setLargura(el.clientWidth);
      instancia.current?.resize();
    });
    observador.observe(el);
    // O ECharts chega num chunk próprio: a página pinta (moldura, legenda, tabela) sem esperar por ele.
    void import("@/lib/charts/echarts").then(({ echarts, garantirTema }) => {
      if (!vivo) return;
      const inst = echarts.init(el, garantirTema(), { renderer: "canvas" });
      instancia.current = inst;
      desregistrar = registrar?.(() => inst.getDataURL({ type: "png", pixelRatio: 2, backgroundColor: CORES.superficie }));
      setPronto(true);
    });
    return () => {
      vivo = false;
      desregistrar?.();
      observador.disconnect();
      instancia.current?.dispose();
      instancia.current = null;
      setPronto(false);
    };
  }, [registrar]);

  const ctx = React.useMemo<ContextoOpcao>(() => ({ largura, compacto: largura > 0 && largura < 480 }), [largura]);
  const alturaPx = typeof altura === "function" ? altura(ctx) : altura;

  React.useEffect(() => {
    const inst = instancia.current;
    if (!pronto || !inst || largura === 0) return;
    const base = opcao(ctx) as Record<string, unknown>;
    inst.setOption(
      { animationDuration: 400, animationEasing: "cubicOut", ...base, animation: !reduzir && base.animation !== false },
      { notMerge: true },
    );
    inst.resize();
  }, [opcao, ctx, reduzir, largura, alturaPx, pronto]);

  return (
    <div
      ref={elemento}
      role="img"
      aria-label={rotulo}
      className={cn("w-full", className)}
      style={{ height: alturaPx }}
    />
  );
}
