"use client";

import * as React from "react";

import type { TabelaDados } from "@/lib/charts/csv";
import {
  formatarValor,
  formatarValorCompacto,
  type ItemRanking,
  type MoedaApi,
} from "@/lib/charts/dados";
import {
  linhaTooltip,
  RAIO_BARRA_HORIZONTAL,
  TAMANHO,
  tituloTooltip,
  useCores,
} from "@/lib/charts/theme";

import { ChartFrame, type PropsMoldura } from "./chart-frame";
import { EChart, type ContextoOpcao } from "./echart";

export interface RankingBarsProps extends PropsMoldura {
  itens?: readonly ItemRanking[];
  moeda?: MoedaApi;
  /** Rótulo da coluna de valor na tabela, ex.: "P50 (R$/mês)". */
  rotuloValor?: string;
  /** Formata o valor (padrão: moeda compacta). */
  formatar?: (valor: number) => string;
  /** Texto da legenda para o item em destaque, ex.: "Sua UF". */
  rotuloDestaque?: string;
  /** "log": eixo logarítmico (cada passo é 10×), para valores que vão de milhares a centenas de bilhões. */
  escala?: "linear" | "log";
}

/** Altura de cada linha: barra de 12 px e respiro. */
const LINHA = 22;

export function alturaRanking(n: number): number {
  return n * LINHA + 24;
}

export function GraficoRanking({
  itens,
  formatar,
  rotulo,
  escala = "linear",
}: {
  itens: readonly ItemRanking[];
  formatar: (valor: number) => string;
  rotulo: string;
  escala?: "linear" | "log";
}) {
  const opcao = React.useCallback(
    ({ compacto, cores }: ContextoOpcao) => {
      const max = Math.max(...itens.map((i) => i.valor ?? 0));
      const positivos = itens.flatMap((i) => (i.valor !== null && i.valor > 0 ? [i.valor] : []));
      // no eixo log a barra parte de um mínimo: uma década abaixo do menor valor, para o menor aparecer
      const minLog = 10 ** (Math.floor(Math.log10(Math.min(...positivos))) - 1);
      return {
        grid: {
          left: 4,
          right: compacto ? 56 : 72,
          top: 4,
          bottom: 4,
          containLabel: true,
        },
        tooltip: { trigger: "item" },
        xAxis:
          escala === "log" && positivos.length
            ? { type: "log", logBase: 10, show: false, min: minLog, max: max * 1.02 }
            : { type: "value", show: false, max: max * 1.02 },
        yAxis: {
          type: "category",
          inverse: true,
          data: itens.map((i) => i.rotulo),
          axisLine: { show: false },
          axisLabel: {
            fontSize: TAMANHO.eixo,
            color: cores.textoSecundario,
            // Rótulo do destaque em tinta forte; texto nunca na cor da série.
            formatter: (valor: string, i: number) =>
              itens[i]?.destaque ? `{d|${valor}}` : valor,
            rich: {
              d: {
                color: cores.texto,
                fontWeight: 600,
                fontSize: TAMANHO.eixo,
              },
            },
          },
        },
        series: [
          {
            type: "bar",
            barWidth: 12,
            data: itens.map((i) => ({
              value: i.valor ?? 0,
              itemStyle: {
                color: i.destaque ? cores.usuario : cores.neutro,
                borderRadius: RAIO_BARRA_HORIZONTAL,
              },
              label: {
                show: true,
                position: "right",
                distance: 6,
                fontSize: TAMANHO.eixo,
                color: i.destaque ? cores.texto : cores.textoSecundario,
                fontWeight: i.destaque ? 600 : 400,
                formatter: () =>
                  i.valor === null ? "sem dado" : formatar(i.valor),
              },
            })),
            tooltip: {
              formatter: (p: { dataIndex: number }) => {
                const i = itens[p.dataIndex];
                if (!i) return "";
                return (
                  tituloTooltip(i.nome) +
                  linhaTooltip(
                    `${p.dataIndex + 1}º`,
                    i.valor === null ? "sem dado" : formatar(i.valor),
                  )
                );
              },
            },
          },
        ],
      };
    },
    [itens, formatar, escala],
  );
  return (
    <EChart
      opcao={opcao}
      altura={alturaRanking(itens.length)}
      rotulo={rotulo}
    />
  );
}

export function tabelaRanking(
  itens: readonly ItemRanking[],
  rotuloValor: string,
  formatar: (v: number) => string,
): TabelaDados {
  return {
    colunas: [
      { chave: "posicao", rotulo: "Posição", numerica: true },
      { chave: "nome", rotulo: "Nome" },
      {
        chave: "valor",
        rotulo: rotuloValor,
        numerica: true,
        formatar: (v) => (typeof v === "number" ? formatar(v) : "sem dado"),
      },
    ],
    linhas: itens.map((i, n) => ({
      posicao: n + 1,
      nome: i.destaque ? `${i.nome} (destaque)` : i.nome,
      valor: i.valor,
    })),
  };
}

/**
 * Barras horizontais ordenadas (UFs, países, camadas). Uma só série: todas as barras em cinza e
 * o item do usuário em destaque; o valor vai na ponta de cada barra.
 */
export function RankingBars({
  itens,
  moeda = "BRL",
  rotuloValor = "Valor",
  formatar,
  rotuloDestaque = "Destaque",
  escala,
  estado,
  ...moldura
}: RankingBarsProps) {
  const cores = useCores();
  const fmt = React.useCallback(
    (v: number) => (formatar ? formatar(v) : formatarValorCompacto(v, moeda)),
    [formatar, moeda],
  );
  const estadoFinal =
    estado ?? (itens ? (itens.length ? "pronto" : "vazio") : "carregando");
  const destaque = itens?.find((i) => i.destaque);
  const descricao = itens?.length
    ? `Ranking de ${itens.length} itens, do maior para o menor valor: primeiro ${itens[0]?.nome} (${itens[0]?.valor != null ? formatarValor(itens[0].valor, moeda) : "sem dado"})` +
      (destaque
        ? `; ${destaque.nome} em ${itens.indexOf(destaque) + 1}º.`
        : ".")
    : "";
  return (
    <ChartFrame
      {...moldura}
      estado={estadoFinal}
      forma="barras-h"
      altura={alturaRanking(Math.min(itens?.length ?? 10, 10))}
      dados={itens ? tabelaRanking(itens, rotuloValor, fmt) : undefined}
      legenda={
        destaque
          ? [
              { rotulo: rotuloDestaque, cor: cores.usuario },
              { rotulo: "Demais", cor: cores.neutro },
            ]
          : undefined
      }
    >
      {itens?.length ? (
        <GraficoRanking
          itens={itens}
          formatar={fmt}
          rotulo={descricao}
          escala={escala}
        />
      ) : null}
    </ChartFrame>
  );
}
