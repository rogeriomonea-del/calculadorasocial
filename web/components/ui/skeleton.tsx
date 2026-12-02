import * as React from "react";

import { cn } from "@/lib/utils";

/** Bloco de carregamento: preenchimento neutro com pulso (o pulso some com movimento reduzido). */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-md bg-muted", className)} {...props} />;
}

export type FormaSkeleton = "curva" | "barras" | "mapa" | "cartao";

const ROTULO: Record<FormaSkeleton, string> = {
  curva: "Carregando a curva de distribuição",
  barras: "Carregando o gráfico de barras",
  mapa: "Carregando o mapa",
  cartao: "Carregando o resultado",
};

/** Contorno de uma distribuição de renda (cauda longa à direita), em coordenadas 0–320 × 0–120. */
const CURVA =
  "M0 118 C 18 116, 30 40, 58 22 C 80 8, 96 30, 120 58 C 150 92, 200 108, 260 114 C 290 116, 310 117, 320 117 L 320 120 L 0 120 Z";

const BARRAS = [34, 52, 71, 88, 96, 84, 70, 57, 44, 33, 24, 16];

/** Grade de 27 ladrilhos na disposição aproximada das UFs (mapa de ladrilhos). */
const LADRILHOS: [number, number][] = [
  [2, 0], [4, 0],
  [1, 1], [3, 1], [4, 1], [5, 1], [6, 1],
  [0, 2], [1, 2], [3, 2], [4, 2], [5, 2], [6, 2],
  [2, 3], [3, 3], [4, 3], [5, 3], [6, 3],
  [2, 4], [3, 4], [4, 4], [5, 4],
  [2, 5], [3, 5], [4, 5],
  [2, 6],
  [2, 7],
];

function Desenho({ forma }: { forma: FormaSkeleton }) {
  switch (forma) {
    case "curva":
      return (
        <svg viewBox="0 0 320 120" preserveAspectRatio="none" className="h-40 w-full animate-pulse">
          <path d={CURVA} className="fill-muted" />
          <line x1="0" y1="119.5" x2="320" y2="119.5" className="stroke-border" />
        </svg>
      );
    case "barras":
      return (
        <div className="flex h-40 animate-pulse items-end gap-1.5 border-b border-border">
          {BARRAS.map((altura, i) => (
            <div key={i} className="flex-1 rounded-t-sm bg-muted" style={{ height: `${altura}%` }} />
          ))}
        </div>
      );
    case "mapa":
      return (
        <svg viewBox="0 0 70 80" className="mx-auto h-40 animate-pulse">
          {LADRILHOS.map(([x, y]) => (
            <rect key={`${x}-${y}`} x={x * 10 + 0.5} y={y * 10 + 0.5} width="9" height="9" rx="1.5" className="fill-muted" />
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
export function SkeletonGrafico({ forma, rotulo, className }: { forma: FormaSkeleton; rotulo?: string; className?: string }) {
  return (
    <div role="status" className={cn("w-full", className)}>
      <span className="sr-only">{rotulo ?? ROTULO[forma]}</span>
      <div aria-hidden="true">
        <Desenho forma={forma} />
      </div>
    </div>
  );
}
