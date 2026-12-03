"use client";

import * as React from "react";

import type { TabelaDados } from "@/lib/charts/csv";
import { formatarPorcentagem, type PontoLorenz } from "@/lib/charts/dados";
import {
  linhaTooltip,
  TAMANHO,
  tituloTooltip,
  useCores,
} from "@/lib/charts/theme";

import { ChartFrame, type PropsMoldura } from "./chart-frame";
import { EChart, type ContextoOpcao } from "./echart";

export interface ParticipacoesLorenz {
  /** % da renda com o 1% do topo. */
  top1: number;
  top10: number;
  /** % da renda com os 50% de baixo. */
  metadeInferior: number;
}

export interface LorenzCurveProps extends PropsMoldura {
  pontos?: readonly PontoLorenz[];
  participacoes?: ParticipacoesLorenz;
  gini?: number | null;
}

const ALTURA = { normal: 340, compacto: 300 };

interface ApiCustom {
  coord: (ponto: [number, number]) => [number, number];
}

function rendaEm(pontos: readonly PontoLorenz[], pop: number): number {
  const i = pontos.findIndex((p) => p.pop >= pop);
  const b = pontos[i];
  const a = pontos[i - 1];
  if (!b) return 100;
  if (!a || b.pop === a.pop) return b.renda;
  return a.renda + ((b.renda - a.renda) * (pop - a.pop)) / (b.pop - a.pop);
}

function opcaoLorenz(
  pontos: readonly PontoLorenz[],
  part: ParticipacoesLorenz | undefined,
  { compacto, cores }: ContextoOpcao,
) {
  const eixo = () => ({
    type: "value",
    min: 0,
    max: 100,
    interval: 25,
    axisLabel: { formatter: (v: number) => formatarPorcentagem(v, 0) },
  });
  const anotacoes = part
    ? [
        {
          coord: [50, rendaEm(pontos, 50)],
          texto: `50% de baixo: ${formatarPorcentagem(part.metadeInferior)} da renda`,
          posicao: "top",
        },
        {
          coord: [99, rendaEm(pontos, 99)],
          texto: `1% do topo: ${formatarPorcentagem(part.top1)}`,
          posicao: "left",
        },
      ]
    : [];

  return {
    grid: {
      left: 4,
      right: compacto ? 12 : 20,
      top: 16,
      bottom: 4,
      containLabel: true,
    },
    tooltip: {
      trigger: "axis",
      axisPointer: {
        type: "line",
        lineStyle: { color: cores.referencia, width: 1 },
      },
    },
    xAxis: { ...eixo(), splitLine: { show: false } },
    yAxis: eixo(),
    series: [
      {
        type: "custom",
        name: "Concentração",
        silent: true,
        data: [0],
        renderItem: (_p: unknown, api: ApiCustom) => ({
          type: "polygon",
          shape: { points: pontos.map((p) => api.coord([p.pop, p.renda])) },
          style: { fill: cores.populacao, opacity: 0.12 },
        }),
        tooltip: { show: false },
        z: 1,
      },
      {
        type: "line",
        name: "Igualdade",
        data: [
          [0, 0],
          [100, 100],
        ],
        silent: true,
        lineStyle: { color: cores.referencia, width: 1, type: [3, 3] },
        tooltip: { show: false },
        z: 2,
      },
      {
        type: "line",
        name: "Curva de Lorenz",
        data: pontos.map((p) => [p.pop, p.renda]),
        lineStyle: { color: cores.populacao, width: 2 },
        itemStyle: { color: cores.populacao },
        z: 3,
        markPoint: {
          symbol: "circle",
          symbolSize: 8,
          itemStyle: {
            color: cores.texto,
            borderColor: cores.fundo,
            borderWidth: 2,
          },
          silent: true,
          data: anotacoes.map((a) => ({
            coord: a.coord,
            label: {
              show: true,
              position: a.posicao,
              distance: 8,
              color: cores.texto,
              fontSize: TAMANHO.rotulo,
              formatter: a.texto,
              backgroundColor: cores.superficie,
              padding: [2, 4],
              borderRadius: 4,
            },
          })),
        },
      },
    ],
  };
}

function tabelaLorenz(pontos: readonly PontoLorenz[]): TabelaDados {
  const pct = (v: string | number | null) =>
    typeof v === "number" ? formatarPorcentagem(v, 2) : "—";
  return {
    colunas: [
      {
        chave: "pop",
        rotulo: "População acumulada (%)",
        numerica: true,
        formatar: pct,
      },
      {
        chave: "renda",
        rotulo: "Renda acumulada (%)",
        numerica: true,
        formatar: pct,
      },
    ],
    linhas: pontos.map((p) => ({
      pop: Math.round(p.pop * 1000) / 1000,
      renda: Math.round(p.renda * 1000) / 1000,
    })),
  };
}

/**
 * Curva de Lorenz: quanto da renda total (eixo vertical) fica com cada fatia acumulada da
 * população (horizontal). A diagonal é a igualdade; a área entre as duas é a concentração.
 */
export function LorenzCurve({
  pontos,
  participacoes,
  gini,
  estado,
  nota,
  ...moldura
}: LorenzCurveProps) {
  const cores = useCores();
  const estadoFinal =
    estado ??
    (pontos ? (pontos.length > 1 ? "pronto" : "vazio") : "carregando");
  const opcao = React.useCallback(
    (ctx: ContextoOpcao) => {
      const base = opcaoLorenz(pontos ?? [], participacoes, ctx);
      return {
        ...base,
        tooltip: {
          ...base.tooltip,
          formatter: (
            ps: { seriesName: string; value: [number, number] }[],
          ) => {
            const p = ps.find((x) => x.seriesName === "Curva de Lorenz");
            if (!p) return "";
            return (
              tituloTooltip(`${formatarPorcentagem(p.value[0], 0)} de baixo`) +
              linhaTooltip(
                "ficam com",
                `${formatarPorcentagem(p.value[1])} da renda`,
              )
            );
          },
        },
      };
    },
    [pontos, participacoes],
  );
  const descricao = participacoes
    ? `Curva de Lorenz: os 50% de menor renda ficam com ${formatarPorcentagem(participacoes.metadeInferior)} da renda total; o 1% do topo, com ${formatarPorcentagem(participacoes.top1)}; os 10% do topo, com ${formatarPorcentagem(participacoes.top10)}.`
    : "Curva de Lorenz da renda.";
  const notaFinal =
    nota ??
    (participacoes ? (
      <>
        Horizontal: população acumulada, da menor para a maior renda; vertical:
        fatia acumulada da renda. 10% do topo:{" "}
        <span className="tabular-nums text-foreground-soft">
          {formatarPorcentagem(participacoes.top10)}
        </span>{" "}
        da renda
        {gini != null ? (
          <>
            {" "}
            · Gini aproximado{" "}
            <span className="tabular-nums text-foreground-soft">
              {gini.toLocaleString("pt-BR", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
          </>
        ) : null}
      </>
    ) : null);

  return (
    <ChartFrame
      {...moldura}
      estado={estadoFinal}
      forma="curva"
      altura={ALTURA.normal}
      nota={notaFinal}
      dados={pontos ? tabelaLorenz(pontos) : undefined}
      legenda={[
        { rotulo: "Curva de Lorenz", cor: cores.populacao, forma: "linha" },
        {
          rotulo: "Igualdade perfeita",
          cor: cores.referencia,
          forma: "tracejado",
        },
        { rotulo: "Concentração", cor: cores.populacao, forma: "area" },
      ]}
    >
      <EChart
        opcao={opcao}
        altura={(c) => (c.compacto ? ALTURA.compacto : ALTURA.normal)}
        rotulo={descricao}
      />
    </ChartFrame>
  );
}
