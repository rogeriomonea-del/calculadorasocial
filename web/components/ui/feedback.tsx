"use client";

/** Estados de feedback: vazio, erro total (API fora) e aviso inline junto de um resultado. */

import { cva, type VariantProps } from "class-variance-authority";
import { ArrowLeftRight, CalendarClock, CircleAlert, CloudOff, Inbox, Info, RefreshCw, TriangleAlert } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

import { Button } from "./button";

function Moldura({
  icone,
  titulo,
  descricao,
  acao,
  tomIcone,
  className,
  ...props
}: {
  icone: React.ReactNode;
  titulo: React.ReactNode;
  descricao?: React.ReactNode;
  acao?: React.ReactNode;
  tomIcone: string;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLDivElement>, "title">) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-10 text-center", className)} {...props}>
      <div aria-hidden="true" className={cn("flex size-10 items-center justify-center rounded-lg border [&_svg]:size-5", tomIcone)}>
        {icone}
      </div>
      <p className="mt-4 text-base font-semibold tracking-tight text-foreground">{titulo}</p>
      {descricao ? <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{descricao}</p> : null}
      {acao ? <div className="mt-5">{acao}</div> : null}
    </div>
  );
}

export interface EmptyStateProps {
  titulo: React.ReactNode;
  descricao?: React.ReactNode;
  acao?: React.ReactNode;
  icone?: React.ReactNode;
  className?: string;
}

/** Nada para mostrar ainda: diz por quê e o que fazer, sem ilustração decorativa. */
export function EmptyState({ titulo, descricao, acao, icone = <Inbox />, className }: EmptyStateProps) {
  return (
    <Moldura
      icone={icone}
      titulo={titulo}
      descricao={descricao}
      acao={acao}
      tomIcone="border-border bg-muted text-muted-foreground"
      className={className}
    />
  );
}

export interface ErrorStateProps {
  titulo?: React.ReactNode;
  descricao?: React.ReactNode;
  onTentarDeNovo?: () => void;
  tentando?: boolean;
  className?: string;
}

/** Erro total (a API não respondeu). Diz o que aconteceu e oferece tentar de novo. */
export function ErrorState({
  titulo = "Não foi possível carregar os dados",
  descricao = "O servidor não respondeu. Verifique a conexão e tente de novo; nada do que você preencheu foi perdido.",
  onTentarDeNovo,
  tentando,
  className,
}: ErrorStateProps) {
  return (
    <Moldura
      icone={<CloudOff />}
      titulo={titulo}
      descricao={descricao}
      tomIcone="border-destructive/30 bg-destructive/10 text-destructive"
      className={className}
      acao={
        onTentarDeNovo ? (
          <Button variant="outline" onClick={onTentarDeNovo} carregando={tentando}>
            {tentando ? null : <RefreshCw aria-hidden="true" />}
            {tentando ? "Tentando…" : "Tentar de novo"}
          </Button>
        ) : null
      }
    />
  );
}

export const inlineNoticeVariants = cva("flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm", {
  variants: {
    tom: {
      info: "border-border bg-muted/60 text-foreground-soft [&_[data-icone]]:text-muted-foreground",
      aviso: "border-warning/30 bg-warning/5 text-foreground-soft [&_[data-icone]]:text-warning",
      erro: "border-destructive/30 bg-destructive/5 text-foreground-soft [&_[data-icone]]:text-destructive",
    },
  },
  defaultVariants: { tom: "info" },
});

/** Motivos de aviso mais comuns junto de um resultado; cada um tem ícone e tom próprios. */
export type MotivoAviso = "dado-antigo" | "cauda" | "conversao" | "parcial" | "geral";

const POR_MOTIVO: Record<MotivoAviso, { icone: React.ElementType; tom: "info" | "aviso" | "erro" }> = {
  "dado-antigo": { icone: CalendarClock, tom: "aviso" },
  cauda: { icone: TriangleAlert, tom: "aviso" },
  conversao: { icone: ArrowLeftRight, tom: "info" },
  parcial: { icone: CircleAlert, tom: "erro" },
  geral: { icone: Info, tom: "info" },
};

export interface InlineNoticeProps extends VariantProps<typeof inlineNoticeVariants> {
  motivo?: MotivoAviso;
  titulo?: React.ReactNode;
  children: React.ReactNode;
  acao?: React.ReactNode;
  className?: string;
}

/** Aviso curto ao lado do resultado: dado de 2021, cauda aberta, conversão PPC/câmbio… */
export function InlineNotice({ motivo = "geral", tom, titulo, children, acao, className }: InlineNoticeProps) {
  const { icone: Icone, tom: tomPadrao } = POR_MOTIVO[motivo];
  return (
    <div className={cn(inlineNoticeVariants({ tom: tom ?? tomPadrao }), className)}>
      <Icone data-icone="" aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1">
        {titulo ? <p className="font-medium text-foreground">{titulo}</p> : null}
        <div className={cn(titulo && "mt-0.5")}>{children}</div>
        {acao ? <div className="mt-2">{acao}</div> : null}
      </div>
    </div>
  );
}
