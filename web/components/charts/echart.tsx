"use client";

import { useReducedMotion } from "framer-motion";
import * as React from "react";

import { echarts, garantirTema, type EChartsType } from "@/lib/charts/echarts";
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

  React.useEffect(() => {
    const el = elemento.current;
    if (!el) return;
    const inst = echarts.init(el, garantirTema(), { renderer: "canvas" });
    instancia.current = inst;
    setLargura(el.clientWidth);
    const observador = new ResizeObserver(() => {
      setLargura(el.clientWidth);
      inst.resize();
    });
    observador.observe(el);
    const desregistrar = registrar?.(() =>
      inst.getDataURL({ type: "png", pixelRatio: 2, backgroundColor: CORES.superficie }),
    );
    return () => {
      desregistrar?.();
      observador.disconnect();
      inst.dispose();
      instancia.current = null;
    };
  }, [registrar]);

  const ctx = React.useMemo<ContextoOpcao>(() => ({ largura, compacto: largura > 0 && largura < 480 }), [largura]);
  const alturaPx = typeof altura === "function" ? altura(ctx) : altura;

  React.useEffect(() => {
    const inst = instancia.current;
    if (!inst || largura === 0) return;
    const base = opcao(ctx) as Record<string, unknown>;
    inst.setOption(
      { animationDuration: 400, animationEasing: "cubicOut", ...base, animation: !reduzir && base.animation !== false },
      { notMerge: true },
    );
    inst.resize();
  }, [opcao, ctx, reduzir, largura, alturaPx]);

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
