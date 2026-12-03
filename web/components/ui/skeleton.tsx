import * as React from "react";

import { cn } from "@/lib/utils";

/** Bloco de carregamento: preenchimento neutro com pulso (o pulso some com movimento reduzido). */
export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-md bg-muted", className)}
      {...props}
    />
  );
}

export type FormaSkeleton =
  | "curva"
  | "barras"
  | "barras-h"
  | "linha"
  | "pictograma"
  | "mapa"
  | "cartao";

const ROTULO: Record<FormaSkeleton, string> = {
  curva: "Carregando a curva de distribuição",
  barras: "Carregando o gráfico de barras",
  "barras-h": "Carregando a comparação",
  linha: "Carregando a série histórica",
  pictograma: "Carregando o pictograma",
  mapa: "Carregando o mapa",
  cartao: "Carregando o resultado",
};

/** Curva acumulada em S (a forma real da DistributionCurve), em coordenadas 0–320 × 0–120. */
const CURVA =
  "M8 116 C 60 114, 96 104, 130 78 C 164 52, 196 22, 250 12 C 268 9, 280 8, 288 8";

/** Série histórica quase plana (percentil muda pouco de um ano para outro), 0–320 × 0–120. */
const LINHA = "M0 64 L 40 62 L 80 65 L 120 63 L 160 61 L 200 62 L 240 60";
const LINHA_PROJECAO = "M240 60 L 280 59 L 320 59";

const BARRAS = [34, 52, 71, 88, 96, 84, 70, 57, 44, 33, 24, 16];

/** Grade de 27 ladrilhos na disposição aproximada das UFs (mapa de ladrilhos). */
const LADRILHOS: [number, number][] = [
  [2, 0],
  [4, 0],
  [1, 1],
  [3, 1],
  [4, 1],
  [5, 1],
  [6, 1],
  [0, 2],
  [1, 2],
  [3, 2],
  [4, 2],
  [5, 2],
  [6, 2],
  [2, 3],
  [3, 3],
  [4, 3],
  [5, 3],
  [6, 3],
  [2, 4],
  [3, 4],
  [4, 4],
  [5, 4],
  [2, 5],
  [3, 5],
  [4, 5],
  [2, 6],
  [2, 7],
];

function Desenho({ forma }: { forma: FormaSkeleton }) {
  switch (forma) {
    case "curva":
      return (
        <svg
          viewBox="0 0 320 120"
          preserveAspectRatio="none"
          className="h-full w-full animate-pulse"
        >
          <path
            d={CURVA}
            fill="none"
            strokeWidth="3"
            vectorEffect="non-scaling-stroke"
            className="stroke-muted"
          />
          {/* Faixa da cauda (10% da largura), como no gráfico pronto. */}
          <rect
            x="288"
            y="0"
            width="32"
            height="120"
            className="fill-muted/50"
          />
          <line
            x1="0"
            y1="119.5"
            x2="320"
            y2="119.5"
            className="stroke-border"
          />
        </svg>
      );
    case "barras":
      return (
        <div className="flex h-full animate-pulse items-end gap-1.5 border-b border-border">
          {BARRAS.map((altura, i) => (
            <div
              key={i}
              className="flex-1 rounded-t-sm bg-muted"
              style={{ height: `${altura}%` }}
            />
          ))}
        </div>
      );
    case "barras-h":
      return (
        <div className="flex h-full animate-pulse flex-col justify-around border-l border-border">
          {BARRAS.slice(2, 8).map((largura, i) => (
            <div
              key={i}
              className="h-3 rounded-r-sm bg-muted"
              style={{ width: `${largura}%` }}
            />
          ))}
        </div>
      );
    case "linha":
      return (
        <svg
          viewBox="0 0 320 120"
          preserveAspectRatio="none"
          className="h-full w-full animate-pulse"
        >
          <path
            d={LINHA}
            fill="none"
            strokeWidth="3"
            vectorEffect="non-scaling-stroke"
            className="stroke-muted"
          />
          <path
            d={LINHA_PROJECAO}
            fill="none"
            strokeWidth="3"
            strokeDasharray="6 6"
            vectorEffect="non-scaling-stroke"
            className="stroke-muted"
          />
          <line
            x1="0"
            y1="119.5"
            x2="320"
            y2="119.5"
            className="stroke-border"
          />
        </svg>
      );
    case "pictograma":
      return (
        // Mesma grade 10 × 10 e mesmo tamanho do pictograma real (até 280 px), pessoas em cinza.
        <svg
          viewBox="0 0 100 100"
          className="mx-auto block aspect-square w-full max-w-[280px] animate-pulse"
        >
          {Array.from({ length: 100 }, (_, i) => (
            <g
              key={i}
              transform={`translate(${(i % 10) * 10} ${Math.floor(i / 10) * 10})`}
              className="fill-muted"
            >
              <circle cx="5" cy="3.3" r="1.7" />
              <path d="M2.4 8.6 C2.4 6.4 3.6 5.5 5 5.5 C6.4 5.5 7.6 6.4 7.6 8.6 Z" />
            </g>
          ))}
        </svg>
      );
    case "mapa":
      return (
        <svg
          viewBox="0 0 70 80"
          className="mx-auto h-full max-w-full animate-pulse"
        >
          {LADRILHOS.map(([x, y]) => (
            <rect
              key={`${x}-${y}`}
              x={x * 10 + 0.5}
              y={y * 10 + 0.5}
              width="9"
              height="9"
              rx="1.5"
              className="fill-muted"
            />
          ))}
        </svg>
      );
    case "cartao":
      return (
        <div className="grid gap-3">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-10 w-36" />
          <Skeleton className="h-4 w-full max-w-72" />
          <Skeleton className="h-4 w-2/3 max-w-52" />
          <div className="mt-2 flex gap-6 border-t border-border pt-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-12" />
          </div>
        </div>
      );
  }
}

/** Esqueleto com o formato do conteúdo que vai chegar; anuncia o carregamento (`role="status"`). */
export function SkeletonGrafico({
  forma,
  rotulo,
  altura = 160,
  className,
}: {
  forma: FormaSkeleton;
  rotulo?: string;
  /** Altura do desenho em px (a do gráfico que vai chegar), para não haver salto de layout. */
  altura?: number;
  className?: string;
}) {
  return (
    <div role="status" className={cn("w-full", className)}>
      <span className="sr-only">{rotulo ?? ROTULO[forma]}</span>
      <div
        aria-hidden="true"
        style={forma === "cartao" ? undefined : { height: altura }}
      >
        <Desenho forma={forma} />
      </div>
    </div>
  );
}
