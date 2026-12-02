"use client";

import { ArrowUpRight, FileText } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

import { Button } from "./button";
import { ANEL_FOCO, type EstadoForcado } from "./estilos";
import { Popover, PopoverContent, PopoverTrigger } from "./overlays";

export interface Fonte {
  orgao: string;
  documento: string;
  anoRef: number;
  /** Onde no documento: aba, célula, tabela, página. */
  localizacao: string;
  url: string;
  datasetId: string;
}

/** Conteúdo do popover de fonte. Exportado para a página /_design mostrar o estado aberto. */
export function DetalhesFonte({ fonte }: { fonte: Fonte }) {
  const linhas: [string, React.ReactNode][] = [
    ["Órgão", fonte.orgao],
    ["Documento", fonte.documento],
    ["Ano de referência", <span key="ano" className="tabular-nums">{fonte.anoRef}</span>],
    ["Localização", fonte.localizacao],
    ["dataset_id", <code key="id" className="break-all font-sans text-xs tabular-nums text-foreground-soft">{fonte.datasetId}</code>],
  ];
  return (
    <div className="grid gap-3">
      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Fonte do número</p>
      <dl className="grid gap-2">
        {linhas.map(([rotulo, valor]) => (
          <div key={rotulo} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3">
            <dt className="text-xs text-muted-foreground">{rotulo}</dt>
            <dd className="text-xs text-foreground [overflow-wrap:anywhere]">{valor}</dd>
          </div>
        ))}
      </dl>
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
export function SourcePopover({ fonte, forcar, className }: { fonte: Fonte; forcar?: EstadoForcado; className?: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" forcar={forcar} className={cn("text-muted-foreground", className)}>
          <FileText aria-hidden="true" />
          Fonte
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80" aria-label={`Fonte: ${fonte.documento}`}>
        <DetalhesFonte fonte={fonte} />
      </PopoverContent>
    </Popover>
  );
}

