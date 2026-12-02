"use client";

import * as React from "react";

import type { TabelaDados } from "@/lib/charts/csv";
import {
  formatarValor,
  formatarValorCompacto,
  rotuloPercentil,
  tetoRedondo,
  valorNoPercentil,
  type MoedaApi,
  type PontoCdf,
} from "@/lib/charts/dados";
import { CORES, linhaTooltip, MARCADOR_USUARIO, padraoHachura, TAMANHO, tituloTooltip } from "@/lib/charts/theme";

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
  /** Percentis com linha de referência (só os que a série publica aparecem). */
  referencias?: readonly number[];
}

const ALTURA = { normal: 320, compacto: 280 };
const REFERENCIAS_PADRAO = [50, 90, 99] as const;

/** Limite direito do eixo: deixa espaço para a cauda aberta e para o marcador do usuário. */
export function limiteEixo(pontos: readonly PontoCdf[], usuario?: MarcadorUsuario, escala: Escala = "linear"): number {
  const ultimo = pontos[pontos.length - 1]?.valor ?? 1;
  const bruto = Math.max(ultimo * 1.25, (usuario?.valor ?? 0) * 1.1);
  if (escala === "log") return 10 ** Math.ceil(Math.log10(bruto));
  // Teto redondo: a última marca do eixo cai num número legível.
  return tetoRedondo(bruto);
}

function opcaoCurva(
  pontos: readonly PontoCdf[],
  moeda: MoedaApi,
  escala: Escala,
  referencias: readonly number[],
  usuario: MarcadorUsuario | undefined,
  { compacto }: ContextoOpcao,
) {
  const ultimo = pontos[pontos.length - 1];
  const pTopo = ultimo?.percentil ?? 100;
  const max = limiteEixo(pontos, usuario, escala);
  const min = escala === "log" ? 10 ** Math.floor(Math.log10(pontos[0]?.valor ?? 1)) : 0;
  const yUsuario = usuario ? (usuario.percentil ?? pTopo) : 0;
  const refs = referencias
    .map((p) => ({ p, v: valorNoPercentil(pontos, p) }))
    .filter((r): r is { p: number; v: number } => r.v !== undefined);

  return {
    grid: { left: 4, right: compacto ? 12 : 20, top: 28, bottom: 4, containLabel: true },
    tooltip: { trigger: "item" },
    xAxis: {
      type: escala === "log" ? "log" : "value",
      min,
      max,
      logBase: 10,
      splitNumber: compacto ? 3 : 5,
      splitLine: { show: false },
      axisLabel: { formatter: (v: number) => formatarValorCompacto(v, moeda), hideOverlap: true },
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
        symbolSize: 8,
        itemStyle: { color: CORES.destaque, borderColor: CORES.superficie, borderWidth: 2 },
        lineStyle: { color: CORES.destaque, width: 2 },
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
          lineStyle: { color: CORES.referencia, width: 1, type: [3, 3] },
          label: {
            position: "end",
            color: CORES.textoSecundario,
            fontSize: TAMANHO.eixo,
            formatter: (p: { data: { p: number; v: number } }) =>
              compacto ? `P${p.data.p}` : `P${p.data.p} ${formatarValorCompacto(p.data.v, moeda)}`,
          },
          data: refs.map((r) => ({ xAxis: r.v, p: r.p, v: r.v })),
        },
        markArea: ultimo
          ? {
              silent: true,
              itemStyle: { color: padraoHachura(), opacity: 0.9 },
              label: {
                show: true,
                position: "insideBottom",
                distance: 10,
                color: CORES.textoSecundario,
                fontSize: TAMANHO.eixo,
                formatter: compacto ? `sem dados\nacima de P${pTopo}` : `sem dados acima de P${pTopo}`,
                backgroundColor: CORES.superficie,
                padding: [2, 4],
                lineHeight: 14,
              },
              data: [[{ xAxis: ultimo.valor, yAxis: 0 }, { xAxis: max, yAxis: 100 }]],
            }
          : undefined,
      },
      ...(usuario
        ? [
            {
              type: "scatter",
              name: "Você",
              data: [[usuario.valor, yUsuario]],
              ...MARCADOR_USUARIO,
              z: 5,
              label: {
                show: true,
                // Na cauda aberta o ponto fica no topo, junto do fim da curva: o rótulo vai para baixo.
                position: usuario.percentil === null ? "bottom" : usuario.valor > max * 0.6 ? "left" : "right",
                align: usuario.percentil === null ? "right" : undefined,
                distance: 10,
                backgroundColor: CORES.superficie,
                padding: [2, 4],
                borderRadius: 4,
                color: CORES.texto,
                fontWeight: 600,
                fontSize: TAMANHO.rotulo,
                formatter: usuario.caudaAberta || usuario.percentil === null ? `Você · acima de P${pTopo}` : `Você · ${rotuloPercentil(usuario.percentil)}`,
              },
              tooltip: {
                formatter: () =>
                  tituloTooltip("Você") +
                  linhaTooltip("Valor", formatarValor(usuario.valor, moeda)) +
                  linhaTooltip("Posição", usuario.percentil === null ? `acima de P${pTopo}` : rotuloPercentil(usuario.percentil)),
              },
              markLine: {
                symbol: "none",
                silent: true,
                lineStyle: { color: CORES.textoSuave, width: 1, type: "solid", opacity: 0.6 },
                label: { show: false },
                data: [[{ coord: [usuario.valor, 0] }, { coord: [usuario.valor, yUsuario] }]],
              },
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
        ? [{ linha: "você", percentil: usuario.percentil ?? `acima de P${pontos[pontos.length - 1]?.percentil ?? 99}`, valor: usuario.valor }]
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
 * desenhada como região hachurada "sem dados". Alterna escala linear e logarítmica.
 */
export function DistributionCurve({
  pontos,
  moeda = "BRL",
  unidade = "R$",
  usuario,
  escalaInicial = "linear",
  referencias,
  estado,
  ...moldura
}: DistributionCurveProps) {
  const [escala, setEscala] = React.useState<Escala>(escalaInicial);
  const vazio = !pontos?.length;
  const estadoFinal = estado ?? (pontos ? (vazio ? "vazio" : "pronto") : "carregando");
  const pTopo = pontos?.[pontos.length - 1]?.percentil ?? 99;
  const descricao = pontos?.length
    ? `Curva de distribuição acumulada: ${pontos.length} limiares de ${rotuloPercentil(pontos[0]?.percentil ?? 0)} a ${rotuloPercentil(pTopo)}` +
      (usuario
        ? `; você está em ${usuario.percentil === null ? `acima de P${pTopo}` : rotuloPercentil(usuario.percentil)}, com ${formatarValor(usuario.valor, moeda)}.`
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
        { rotulo: "Limiares publicados", cor: CORES.destaque, forma: "linha" },
        { rotulo: "P50, P90, P99", cor: CORES.referencia, forma: "tracejado" },
        ...(usuario ? [{ rotulo: "Você", cor: CORES.usuario, forma: "ponto" as const }] : []),
        { rotulo: `Sem dados acima de P${pTopo}`, forma: "hachura" },
      ]}
    >
      {pontos?.length ? (
        <GraficoCurva pontos={pontos} moeda={moeda} escala={escala} referencias={referencias} usuario={usuario} rotulo={descricao} />
      ) : null}
    </ChartFrame>
  );
}
