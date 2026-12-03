"use client";

import * as React from "react";

import type { TabelaDados } from "@/lib/charts/csv";
import {
  intervalos,
  rotuloPercentil,
  separarProjecao,
  type DadosSerieTemporal,
} from "@/lib/charts/dados";
import {
  type Cores,
  linhaTooltip,
  padraoHachura,
  TAMANHO,
  tituloTooltip,
  useCores,
} from "@/lib/charts/theme";
import { formatarPercentil } from "@/lib/format";

import { ChartFrame, type ItemLegenda, type PropsMoldura } from "./chart-frame";
import { EChart, type ContextoOpcao } from "./echart";

export interface TimeSeriesProps extends PropsMoldura {
  dados?: DadosSerieTemporal;
}

const ALTURA = { normal: 300, compacto: 260 };

/** "mundo" → "Mundo": rótulos da API começam em minúscula quando são parte de frase. */
function nomeSerie(rotulo: string): string {
  return rotulo.charAt(0).toUpperCase() + rotulo.slice(1);
}

function corSerie(cores: Cores, i: number): string {
  return cores.categorica[i] ?? cores.neutro;
}

/** Ponto vazado (anel da cor da série) nas bordas de uma lacuna: a interrupção fica explícita. */
function pontosComBorda(
  trecho: readonly (number | null)[],
  completos: readonly (number | null)[],
  anos: readonly number[],
  cor: string,
  cores: Cores,
) {
  // A lacuna é ausência de dado na série completa; o corte entre observado e projeção não conta.
  return trecho.map((v, i) => {
    if (v === null) return [anos[i], null];
    const bordaDeLacuna =
      (i > 0 && completos[i - 1] === null) ||
      (i < completos.length - 1 && completos[i + 1] === null);
    return bordaDeLacuna
      ? {
          value: [anos[i], v],
          symbol: "circle",
          symbolSize: 8,
          itemStyle: {
            color: cores.superficie,
            borderColor: cor,
            borderWidth: 2,
          },
        }
      : { value: [anos[i], v], symbol: "none" };
  });
}

function opcaoSerie(
  dados: DadosSerieTemporal,
  { compacto, cores }: ContextoOpcao,
) {
  const { anos, projecao, series } = dados;
  const semNenhum = anos.map((_, i) =>
    series.every((s) => s.valores[i] === null),
  );
  const faixasProjecao = intervalos(anos, projecao);
  const faixasLacuna = intervalos(anos, semNenhum);
  const primeiro = anos[0] ?? 0;
  const ultimo = anos[anos.length - 1] ?? 0;

  const linhas = series.flatMap((s, i) => {
    const cor = corSerie(cores, i);
    const { observado, projetado } = separarProjecao(s.valores, projecao);
    return [
      {
        type: "line",
        name: s.rotulo,
        data: pontosComBorda(observado, s.valores, anos, cor, cores),
        showSymbol: true,
        connectNulls: false,
        lineStyle: { color: cor, width: 2 },
        itemStyle: { color: cor },
        z: 3,
      },
      {
        type: "line",
        name: `${s.rotulo} (projeção)`,
        data: projetado.map((v, j) => [anos[j], v]),
        showSymbol: false,
        connectNulls: false,
        lineStyle: { color: cor, width: 2, type: [4, 4] },
        itemStyle: { color: cor },
        z: 3,
      },
    ];
  });

  return {
    grid: {
      left: 4,
      right: compacto ? 12 : 20,
      top: 24,
      bottom: 4,
      containLabel: true,
    },
    tooltip: {
      trigger: "axis",
      axisPointer: {
        type: "line",
        lineStyle: { color: cores.referencia, width: 1 },
      },
      formatter: (ps: { dataIndex: number }[]) => {
        const i = ps[0]?.dataIndex ?? 0;
        const ano = anos[i];
        const cab = tituloTooltip(`${ano}${projecao[i] ? " · projeção" : ""}`);
        return (
          cab +
          series
            .map((s, k) => {
              const v = s.valores[i];
              const texto =
                v == null
                  ? "sem dado"
                  : s.caudaAberta[i]
                    ? `acima de ${formatarPercentil(v)}`
                    : rotuloPercentil(v);
              return linhaTooltip(
                nomeSerie(s.rotulo),
                texto,
                corSerie(cores, k),
              );
            })
            .join("")
        );
      },
    },
    xAxis: {
      type: "value",
      min: primeiro,
      max: ultimo,
      minInterval: 1,
      splitNumber: compacto ? 3 : 8,
      splitLine: { show: false },
      axisLabel: {
        formatter: (v: number) => (Number.isInteger(v) ? String(v) : ""),
        hideOverlap: true,
      },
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
        // Faixas de fundo: anos projetados (tom de superfície) e anos sem nenhum dado (hachura).
        type: "line",
        name: "fundo",
        data: [],
        silent: true,
        markArea: {
          silent: true,
          data: [
            // Um único rótulo "projeção", na primeira faixa projetada, ancorado à esquerda dela.
            ...faixasProjecao.map(([a, b], k) => [
              {
                xAxis: Math.max(primeiro, a - 0.5),
                itemStyle: { color: cores.semDado, opacity: 0.7 },
                label: {
                  show: k === 0,
                  position: "insideTopLeft",
                  distance: 4,
                  color: cores.textoSecundario,
                  fontSize: TAMANHO.eixo,
                  formatter: "projeção",
                },
              },
              { xAxis: Math.min(ultimo, b + 0.5) },
            ]),
            ...faixasLacuna.map(([a, b]) => [
              {
                xAxis: Math.max(primeiro, a - 0.5),
                itemStyle: { color: padraoHachura() },
                label: {
                  show: true,
                  position: "insideTop",
                  color: cores.textoSecundario,
                  fontSize: TAMANHO.eixo,
                  formatter: "sem dado",
                },
              },
              { xAxis: Math.min(ultimo, b + 0.5) },
            ]),
          ],
        },
      },
      ...linhas,
    ],
  };
}

function tabelaSerie(dados: DadosSerieTemporal): TabelaDados {
  const fmt = (v: string | number | null) =>
    typeof v === "number" ? rotuloPercentil(v) : "sem dado";
  return {
    colunas: [
      {
        chave: "ano",
        rotulo: "Ano",
        numerica: true,
        formatar: (v) => String(v ?? ""),
      },
      { chave: "tipo", rotulo: "Tipo" },
      ...dados.series.map((s, i) => ({
        chave: `s${i}`,
        rotulo: `${nomeSerie(s.rotulo)} (percentil)`,
        numerica: true,
        formatar: fmt,
      })),
    ],
    linhas: dados.anos.map((ano, i) => ({
      ano,
      tipo: dados.projecao[i] ? "projeção" : "observado",
      ...Object.fromEntries(
        dados.series.map((s, k) => [
          `s${k}`,
          s.valores[i] === null || s.valores[i] === undefined
            ? null
            : Math.round((s.valores[i] ?? 0) * 100) / 100,
        ]),
      ),
    })),
  };
}

/**
 * Percentil do usuário ao longo dos anos, uma linha por universo (cores na ordem fixa). Anos sem
 * dado interrompem a linha com pontos vazados nas bordas; anos de projeção ficam tracejados sobre
 * uma faixa de fundo rotulada.
 */
export function TimeSeries({ dados, estado, ...moldura }: TimeSeriesProps) {
  const cores = useCores();
  const temDado = !!dados?.series.some((s) =>
    s.valores.some((v) => v !== null),
  );
  const estadoFinal =
    estado ?? (dados ? (temDado ? "pronto" : "vazio") : "carregando");
  const opcao = React.useCallback(
    (ctx: ContextoOpcao) => (dados ? opcaoSerie(dados, ctx) : {}),
    [dados],
  );
  const legenda: ItemLegenda[] = [
    ...(dados?.series.map((s, i) => ({
      rotulo: nomeSerie(s.rotulo),
      cor: corSerie(cores, i),
      forma: "linha" as const,
    })) ?? []),
    ...(dados?.projecao.some(Boolean)
      ? [
          {
            rotulo: "Projeção",
            cor: cores.textoSecundario,
            forma: "tracejado" as const,
          },
        ]
      : []),
  ];
  const descricao = dados
    ? `Percentil por ano de ${dados.anos[0]} a ${dados.anos[dados.anos.length - 1]} em ${dados.series.length} universos: ` +
      dados.series
        .map((s) => {
          const ult = [...s.valores].reverse().find((v) => v !== null);
          return `${nomeSerie(s.rotulo)} termina em ${ult == null ? "sem dado" : rotuloPercentil(ult)}`;
        })
        .join("; ") +
      "."
    : "";
  return (
    <ChartFrame
      {...moldura}
      estado={estadoFinal}
      forma="linha"
      altura={ALTURA.normal}
      dados={dados ? tabelaSerie(dados) : undefined}
      legenda={legenda}
    >
      <EChart
        opcao={opcao}
        altura={(c) => (c.compacto ? ALTURA.compacto : ALTURA.normal)}
        rotulo={descricao}
      />
    </ChartFrame>
  );
}
