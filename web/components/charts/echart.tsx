"use client";

import { useReducedMotion } from "framer-motion";
import * as React from "react";

import type { EChartsType } from "@/lib/charts/echarts";
import { useTemaAtivo } from "@/lib/charts/tema-ativo";
import { type Cores, useCores } from "@/lib/charts/theme";
import { cn } from "@/lib/utils";

import { useRegistrarExportacao } from "./exportacao";

type Opcao = Parameters<EChartsType["setOption"]>[0];

export interface ContextoOpcao {
  /** Largura do contêiner em px (0 antes da primeira medida). */
  largura: number;
  /** Abaixo de 480 px: menos marcas de eixo, rótulos curtos. */
  compacto: boolean;
  /** Cores do tema ativo: a opção do gráfico usa estes papéis, nunca hex. */
  cores: Cores;
}

/** Distância além da tela em que um gráfico já começa a carregar (rolagem não vê o esqueleto). */
const MARGEM_ATIVACAO = "200px 0px";

let nucleoPronto = false;
const aoCarregarNucleo = new Set<() => void>();

/** Importa o núcleo do ECharts (chunk próprio) uma vez; avisa os gráficos que esperam por ele. */
function carregarNucleo() {
  return import("@/lib/charts/echarts").then((m) => {
    if (!nucleoPronto) {
      nucleoPronto = true;
      aoCarregarNucleo.forEach((f) => f());
      aoCarregarNucleo.clear();
    }
    return m;
  });
}

/** Roda `fn` em tempo ocioso (com teto), para não disputar a primeira pintura. Devolve o cancelamento. */
function quandoOcioso(fn: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(fn, { timeout: 1500 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(fn, 1);
  return () => window.clearTimeout(id);
}

/**
 * Diz quando um gráfico deve baixar e iniciar o ECharts (ou a malha do mapa): quando o elemento
 * chega perto da tela, ou, depois que algum gráfico da página já trouxe o núcleo, em tempo ocioso.
 * Antes disso nada do ECharts nem das malhas é pedido: a página pinta texto, moldura e tabela sem ele.
 */
export function useAtivacaoGrafico(el: Element | null): boolean {
  const [ativo, setAtivo] = React.useState(false);
  React.useEffect(() => {
    if (!el || ativo) return;
    let cancelar: (() => void) | undefined;
    const ativar = () => {
      cancelar ??= quandoOcioso(() => setAtivo(true));
    };
    const observador = new IntersectionObserver(
      (entradas) => entradas.some((e) => e.isIntersecting) && ativar(),
      {
        rootMargin: MARGEM_ATIVACAO,
      },
    );
    observador.observe(el);
    // O catálogo /_design é a vitrine de todos os gráficos (screenshots, e2e): lá todos ativam já.
    if (nucleoPronto || window.location.pathname.startsWith("/_design"))
      ativar();
    else aoCarregarNucleo.add(ativar);
    return () => {
      observador.disconnect();
      aoCarregarNucleo.delete(ativar);
      cancelar?.();
    };
  }, [el, ativo]);
  return ativo;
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
  const elemento = React.useRef<HTMLDivElement | null>(null);
  const instancia = React.useRef<EChartsType | null>(null);
  const reduzir = useReducedMotion() ?? false;
  const [largura, setLargura] = React.useState(0);
  const registrar = useRegistrarExportacao();
  const tema = useTemaAtivo();
  const cores = useCores();
  // O exportador lê o tema no momento do clique, não o da última montagem.
  const coresRef = React.useRef(cores);
  coresRef.current = cores;
  const [pronto, setPronto] = React.useState(false);

  const [alvo, setAlvo] = React.useState<HTMLDivElement | null>(null);
  const ativo = useAtivacaoGrafico(alvo);
  const refElemento = React.useCallback((el: HTMLDivElement | null) => {
    elemento.current = el;
    setAlvo(el);
  }, []);

  // A largura é medida desde a montagem: a altura reservada não salta quando o gráfico chega.
  React.useEffect(() => {
    const el = elemento.current;
    if (!el) return;
    setLargura(el.clientWidth);
    const observador = new ResizeObserver(() => {
      setLargura(el.clientWidth);
      instancia.current?.resize();
    });
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  React.useEffect(() => {
    const el = elemento.current;
    if (!el || !ativo) return;
    let vivo = true;
    let desregistrar: (() => void) | undefined;
    // O ECharts chega num chunk próprio, só quando o gráfico está perto da tela.
    void carregarNucleo().then(({ echarts, garantirTema }) => {
      if (!vivo) return;
      const inst = echarts.init(el, garantirTema(tema), { renderer: "canvas" });
      instancia.current = inst;
      desregistrar = registrar?.(() =>
        inst.getDataURL({
          type: "png",
          pixelRatio: 2,
          backgroundColor: coresRef.current.superficie,
        }),
      );
      setPronto(true);
    });
    return () => {
      vivo = false;
      desregistrar?.();
      instancia.current?.dispose();
      instancia.current = null;
      setPronto(false);
    };
  }, [registrar, ativo, tema]);

  const ctx = React.useMemo<ContextoOpcao>(
    () => ({ largura, compacto: largura > 0 && largura < 480, cores }),
    [largura, cores],
  );
  const alturaPx = typeof altura === "function" ? altura(ctx) : altura;

  React.useEffect(() => {
    const inst = instancia.current;
    if (!pronto || !inst || largura === 0) return;
    const base = opcao(ctx) as Record<string, unknown>;
    inst.setOption(
      {
        animationDuration: 400,
        animationEasing: "cubicOut",
        ...base,
        animation: !reduzir && base.animation !== false,
      },
      { notMerge: true },
    );
    inst.resize();
  }, [opcao, ctx, reduzir, largura, alturaPx, pronto]);

  return (
    <div
      ref={refElemento}
      role="img"
      aria-label={rotulo}
      className={cn("w-full", className)}
      style={{ height: alturaPx }}
    />
  );
}
