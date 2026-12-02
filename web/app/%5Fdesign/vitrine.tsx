"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

/** Seção da página /_design com âncora (o header fixo tem 56 px; `scroll-mt` compensa). */
export function Secao({
  id,
  numero,
  titulo,
  descricao,
  children,
}: {
  id: string;
  numero: string;
  titulo: string;
  descricao: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-titulo`} className="scroll-mt-20 border-t border-border py-10">
      <header className="mb-8 max-w-2xl">
        <p className="text-xs font-medium tabular-nums text-muted-foreground">{numero}</p>
        <h2 id={`${id}-titulo`} className="mt-1 text-xl font-semibold tracking-tight">
          {titulo}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{descricao}</p>
      </header>
      <div className="min-w-0 space-y-12">{children}</div>
    </section>
  );
}

/** Subseção (h3) com âncora própria. */
export function Bloco({ id, titulo, nota, children }: { id: string; titulo: string; nota?: string; children: React.ReactNode }) {
  return (
    <div id={id} className="scroll-mt-20">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-base font-semibold tracking-tight">{titulo}</h3>
        {nota ? <p className="text-xs text-muted-foreground">{nota}</p> : null}
      </div>
      {children}
    </div>
  );
}

/**
 * Grade única da página: 4 colunas no celular, 8 a partir de sm, 12 a partir de xl, sempre com
 * o mesmo espaçamento. Campos ocupam 4 colunas; sliders, 6 no xl.
 */
export const GRADE = "grid grid-cols-4 gap-x-6 gap-y-8 sm:grid-cols-8 xl:grid-cols-12";
export const SPAN_CAMPO = "col-span-4";
export const SPAN_LARGO = "col-span-4 sm:col-span-8 xl:col-span-6";

/** Uma célula da grade de estados: legenda curta em cima, o componente embaixo. */
export function Estado({ rotulo, children, className }: { rotulo: string; children: React.ReactNode; className?: string }) {
  return (
    <figure className={cn("flex min-w-0 flex-col gap-2", className)}>
      <figcaption className="text-2xs font-medium uppercase tracking-wider text-muted-foreground">{rotulo}</figcaption>
      <div className="flex min-h-11 flex-wrap items-center gap-2">{children}</div>
    </figure>
  );
}

export function GradeEstados({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3 xl:grid-cols-6", className)}>{children}</div>;
}

/**
 * Moldura para mostrar, de forma estática, o estado aberto de um componente que normalmente
 * flutua (popover, diálogo, sheet). O conteúdo fica `inert`: fora da ordem de Tab e da árvore
 * de acessibilidade, para não duplicar controles reais.
 */
export function Aberto({ rotulo = "Aberto (estático)", children, className }: { rotulo?: string; children: React.ReactNode; className?: string }) {
  return (
    <figure className={cn("flex min-w-0 flex-col gap-2", className)}>
      <figcaption className="text-2xs font-medium uppercase tracking-wider text-muted-foreground">{rotulo}</figcaption>
      <div
        ref={(el) => el?.setAttribute("inert", "")}
        // Palco do estado aberto: contorno tracejado, sem fundo nem raio; o painel flutuante dentro
        // é que tem a aparência real.
        className="flex min-h-40 items-end justify-center overflow-hidden border border-dashed border-border p-4 sm:p-6"
      >
        {children}
      </div>
    </figure>
  );
}
