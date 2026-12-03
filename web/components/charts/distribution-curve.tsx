"use client";

import * as React from "react";

import type { TabelaDados } from "@/lib/charts/csv";
import {
  formatarValor,
  formatarValorCompacto,
  rotuloLimiar,
  rotuloPercentil,
  valorNoPercentil,
  type MoedaApi,
  type PontoCdf,
} from "@/lib/charts/dados";
import {
  type Cores,
  linhaTooltip,
  marcadorUsuario,
  padraoHachura,
  rotuloUsuario,
  TAMANHO,
  tituloTooltip,
  useCores,
} from "@/lib/charts/theme";
import {
  formatarInteiroCompacto,
  formatarPercentil,
  formatarPorcentagem,
} from "@/lib/format";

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

/** Percentil a partir do qual a escala log procura o primeiro limiar positivo (ver `dominioX`). */
export const PERCENTIL_INICIO_LOG = 5;

/**
 * Domínio do eixo de valores. O último limiar publicado (P99) não é arredondado para cima: o
 * eixo termina nele mais uma faixa de largura fixa (10% do plot) para a cauda sem dados. Em
 * log, começa na potência de 10 abaixo do primeiro limiar — ou, com `desdePercentil`, do
 * primeiro limiar positivo a partir desse percentil: zeros não cabem em log, e os valores
 * mínimos da base (P1 = R$ 0, P2 = R$ 3 no IRPF) espremeriam a curva em ⅓ do gráfico. Os
 * limiares abaixo do início saem pela borda esquerda (a tabela "Ver dados" traz todos).
 * `incluir` garante que um valor (o do usuário) caiba no eixo.
 */
export function dominioX(
  pontos: readonly PontoCdf[],
  escala: Escala = "log",
  {
    desdePercentil,
    incluir,
  }: { desdePercentil?: number; incluir?: number } = {},
): { min: number; max: number } {
  const ancora =
    desdePercentil === undefined
      ? pontos[0]
      : (pontos.find((p) => p.percentil >= desdePercentil && p.valor > 0) ??
        pontos.find((p) => p.valor > 0) ??
        pontos[0]);
  const primeiro = Math.min(
    ancora?.valor ?? 1,
    incluir !== undefined && incluir > 0 ? incluir : Infinity,
  );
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

/** Largura (px) que um rótulo de eixo de renda ocupa, com folga: "100 mil", "R$ 10 mi". */
const LARGURA_ROTULO_EIXO = { compacto: 48, normal: 64 };

/**
 * Marcas do eixo log: potências de 10 dentro do domínio, pulando décadas quando a largura não
 * comporta uma por década. O ECharts, sozinho, deixava só "1" no celular (o `hideOverlap`
 * apagava o resto).
 */
export function marcasLog(
  min: number,
  max: number,
  larguraPlot: number,
  compacto: boolean,
): number[] {
  const lMin = Math.ceil(Math.log10(min) - 1e-9);
  const lMax = Math.floor(Math.log10(max) + 1e-9);
  const decadas = Math.log10(max) - Math.log10(min);
  if (lMax < lMin || decadas <= 0) return [];
  const pxPorDecada = larguraPlot / decadas;
  const passo = Math.max(
    1,
    Math.ceil(
      (compacto ? LARGURA_ROTULO_EIXO.compacto : LARGURA_ROTULO_EIXO.normal) /
        pxPorDecada,
    ),
  );
  const marcas: number[] = [];
  for (let l = lMin; l <= lMax; l += passo) marcas.push(10 ** l);
  return marcas;
}

/** Distância mínima (px) entre dois rótulos de referência ("P50", "P99") na mesma linha. */
export const DISTANCIA_MIN_REFERENCIAS = 28;
/** Altura (px) de cada linha extra de rótulos de referência. */
const ALTURA_LINHA_REFERENCIA = 13;

/**
 * Linha (0, 1, …) de cada rótulo de referência no topo do gráfico, na ordem dada (crescente em x):
 * cada um vai para a primeira linha em que não encosta no anterior dela. Em log no celular,
 * P50, P90 e P99 caem a ~20 px uns dos outros e se sobrepunham.
 */
export function linhasReferencias(
  posicoesPx: readonly number[],
  distanciaMin = DISTANCIA_MIN_REFERENCIAS,
): number[] {
  const ultimaPorLinha: number[] = [];
  return posicoesPx.map((x) => {
    let linha = ultimaPorLinha.findIndex((u) => x - u >= distanciaMin);
    if (linha === -1) linha = ultimaPorLinha.length;
    ultimaPorLinha[linha] = x;
    return linha;
  });
}

/** Rótulo de eixo de renda: no celular sem o símbolo da moeda ("5 mil"), que já está no subtítulo. */
export function rotuloEixoValor(
  v: number,
  moeda: MoedaApi,
  compacto: boolean,
): string {
  return compacto
    ? formatarInteiroCompacto(v)
    : formatarValorCompacto(v, moeda);
}

/** Faixa hachurada da cauda: rótulo "> P99" no topo só se couber; senão, só a legenda diz. */
export function areaCauda(
  de: number,
  ate: number,
  topo: number,
  pTopo: number,
  largura: number,
  cores: Cores,
) {
  const cabe =
    (largura - MARGEM_PLOT) * FRACAO_CAUDA >= LARGURA_MIN_ROTULO_CAUDA;
  return {
    silent: true,
    itemStyle: { color: padraoHachura(), opacity: 0.9 },
    label: {
      show: cabe,
      position: "insideTop",
      distance: 6,
      color: cores.textoSecundario,
      fontSize: TAMANHO.eixo,
      formatter: `> ${formatarPercentil(pTopo)}`,
    },
    data: [
      [
        { xAxis: de, yAxis: 0 },
        { xAxis: ate, yAxis: topo },
      ],
    ],
  };
}

/** Série do "você" na cauda aberta: triângulo apontando para a direita, na borda da hachura. */
export function marcadorCauda(
  cores: Cores,
  x: number,
  y: number,
  pTopo: number,
  linhasExtras = 0,
) {
  return {
    type: "scatter",
    name: "Você",
    data: [[x, y]],
    ...marcadorUsuario(cores),
    symbol: "triangle",
    symbolRotate: -90,
    symbolSize: 12,
    z: 5,
    label: {
      show: true,
      ...rotuloUsuario(cores),
      position: "left",
      align: "right",
      distance: 8,
      // Numa linha acima dos rótulos P50/P90/P99 (o grid abre espaço): não cobre a curva nem eles.
      offset: [0, -26 - linhasExtras * ALTURA_LINHA_REFERENCIA],
      formatter: `Você · acima de ${formatarPercentil(pTopo)}`,
    },
  };
}

export function opcaoCurva(
  pontos: readonly PontoCdf[],
  moeda: MoedaApi,
  escala: Escala,
  referencias: readonly number[],
  usuario: MarcadorUsuario | undefined,
  { compacto, largura, cores }: ContextoOpcao,
) {
  const ultimo = pontos[pontos.length - 1];
  const pTopo = ultimo?.percentil ?? 100;
  const { min, max } = dominioX(pontos, escala, {
    desdePercentil: PERCENTIL_INICIO_LOG,
    incluir: usuario?.valor,
  });
  const cauda =
    !!usuario && (usuario.caudaAberta || usuario.percentil === null);
  const larguraPlot = Math.max(largura - MARGEM_PLOT, 1);
  const fracaoX = (v: number) =>
    escala === "log"
      ? (Math.log10(v) - Math.log10(min)) / (Math.log10(max) - Math.log10(min))
      : (v - min) / (max - min);
  const refsBase = referencias
    .map((p) => ({ p, v: valorNoPercentil(pontos, p) }))
    .filter(
      (r): r is { p: number; v: number } => r.v !== undefined && r.v >= min,
    )
    .sort((a, b) => a.v - b.v);
  const linhas = linhasReferencias(
    refsBase.map((r) => fracaoX(r.v) * larguraPlot),
  );
  const refs = refsBase.map((r, i) => ({ ...r, linha: linhas[i] ?? 0 }));
  const linhasExtras = Math.max(0, ...linhas);
  const tooltipUsuario = usuario
    ? {
        formatter: () =>
          tituloTooltip("Você") +
          linhaTooltip("Valor", formatarValor(usuario.valor, moeda)) +
          linhaTooltip(
            "Posição",
            usuario.percentil === null
              ? `acima de ${formatarPercentil(pTopo)}`
              : rotuloPercentil(usuario.percentil),
          ),
      }
    : undefined;

  return {
    grid: {
      left: 4,
      right: compacto ? 12 : 20,
      top: (cauda ? 52 : 28) + linhasExtras * ALTURA_LINHA_REFERENCIA,
      bottom: 4,
      containLabel: true,
    },
    tooltip: { trigger: "item" },
    xAxis: {
      type: escala === "log" ? "log" : "value",
      min,
      max,
      logBase: 10,
      splitNumber: compacto ? 3 : 5,
      splitLine: { show: false },
      ...(escala === "log"
        ? {
            axisTick: {
              customValues: marcasLog(min, max, larguraPlot, compacto),
            },
          }
        : {}),
      axisLabel: {
        formatter: (v: number) => rotuloEixoValor(v, moeda, compacto),
        hideOverlap: true,
        // Em log as marcas são as potências de 10 escolhidas (a última é rótulo legítimo); em
        // linear, o máximo do eixo é o fim da faixa da cauda, sem valor redondo.
        ...(escala === "log"
          ? { customValues: marcasLog(min, max, larguraPlot, compacto) }
          : { showMaxLabel: false }),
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
        type: "line",
        name: "Limiares publicados",
        data: pontos.map((p) => [p.valor, p.percentil]),
        showSymbol: true,
        symbolSize: 6,
        itemStyle: {
          color: cores.populacao,
          borderColor: cores.fundo,
          borderWidth: 1,
        },
        lineStyle: { color: cores.populacao, width: 2 },
        z: 3,
        tooltip: {
          formatter: (p: { value: [number, number] }) =>
            tituloTooltip(rotuloLimiar(p.value[1])) +
            linhaTooltip("Limiar", formatarValor(p.value[0], moeda)) +
            `<div style="margin-top:4px">${formatarPorcentagem(p.value[1], 2)} ganham até isso</div>`,
        },
        markLine: {
          symbol: "none",
          silent: true,
          lineStyle: {
            color: cores.referencia,
            width: 1,
            type: [3, 3],
            opacity: 0.6,
          },
          label: {
            position: "end",
            color: cores.textoSecundario,
            fontSize: TAMANHO.eixo,
            formatter: (p: { data: { p: number; v: number } }) =>
              `P${p.data.p}`,
          },
          // Rótulos próximos sobem uma linha (ver `linhasReferencias`).
          data: refs.map((r) => ({
            xAxis: r.v,
            p: r.p,
            v: r.v,
            label: { distance: 5 + r.linha * ALTURA_LINHA_REFERENCIA },
          })),
        },
        markArea: ultimo
          ? areaCauda(ultimo.valor, max, 100, pTopo, largura, cores)
          : undefined,
      },
      ...(usuario && cauda && ultimo
        ? [
            {
              ...marcadorCauda(cores, ultimo.valor, pTopo, pTopo, linhasExtras),
              tooltip: tooltipUsuario,
            },
          ]
        : usuario
          ? [
              {
                type: "scatter",
                name: "Você",
                data: [[usuario.valor, usuario.percentil ?? pTopo]],
                ...marcadorUsuario(cores),
                z: 5,
                label: {
                  show: true,
                  ...rotuloUsuario(cores),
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

export function tabelaCurva(
  pontos: readonly PontoCdf[],
  moeda: MoedaApi,
  unidade: string,
  usuario?: MarcadorUsuario,
): TabelaDados {
  const fmtValor = (v: string | number | null) =>
    typeof v === "number" ? formatarValor(v, moeda) : "—";
  return {
    colunas: [
      { chave: "linha", rotulo: "Ponto" },
      {
        chave: "percentil",
        rotulo: "Percentil",
        numerica: true,
        formatar: (v) =>
          typeof v === "number" ? rotuloLimiar(v) : String(v ?? "—"),
      },
      {
        chave: "valor",
        rotulo: `Valor (${unidade})`,
        numerica: true,
        formatar: fmtValor,
      },
    ],
    linhas: [
      ...pontos.map((p) => ({
        linha: "limiar publicado",
        percentil: p.percentil,
        valor: p.valor,
      })),
      ...(usuario
        ? [
            {
              linha: "você",
              percentil:
                usuario.percentil ??
                `acima de ${formatarPercentil(pontos[pontos.length - 1]?.percentil ?? 99)}`,
              valor: usuario.valor,
            },
          ]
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
    (ctx: ContextoOpcao) =>
      opcaoCurva(pontos, moeda, escala, referencias, usuario, ctx),
    [pontos, moeda, escala, referencias, usuario],
  );
  return (
    <EChart
      opcao={opcao}
      altura={(c) => (c.compacto ? ALTURA.compacto : ALTURA.normal)}
      rotulo={rotulo}
    />
  );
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
  const cores = useCores();
  const [escalaPropria, setEscalaPropria] =
    React.useState<Escala>(escalaInicial);
  const escala = escalaControlada ?? escalaPropria;
  const setEscala = (e: Escala) => {
    setEscalaPropria(e);
    onEscalaChange?.(e);
  };
  const vazio = !pontos?.length;
  const estadoFinal =
    estado ?? (pontos ? (vazio ? "vazio" : "pronto") : "carregando");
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
        { rotulo: "Limiares publicados", cor: cores.populacao, forma: "linha" },
        { rotulo: "P50, P90, P99", cor: cores.referencia, forma: "tracejado" },
        ...(usuario
          ? [{ rotulo: "Você", cor: cores.usuario, forma: "ponto" as const }]
          : []),
        {
          rotulo: `Sem dados acima de ${formatarPercentil(pTopo)}`,
          forma: "hachura",
        },
      ]}
    >
      {pontos?.length ? (
        <GraficoCurva
          pontos={pontos}
          moeda={moeda}
          escala={escala}
          referencias={referencias}
          usuario={usuario}
          rotulo={descricao}
        />
      ) : null}
    </ChartFrame>
  );
}
