"use client";

import * as React from "react";

import { ChartFrame } from "@/components/charts/chart-frame";
import type { TabelaDados } from "@/lib/charts/csv";
import {
  decadasDaEscala,
  descricaoDaRegua,
  distribuirRotulos,
  posicaoLog,
  RESPIRO,
  valorDoMarco,
  valorExato,
  type MarcoDaRegua,
} from "@/lib/liquidez/regua";

const ALTURA_FILEIRA = 34;
const LARGURA_CARACTERE = 6.8;
const FOLGA_LATERAL = 6;

function tabelaDaRegua(marcos: readonly MarcoDaRegua[]): TabelaDados {
  return {
    colunas: [
      { chave: "marco", rotulo: "Marco" },
      { chave: "valor", rotulo: "Valor (R$)", numerica: true, formatar: (v) => (typeof v === "number" ? valorExato(v) : "—") },
    ],
    linhas: marcos.map((m) => ({ marco: m.nome, valor: m.valor })),
  };
}

/** A régua em SVG: eixo logarítmico, uma haste por marco e rótulos em fileiras, sem sobreposição. */
function Eixo({ marcos, largura }: { marcos: readonly MarcoDaRegua[]; largura: number }) {
  const larguras = marcos.map((m) => Math.max(m.rotulo.length, valorDoMarco(m.valor).length) * LARGURA_CARACTERE + 4);
  // à direita da régua fica o espaço do maior rótulo: o último marco tem onde escrever
  const util = Math.max(40, largura - 2 * FOLGA_LATERAL - Math.max(...larguras) - RESPIRO);
  const itens = marcos.map((m, i) => ({ codigo: m.codigo, x: FOLGA_LATERAL + posicaoLog(m.valor) * util, largura: larguras[i]! }));
  const postos = distribuirRotulos(itens);
  const fileiras = Math.max(1, ...postos.map((p) => p.nivel + 1));
  const eixoY = fileiras * ALTURA_FILEIRA + 10;
  const altura = eixoY + 30;
  const decadas = decadasDaEscala();
  // com pouco espaço entre as décadas, só uma em cada duas ganha rótulo (as marcas ficam todas)
  const passo = util / (decadas.length - 1) < 64 ? 2 : 1;
  return (
    <svg width={largura} height={altura} viewBox={`0 0 ${largura} ${altura}`} role="img" aria-label={descricaoDaRegua(marcos)} className="block max-w-full overflow-visible">
      <line x1={FOLGA_LATERAL} x2={FOLGA_LATERAL + util} y1={eixoY} y2={eixoY} className="stroke-foreground-soft" strokeWidth={1.5} />
      {decadas.map((d, i) => {
        const x = FOLGA_LATERAL + posicaoLog(d) * util;
        return (
          <g key={d}>
            <line x1={x} x2={x} y1={eixoY} y2={eixoY + 5} className="stroke-foreground-soft" strokeWidth={1} />
            {i % passo === 0 ? (
              <text x={i === 0 ? 0 : x} y={eixoY + 20} textAnchor={i === 0 ? "start" : "middle"} className="fill-muted-foreground text-[11px]">
                {valorDoMarco(d)}
              </text>
            ) : null}
          </g>
        );
      })}
      {marcos.map((m) => {
        const p = postos.find((x) => x.codigo === m.codigo)!;
        const voce = m.tipo === "voce";
        const topo = eixoY - (p.nivel + 1) * ALTURA_FILEIRA;
        return (
          <g key={m.codigo}>
            <line x1={p.x} x2={p.x} y1={eixoY} y2={topo + 2} className={voce ? "stroke-primary" : "stroke-muted-foreground"} strokeWidth={voce ? 2 : 1} />
            <circle cx={p.x} cy={eixoY} r={voce ? 6 : 4} className={voce ? "fill-primary stroke-background" : "fill-muted-foreground stroke-background"} strokeWidth={2} />
            <text x={p.esquerda} y={topo + 12} textAnchor="start" className={`fill-foreground text-[12px] ${voce ? "font-bold" : "font-semibold"}`}>
              {m.rotulo}
            </text>
            <text x={p.esquerda} y={topo + 27} textAnchor="start" className="fill-foreground-soft text-[12px]">
              {valorDoMarco(m.valor)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function ReguaLiquidez({ marcos, subtitulo, nota, titulo }: { marcos: readonly MarcoDaRegua[]; titulo: string; subtitulo?: string; nota?: React.ReactNode }) {
  const [largura, setLargura] = React.useState(0);
  const caixa = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => setLargura(Math.floor(el.getBoundingClientRect().width));
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <ChartFrame
      titulo={titulo}
      subtitulo={subtitulo}
      forma="barras-h"
      altura={180}
      dados={tabelaDaRegua(marcos)}
      arquivo="regua-de-investimentos"
      nota={nota}
      legenda={[
        { rotulo: "Marco de referência", cor: "rgb(var(--muted-foreground))", forma: "ponto" },
        ...(marcos.some((m) => m.tipo === "voce") ? [{ rotulo: "Você", cor: "rgb(var(--primary))", forma: "ponto" as const }] : []),
      ]}
      className="max-w-4xl"
    >
      <div ref={caixa} className="min-h-[160px] w-full">
        {largura > 0 ? <Eixo marcos={marcos} largura={largura} /> : null}
      </div>
    </ChartFrame>
  );
}
