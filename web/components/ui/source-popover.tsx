"use client";

import { ArrowUpRight, FileText } from "lucide-react";
import * as React from "react";

import type { components } from "@/lib/api/schema";
import { cn } from "@/lib/utils";

import { Button } from "./button";
import { ANEL_FOCO, type EstadoForcado } from "./estilos";
import { Popover, PopoverContent, PopoverTrigger } from "./overlays";

type Esquemas = components["schemas"];

/**
 * Fonte de um número, como a API a devolve (`Fonte`), mais o documento do catálogo quando se
 * sabe qual é (`Documento`, cujo título pode ser `null`).
 */
export type Fonte = Esquemas["Fonte"] & {
  documento?: Pick<Esquemas["Documento"], "orgao" | "documento">;
  /** O catálogo de fontes não carregou: o popover mostra só a referência do número e diz isso. */
  semCatalogo?: boolean;
};

/** Conteúdo do popover de fonte. Exportado para a página /_design mostrar o estado aberto. */
export function DetalhesFonte({ fonte }: { fonte: Fonte }) {
  const linhas: [string, React.ReactNode][] = [
    ["Órgão", fonte.documento?.orgao ?? fonte.fonte],
    // Título nulo no catálogo: a linha some em vez de mostrar "null" ou um travessão.
    ...(fonte.documento?.documento
      ? ([["Documento", fonte.documento.documento]] as [
          string,
          React.ReactNode,
        ][])
      : []),
    [
      "Ano de referência",
      <span key="ano" className="tabular-nums">
        {fonte.ano_ref}
      </span>,
    ],
  ];
  // Valores técnicos (arquivo, célula, id): monoespaçados, em linha própria e quebrando em
  // qualquer caractere, para não partir no meio de uma palavra comum.
  const tecnicos: [string, string][] = [
    ["Localização", fonte.localizacao],
    ["dataset_id", fonte.dataset_id],
  ];
  return (
    <div className="grid gap-3">
      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
        Fonte do número
      </p>
      <dl className="grid gap-2">
        {linhas.map(([rotulo, valor]) => (
          <div
            key={rotulo}
            className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3"
          >
            <dt className="text-xs text-muted-foreground">{rotulo}</dt>
            <dd className="text-xs text-foreground">{valor}</dd>
          </div>
        ))}
        {tecnicos.map(([rotulo, valor]) => (
          <div key={rotulo} className="grid gap-0.5">
            <dt className="text-xs text-muted-foreground">{rotulo}</dt>
            <dd className="break-all font-mono text-2xs text-foreground-soft">
              {valor}
            </dd>
          </div>
        ))}
      </dl>
      {fonte.semCatalogo ? (
        <p className="text-xs text-muted-foreground">
          O catálogo de fontes não carregou agora: aparece só a referência do
          número, sem o nome do órgão.
        </p>
      ) : null}
      <a
        href={fonte.url}
        target="_blank"
        rel="noreferrer noopener"
        className={cn(
          "inline-flex min-h-11 items-center gap-1 self-start rounded-sm text-sm font-medium text-foreground underline decoration-muted-foreground underline-offset-4 sm:min-h-0",
          "transition-colors estado-hover:decoration-foreground",
          ANEL_FOCO,
        )}
      >
        Abrir documento original
        <ArrowUpRight aria-hidden="true" className="size-4" />
        <span className="sr-only">(abre em nova aba)</span>
      </a>
    </div>
  );
}

/** Botão "Fonte" que abre órgão, documento, ano, localização, link e dataset_id do número. */
export function SourcePopover({
  fonte,
  forcar,
  className,
}: {
  fonte: Fonte;
  forcar?: EstadoForcado;
  className?: string;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          forcar={forcar}
          className={cn("text-muted-foreground", className)}
        >
          <FileText aria-hidden="true" />
          Fonte
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-80"
        aria-label={`Fonte: ${fonte.documento?.documento ?? fonte.fonte}`}
      >
        <DetalhesFonte fonte={fonte} />
      </PopoverContent>
    </Popover>
  );
}
