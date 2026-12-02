"use client";

import * as React from "react";

import type { TabelaDados } from "@/lib/charts/csv";
import {
  faixasDensidade,
  formatarPorcentagem,
  formatarValor,
  formatarValorCompacto,
  indiceFaixa,
  escalaRedonda,
  type FaixaDensidade,
  type MoedaApi,
  type PontoCdf,
} from "@/lib/charts/dados";
import { CORES, linhaTooltip, padraoHachura, RAIO_BARRA_VERTICAL, TAMANHO, tituloTooltip } from "@/lib/charts/theme";

import { ChartFrame, type PropsMoldura } from "./chart-frame";
import { limiteEixo, type MarcadorUsuario } from "./distribution-curve";
import { EChart, type ContextoOpcao } from "./echart";

export interface DensityBarsProps extends PropsMoldura {
  /** Limiares da distribuição (os mesmos da curva). */
  pontos?: readonly PontoCdf[];
  moeda?: MoedaApi;
  unidade?: string;
  usuario?: MarcadorUsuario;
}

const ALTURA = { normal: 280, compacto: 240 };
/** Vão de 2 px na cor da superfície entre barras vizinhas. */
const VAO = 2;

interface ApiCustom {
  value: (dim: number) => number;
  coord: (ponto: [number, number]) => [number, number];
}

function opcaoDensidade(
  faixas: readonly FaixaDensidade[],
  pontos: readonly PontoCdf[],
  moeda: MoedaApi,
  usuario: MarcadorUsuario | undefined,
  { compacto }: ContextoOpcao,
) {
  const max = limiteEixo(pontos, usuario);
  const ultimo = pontos[pontos.length - 1];
  const pTopo = ultimo?.percentil ?? 100;
  const iUsuario = usuario ? indiceFaixa(faixas, usuario.valor) : -1;
  const { max: topo, intervalo } = escalaRedonda(Math.max(...faixas.map((f) => f.densidade)) * 1.05);

  return {
    grid: { left: 4, right: compacto ? 12 : 20, top: 16, bottom: 4, containLabel: true },
    tooltip: { trigger: "item" },
    xAxis: {
      type: "value",
      min: 0,
      max,
      splitNumber: compacto ? 3 : 5,
      splitLine: { show: false },
      axisLabel: { formatter: (v: number) => formatarValorCompacto(v, moeda), hideOverlap: true },
    },
    yAxis: {
      type: "value",
      min: 0,
      max: topo,
      interval: intervalo,
      axisLabel: { formatter: (v: number) => formatarPorcentagem(v, 1) },
    },
    series: [
      {
        type: "custom",
        name: "Faixas",
        data: faixas.map((f, i) => [f.de, f.ate, f.densidade, i]),
        encode: { x: [0, 1], y: 2 },
        renderItem: (_p: unknown, api: ApiCustom) => {
          const [x0, y0] = api.coord([api.value(0), api.value(2)]);
          const [x1, yBase] = api.coord([api.value(1), 0]);
          const destaque = api.value(3) === iUsuario;
          return {
            type: "rect",
            shape: { x: x0 + VAO / 2, y: y0, width: Math.max(x1 - x0 - VAO, 1), height: yBase - y0, r: RAIO_BARRA_VERTICAL },
            style: { fill: destaque ? CORES.destaque : CORES.neutro },
          };
        },
        tooltip: {
          formatter: (p: { dataIndex: number }) => {
            const f = faixas[p.dataIndex];
            if (!f) return "";
            return (
              tituloTooltip(`${formatarValor(f.de, moeda)} a ${formatarValor(f.ate, moeda)}`) +
              linhaTooltip("Pessoas na faixa", formatarPorcentagem(f.participacao)) +
              linhaTooltip("Entre", `P${f.pDe} e P${f.pAte}`) +
              (p.dataIndex === iUsuario ? `<div style="margin-top:4px;color:${CORES.texto}">Sua faixa</div>` : "")
            );
          },
        },
        markArea: ultimo
          ? {
              silent: true,
              itemStyle: { color: padraoHachura(), opacity: 0.9 },
              label: {
                show: true,
                position: "inside",
                color: CORES.textoSecundario,
                fontSize: TAMANHO.eixo,
                lineHeight: 14,
                formatter: `${100 - pTopo}% acima de P${pTopo}\nsem dados`,
                backgroundColor: CORES.superficie,
                padding: [2, 4],
              },
              data: [[{ xAxis: ultimo.valor, yAxis: 0 }, { xAxis: max, yAxis: topo }]],
            }
          : undefined,
        markLine: usuario
          ? {
              symbol: "none",
              silent: true,
              lineStyle: { color: CORES.usuario, width: 1, type: "solid" },
              label: { position: "end", color: CORES.texto, fontWeight: 600, fontSize: TAMANHO.rotulo, formatter: "Você" },
              data: [{ xAxis: Math.min(usuario.valor, max) }],
            }
          : undefined,
      },
    ],
  };
}

function tabelaDensidade(faixas: readonly FaixaDensidade[], moeda: MoedaApi, unidade: string, pTopo: number): TabelaDados {
  const fmt = (v: string | number | null) => (typeof v === "number" ? formatarValor(v, moeda) : "sem dados");
  return {
    colunas: [
      { chave: "de", rotulo: `De (${unidade})`, numerica: true, formatar: fmt },
      { chave: "ate", rotulo: `Até (${unidade})`, numerica: true, formatar: fmt },
      { chave: "percentis", rotulo: "Percentis" },
      { chave: "participacao", rotulo: "Pessoas (%)", numerica: true, formatar: (v) => (typeof v === "number" ? formatarPorcentagem(v) : "—") },
    ],
    linhas: [
      ...faixas.map((f) => ({ de: f.de, ate: f.ate, percentis: `P${f.pDe}–P${f.pAte}`, participacao: f.participacao })),
      { de: faixas[faixas.length - 1]?.ate ?? null, ate: null, percentis: `acima de P${pTopo}`, participacao: 100 - pTopo },
    ],
  };
}

/**
 * Histograma por faixas derivado dos limiares: a largura de cada barra é a faixa de renda e a
 * área é a fatia da população (altura = % de pessoas a cada 100 unidades de moeda), para que
 * faixas largas não pareçam mais povoadas do que são. A faixa do usuário fica em destaque.
 */
export function DensityBars({ pontos, moeda = "BRL", unidade = "R$", usuario, estado, ...moldura }: DensityBarsProps) {
  const faixas = React.useMemo(() => (pontos ? faixasDensidade(pontos) : []), [pontos]);
  const estadoFinal = estado ?? (pontos ? (faixas.length ? "pronto" : "vazio") : "carregando");
  const pTopo = pontos?.[pontos.length - 1]?.percentil ?? 99;
  const opcao = React.useCallback(
    (ctx: ContextoOpcao) => opcaoDensidade(faixas, pontos ?? [], moeda, usuario, ctx),
    [faixas, pontos, moeda, usuario],
  );
  const iUsuario = usuario ? indiceFaixa(faixas, usuario.valor) : -1;
  const faixaUsuario = faixas[iUsuario];
  const descricao =
    `Histograma com ${faixas.length} faixas de renda entre limiares publicados` +
    (faixaUsuario ? `; sua faixa, de ${formatarValor(faixaUsuario.de, moeda)} a ${formatarValor(faixaUsuario.ate, moeda)}, reúne ${formatarPorcentagem(faixaUsuario.participacao)} das pessoas.` : ".");

  return (
    <ChartFrame
      {...moldura}
      estado={estadoFinal}
      forma="barras"
      altura={ALTURA.normal}
      dados={faixas.length ? tabelaDensidade(faixas, moeda, unidade, pTopo) : undefined}
      legenda={[
        ...(usuario ? [{ rotulo: "Sua faixa", cor: CORES.destaque }] : []),
        { rotulo: usuario ? "Demais faixas" : "Faixas entre limiares", cor: CORES.neutro },
        { rotulo: `Sem dados acima de P${pTopo}`, forma: "hachura" as const },
      ]}
    >
      <EChart opcao={opcao} altura={(c) => (c.compacto ? ALTURA.compacto : ALTURA.normal)} rotulo={descricao} />
    </ChartFrame>
  );
}
