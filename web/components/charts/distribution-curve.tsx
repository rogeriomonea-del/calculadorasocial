"use client";

import * as React from "react";

import type { TabelaDados } from "@/lib/charts/csv";
import {
  formatarValor,
  formatarValorCompacto,
  rotuloPercentil,
  valorNoPercentil,
  type MoedaApi,
  type PontoCdf,
} from "@/lib/charts/dados";
import { CORES, linhaTooltip, MARCADOR_USUARIO, padraoHachura, ROTULO_USUARIO, TAMANHO, tituloTooltip } from "@/lib/charts/theme";
import { formatarInteiroCompacto, formatarPercentil } from "@/lib/format";

import { ChartFrame, type PropsMoldura } from "./chart-frame";
import { EChart, type ContextoOpcao } from "./echart";

export type Escala = "linear" | "log";

export interface MarcadorUsuario {
  valor: number;
  /** null quando o valor está acima do último limiar (cauda aberta). */
  percentil: number | null;
  caudaAberta?: boolean;
}

export interface DistributionCurveProps extends PropsMoldura {
  pontos?: readonly PontoCdf[];
  moeda?: MoedaApi;
  /** Rótulo da coluna de valor na tabela, ex.: "R$/mês por pessoa". */
  unidade?: string;
  usuario?: MarcadorUsuario;
  escalaInicial?: Escala;
  /** Escala controlada por fora (ex.: o filtro "escala" da URL); sem ela, o gráfico guarda a própria. */
  escala?: Escala;
  onEscalaChange?: (escala: Escala) => void;
  /** Percentis com linha de referência (só os que a série publica aparecem). */
  referencias?: readonly number[];
}

const ALTURA = { normal: 320, compacto: 280 };
const REFERENCIAS_PADRAO = [50, 90, 99] as const;

/** Fração da largura do plot reservada à cauda sem dados, acima do último limiar publicado. */
export const FRACAO_CAUDA = 0.1;
/** Abaixo desta largura (px) a faixa "sem dados" não leva rótulo; ele fica só na legenda. */
export const LARGURA_MIN_ROTULO_CAUDA = 72;
/** Margem aproximada (px) que eixos e respiro tiram da largura do gráfico. */
const MARGEM_PLOT = 72;

/**
 * Domínio do eixo de valores. O último limiar publicado (P99) não é arredondado para cima: o
 * eixo termina nele mais uma faixa de largura fixa (10% do plot) para a cauda sem dados. Em
 * log, começa na potência de 10 abaixo do primeiro limiar.
 */
export function dominioX(pontos: readonly PontoCdf[], escala: Escala = "log"): { min: number; max: number } {
  const primeiro = pontos[0]?.valor ?? 1;
  const ultimo = pontos[pontos.length - 1]?.valor ?? 1;
  const fator = FRACAO_CAUDA / (1 - FRACAO_CAUDA);
  if (escala === "log") {
    const min = 10 ** Math.floor(Math.log10(Math.max(primeiro, 1)));
    const lMin = Math.log10(min);
    const lUlt = Math.log10(Math.max(ultimo, min * 10));
    return { min, max: 10 ** (lUlt + (lUlt - lMin) * fator) };
  }
  return { min: 0, max: ultimo * (1 + fator) };
}

/** Rótulo de eixo de renda: no celular sem o símbolo da moeda ("5 mil"), que já está no subtítulo. */
export function rotuloEixoValor(v: number, moeda: MoedaApi, compacto: boolean): string {
  return compacto ? formatarInteiroCompacto(v) : formatarValorCompacto(v, moeda);
}

/** Faixa hachurada da cauda: rótulo "> P99" no topo só se couber; senão, só a legenda diz. */
export function areaCauda(de: number, ate: number, topo: number, pTopo: number, largura: number) {
  const cabe = (largura - MARGEM_PLOT) * FRACAO_CAUDA >= LARGURA_MIN_ROTULO_CAUDA;
  return {
    silent: true,
    itemStyle: { color: padraoHachura(), opacity: 0.9 },
    label: {
      show: cabe,
      position: "insideTop",
      distance: 6,
      color: CORES.textoSecundario,
      fontSize: TAMANHO.eixo,
      formatter: `> ${formatarPercentil(pTopo)}`,
    },
    data: [[{ xAxis: de, yAxis: 0 }, { xAxis: ate, yAxis: topo }]],
  };
}

/** Série do "você" na cauda aberta: triângulo apontando para a direita, na borda da hachura. */
export function marcadorCauda(x: number, y: number, pTopo: number) {
  return {
    type: "scatter",
    name: "Você",
    data: [[x, y]],
    ...MARCADOR_USUARIO,
    symbol: "triangle",
    symbolRotate: -90,
    symbolSize: 12,
    z: 5,
    label: {
      show: true,
      ...ROTULO_USUARIO,
      position: "left",
      align: "right",
      distance: 8,
      // Numa linha acima dos rótulos P50/P90/P99 (o grid abre espaço): não cobre a curva nem eles.
      offset: [0, -26],
      formatter: `Você · acima de ${formatarPercentil(pTopo)}`,
    },
  };
}

function opcaoCurva(
  pontos: readonly PontoCdf[],
  moeda: MoedaApi,
  escala: Escala,
  referencias: readonly number[],
  usuario: MarcadorUsuario | undefined,
  { compacto, largura }: ContextoOpcao,
) {
  const ultimo = pontos[pontos.length - 1];
  const pTopo = ultimo?.percentil ?? 100;
  const { min, max } = dominioX(pontos, escala);
  const cauda = !!usuario && (usuario.caudaAberta || usuario.percentil === null);
  const refs = referencias
    .map((p) => ({ p, v: valorNoPercentil(pontos, p) }))
    .filter((r): r is { p: number; v: number } => r.v !== undefined);
  const tooltipUsuario = usuario
    ? {
        formatter: () =>
          tituloTooltip("Você") +
          linhaTooltip("Valor", formatarValor(usuario.valor, moeda)) +
          linhaTooltip("Posição", usuario.percentil === null ? `acima de ${formatarPercentil(pTopo)}` : rotuloPercentil(usuario.percentil)),
      }
    : undefined;

  return {
    grid: { left: 4, right: compacto ? 12 : 20, top: cauda ? 52 : 28, bottom: 4, containLabel: true },
    tooltip: { trigger: "item" },
    xAxis: {
      type: escala === "log" ? "log" : "value",
      min,
      max,
      logBase: 10,
      splitNumber: compacto ? 3 : 5,
      splitLine: { show: false },
      axisLabel: { formatter: (v: number) => rotuloEixoValor(v, moeda, compacto), hideOverlap: true, showMaxLabel: false },
    },
    yAxis: {
      type: "value",
      min: 0,
      max: 100,
      interval: 25,
      axisLabel: { formatter: (v: number) => `P${v}` },
    },
    series: [
      {
        type: "line",
        name: "Limiares publicados",
        data: pontos.map((p) => [p.valor, p.percentil]),
        showSymbol: true,
        symbolSize: 6,
        itemStyle: { color: CORES.populacao, borderColor: CORES.fundo, borderWidth: 1 },
        lineStyle: { color: CORES.populacao, width: 2 },
        z: 3,
        tooltip: {
          formatter: (p: { value: [number, number] }) =>
            tituloTooltip(rotuloPercentil(p.value[1])) +
            linhaTooltip("Limiar", formatarValor(p.value[0], moeda)) +
            `<div style="margin-top:4px">${Math.round(p.value[1])}% ganham até isso</div>`,
        },
        markLine: {
          symbol: "none",
          silent: true,
          lineStyle: { color: CORES.referencia, width: 1, type: [3, 3], opacity: 0.6 },
          label: {
            position: "end",
            color: CORES.textoSecundario,
            fontSize: TAMANHO.eixo,
            formatter: (p: { data: { p: number; v: number } }) => `P${p.data.p}`,
          },
          data: refs.map((r) => ({ xAxis: r.v, p: r.p, v: r.v })),
        },
        markArea: ultimo ? areaCauda(ultimo.valor, max, 100, pTopo, largura) : undefined,
      },
      ...(usuario && cauda && ultimo
        ? [{ ...marcadorCauda(ultimo.valor, pTopo, pTopo), tooltip: tooltipUsuario }]
        : usuario
          ? [
              {
                type: "scatter",
                name: "Você",
                data: [[usuario.valor, usuario.percentil ?? pTopo]],
                ...MARCADOR_USUARIO,
                z: 5,
                label: {
                  show: true,
                  ...ROTULO_USUARIO,
                  // Acima e à esquerda do ponto: a curva sobe para a direita, o rótulo fica no claro.
                  position: "left",
                  distance: 8,
                  offset: [0, -10],
                  formatter: "Você",
                },
                tooltip: tooltipUsuario,
              },
            ]
          : []),
    ],
  };
}

export function tabelaCurva(pontos: readonly PontoCdf[], moeda: MoedaApi, unidade: string, usuario?: MarcadorUsuario): TabelaDados {
  const fmtValor = (v: string | number | null) => (typeof v === "number" ? formatarValor(v, moeda) : "—");
  return {
    colunas: [
      { chave: "linha", rotulo: "Ponto" },
      { chave: "percentil", rotulo: "Percentil", numerica: true, formatar: (v) => (typeof v === "number" ? rotuloPercentil(v) : String(v ?? "—")) },
      { chave: "valor", rotulo: `Valor (${unidade})`, numerica: true, formatar: fmtValor },
    ],
    linhas: [
      ...pontos.map((p) => ({ linha: "limiar publicado", percentil: p.percentil, valor: p.valor })),
      ...(usuario
        ? [{ linha: "você", percentil: usuario.percentil ?? `acima de ${formatarPercentil(pontos[pontos.length - 1]?.percentil ?? 99)}`, valor: usuario.valor }]
        : []),
    ],
  };
}

/** Gráfico sem moldura (para compor em outras molduras). */
export function GraficoCurva({
  pontos,
  moeda,
  escala,
  referencias = REFERENCIAS_PADRAO,
  usuario,
  rotulo,
}: {
  pontos: readonly PontoCdf[];
  moeda: MoedaApi;
  escala: Escala;
  referencias?: readonly number[];
  usuario?: MarcadorUsuario;
  rotulo: string;
}) {
  const opcao = React.useCallback(
    (ctx: ContextoOpcao) => opcaoCurva(pontos, moeda, escala, referencias, usuario, ctx),
    [pontos, moeda, escala, referencias, usuario],
  );
  return <EChart opcao={opcao} altura={(c) => (c.compacto ? ALTURA.compacto : ALTURA.normal)} rotulo={rotulo} />;
}

/**
 * Curva de distribuição acumulada (CDF): cada limiar publicado é um ponto (percentil × valor),
 * com P50/P90/P99 de referência, o marcador do usuário e a cauda acima do último limiar
 * desenhada como faixa hachurada de largura fixa ("> P99"). Abre em escala log (a renda se
 * concentra no começo do eixo; em linear, ¾ do gráfico ficariam vazios) e alterna para linear.
 */
export function DistributionCurve({
  pontos,
  moeda = "BRL",
  unidade = "R$",
  usuario,
  escalaInicial = "log",
  escala: escalaControlada,
  onEscalaChange,
  referencias,
  estado,
  ...moldura
}: DistributionCurveProps) {
  const [escalaPropria, setEscalaPropria] = React.useState<Escala>(escalaInicial);
  const escala = escalaControlada ?? escalaPropria;
  const setEscala = (e: Escala) => {
    setEscalaPropria(e);
    onEscalaChange?.(e);
  };
  const vazio = !pontos?.length;
  const estadoFinal = estado ?? (pontos ? (vazio ? "vazio" : "pronto") : "carregando");
  const pTopo = pontos?.[pontos.length - 1]?.percentil ?? 99;
  const descricao = pontos?.length
    ? `Curva de distribuição acumulada: ${pontos.length} limiares de ${rotuloPercentil(pontos[0]?.percentil ?? 0)} a ${rotuloPercentil(pTopo)}` +
      (usuario
        ? `; você está em ${usuario.percentil === null ? `acima de ${formatarPercentil(pTopo)}` : rotuloPercentil(usuario.percentil)}, com ${formatarValor(usuario.valor, moeda)}.`
        : ".")
    : "";

  return (
    <ChartFrame
      {...moldura}
      estado={estadoFinal}
      forma="curva"
      altura={ALTURA.normal}
      dados={pontos ? tabelaCurva(pontos, moeda, unidade, usuario) : undefined}
      modo={{
        rotulo: "Escala dos valores",
        opcoes: [
          { valor: "linear", rotulo: "Linear" },
          { valor: "log", rotulo: "Log" },
        ],
        valor: escala,
        onValorChange: setEscala,
      }}
      legenda={[
        { rotulo: "Limiares publicados", cor: CORES.populacao, forma: "linha" },
        { rotulo: "P50, P90, P99", cor: CORES.referencia, forma: "tracejado" },
        ...(usuario ? [{ rotulo: "Você", cor: CORES.usuario, forma: "ponto" as const }] : []),
        { rotulo: `Sem dados acima de ${formatarPercentil(pTopo)}`, forma: "hachura" },
      ]}
    >
      {pontos?.length ? (
        <GraficoCurva pontos={pontos} moeda={moeda} escala={escala} referencias={referencias} usuario={usuario} rotulo={descricao} />
      ) : null}
    </ChartFrame>
  );
}
