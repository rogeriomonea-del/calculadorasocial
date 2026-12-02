"use client";

import * as React from "react";

import type { TabelaDados } from "@/lib/charts/csv";
import { rotuloPercentil, type LinhaComparacao } from "@/lib/charts/dados";
import { CORES, TAMANHO } from "@/lib/charts/theme";
import { cn } from "@/lib/utils";

import { ChartFrame, HACHURA_CSS, type PropsMoldura } from "./chart-frame";
import { useRegistrarExportacao } from "./exportacao";

export interface PercentileCompareProps extends PropsMoldura {
  linhas?: readonly LinhaComparacao[];
}

/** Coluna do valor com largura fixa: todos os trilhos começam e terminam no mesmo x. */
const COLUNAS = "grid-cols-[minmax(0,1fr)_5.5rem]";

function rotuloValor(l: LinhaComparacao): string {
  if (l.percentil === null) return "indisponível";
  if (l.caudaAberta) return `acima de P${Math.round(l.percentil)}`;
  if (l.caudaInferior) return `abaixo de P${Math.round(l.percentil)}`;
  return rotuloPercentil(l.percentil);
}

function agrupar(linhas: readonly LinhaComparacao[]) {
  const grupos: { camada: string; titulo: string; universo: string; linhas: LinhaComparacao[] }[] = [];
  for (const l of linhas) {
    const g = grupos.find((x) => x.camada === l.camada);
    if (g) g.linhas.push(l);
    else grupos.push({ camada: l.camada, titulo: l.titulo, universo: l.universo, linhas: [l] });
  }
  return grupos;
}

/** Desenha a comparação num canvas 2× para exportar PNG (o gráfico na tela é DOM). */
function desenharPng(linhas: readonly LinhaComparacao[], largura: number, fonte: string): string {
  const escala = 2;
  const alturaLinha = 40;
  const grupos = agrupar(linhas);
  const altura = 16 + grupos.length * 24 + linhas.length * alturaLinha + 8;
  const canvas = document.createElement("canvas");
  canvas.width = largura * escala;
  canvas.height = altura * escala;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponível");
  ctx.scale(escala, escala);
  ctx.fillStyle = CORES.superficie;
  ctx.fillRect(0, 0, largura, altura);
  const trilho = largura - 96;
  let y = 16;
  for (const g of grupos) {
    ctx.font = `600 ${TAMANHO.rotulo}px ${fonte}`;
    ctx.fillStyle = CORES.texto;
    ctx.fillText(g.titulo, 0, y + 12);
    y += 24;
    for (const l of g.linhas) {
      ctx.font = `400 ${TAMANHO.rotulo}px ${fonte}`;
      ctx.fillStyle = CORES.textoSuave;
      ctx.fillText(l.recorte, 0, y + 12, trilho);
      ctx.fillStyle = CORES.semDado;
      ctx.fillRect(0, y + 20, trilho, 8);
      if (l.percentil !== null) {
        ctx.fillStyle = CORES.destaque;
        ctx.fillRect(0, y + 20, (trilho * l.percentil) / 100, 8);
      }
      ctx.fillStyle = l.percentil === null ? CORES.textoSecundario : CORES.texto;
      ctx.font = `600 ${TAMANHO.rotulo}px ${fonte}`;
      ctx.fillText(rotuloValor(l), trilho + 10, y + 28);
      y += alturaLinha;
    }
  }
  return canvas.toDataURL("image/png");
}

function Lista({ linhas }: { linhas: readonly LinhaComparacao[] }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const registrar = useRegistrarExportacao();
  React.useEffect(() => {
    if (!registrar) return;
    return registrar(() => {
      const el = ref.current;
      return desenharPng(linhas, Math.max(320, el?.clientWidth ?? 560), el ? getComputedStyle(el).fontFamily : "sans-serif");
    });
  }, [registrar, linhas]);

  return (
    <div ref={ref} className="grid gap-5">
      {agrupar(linhas).map((g) => (
        <section key={g.camada} aria-label={g.titulo}>
          <h4 className="text-sm font-medium text-foreground">{g.titulo}</h4>
          <p className="text-xs text-muted-foreground">{g.universo}</p>
          <ul className="mt-2.5 grid gap-2.5">
            {g.linhas.map((l) => (
              <li key={l.id} className={cn("grid items-end gap-x-3 gap-y-1", COLUNAS)}>
                <span className="min-w-0 text-xs text-foreground-soft">
                  {l.recorte.charAt(0).toUpperCase() + l.recorte.slice(1)}
                  {l.ano ? <span className="text-muted-foreground"> · {l.ano}</span> : null}
                </span>
                <span
                  className={cn(
                    "row-span-2 self-end whitespace-nowrap text-right text-sm font-semibold tabular-nums",
                    l.percentil === null ? "text-xs font-normal text-muted-foreground" : "text-foreground",
                    (l.caudaAberta || l.caudaInferior) && "text-xs",
                  )}
                >
                  {rotuloValor(l)}
                </span>
                <span aria-hidden="true" className="relative h-2 overflow-hidden rounded-full bg-muted">
                  {l.percentil !== null ? (
                    <span
                      className="absolute inset-y-0 left-0 rounded-full bg-chart-1 transition-[width] duration-500 ease-out motion-reduce:transition-none"
                      style={{ width: `${l.percentil}%` }}
                    />
                  ) : null}
                  {l.caudaAberta ? <span className="absolute inset-y-0 right-0 w-[1%]" style={HACHURA_CSS} /> : null}
                  <span className="absolute inset-y-0 left-1/2 w-px bg-surface" />
                </span>
                {l.motivo ? <span className="col-span-2 text-xs text-muted-foreground">{l.motivo}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div aria-hidden="true" className={cn("grid gap-x-3", COLUNAS)}>
        <div className="flex justify-between text-2xs tabular-nums text-muted-foreground">
          <span>P0</span>
          <span>P50</span>
          <span>P100</span>
        </div>
        <span />
      </div>
    </div>
  );
}

function tabelaComparacao(linhas: readonly LinhaComparacao[]): TabelaDados {
  return {
    colunas: [
      { chave: "titulo", rotulo: "Comparação" },
      { chave: "recorte", rotulo: "Recorte" },
      { chave: "ano", rotulo: "Ano", numerica: true, formatar: (v) => (v === null ? "—" : String(v)) },
      { chave: "percentil", rotulo: "Percentil", numerica: true, formatar: (v) => (typeof v === "number" ? rotuloPercentil(v) : "indisponível") },
      { chave: "observacao", rotulo: "Observação" },
    ],
    linhas: linhas.map((l) => ({
      titulo: l.titulo,
      recorte: l.recorte,
      ano: l.ano,
      percentil: l.percentil === null ? null : Math.round(l.percentil * 100) / 100,
      observacao: l.motivo ?? (l.caudaAberta ? "acima do último limiar" : l.caudaInferior ? "abaixo do primeiro limiar" : ""),
    })),
  };
}

/**
 * Seu percentil em todos os universos, lado a lado (para o Resumo): uma barra de 0 a 100 por
 * recorte, agrupada por comparação, com o valor na ponta e o motivo quando não há resultado.
 */
export function PercentileCompare({ linhas, estado, ...moldura }: PercentileCompareProps) {
  const estadoFinal = estado ?? (linhas ? (linhas.length ? "pronto" : "vazio") : "carregando");
  return (
    <ChartFrame
      {...moldura}
      estado={estadoFinal}
      forma="barras-h"
      altura={320}
      dados={linhas ? tabelaComparacao(linhas) : undefined}
    >
      {linhas?.length ? <Lista linhas={linhas} /> : null}
    </ChartFrame>
  );
}
