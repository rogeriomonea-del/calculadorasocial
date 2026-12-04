"use client";

import { cva, type VariantProps } from "class-variance-authority";
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import * as React from "react";
import { Toaster as Sonner, toast } from "sonner";

import { cn } from "@/lib/utils";

import { Button } from "./button";

/** Região de notificações (sonner). Montada uma vez em app/layout.tsx. */
export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      gap={8}
      offset={16}
      mobileOffset={12}
      toastOptions={{ unstyled: true, className: "w-full" }}
      containerAriaLabel="Notificações"
    />
  );
}

const iconeVariants = cva("mt-0.5 size-4 shrink-0", {
  variants: {
    tom: {
      info: "text-primary",
      sucesso: "text-success",
      aviso: "text-warning",
      erro: "text-destructive",
    },
  },
  defaultVariants: { tom: "info" },
});

const ICONES = {
  info: Info,
  sucesso: CircleCheck,
  aviso: TriangleAlert,
  erro: CircleAlert,
} as const;

export interface ToastCardProps extends VariantProps<typeof iconeVariants> {
  titulo: React.ReactNode;
  descricao?: React.ReactNode;
  acao?: { rotulo: string; onClick: () => void };
  onFechar?: () => void;
  className?: string;
}

/** O cartão da notificação. Usado pelo `notificar()` e, estático, na página /_design. */
export function ToastCard({
  tom = "info",
  titulo,
  descricao,
  acao,
  onFechar,
  className,
}: ToastCardProps) {
  const Icone = ICONES[tom ?? "info"];
  return (
    <div
      className={cn(
        "flex w-full items-start gap-3 rounded-xl bg-surface-raised py-3 pl-4 pr-2 text-sm shadow-overlay sm:w-[22rem]",
        className,
      )}
    >
      <Icone aria-hidden="true" className={iconeVariants({ tom })} />
      <div className="min-w-0 flex-1 py-0.5">
        <p className="font-medium text-foreground">{titulo}</p>
        {descricao ? (
          <p className="mt-0.5 text-muted-foreground">{descricao}</p>
        ) : null}
        {acao ? (
          <Button
            variant="outline"
            size="sm"
            className="mt-2.5"
            onClick={acao.onClick}
          >
            {acao.rotulo}
          </Button>
        ) : null}
      </div>
      {onFechar ? (
        <Button
          variant="ghost"
          size="icon"
          className="-my-1 sm:size-8"
          aria-label="Fechar notificação"
          onClick={onFechar}
        >
          <X />
        </Button>
      ) : null}
    </div>
  );
}

export interface NotificarOpcoes extends Omit<
  ToastCardProps,
  "onFechar" | "className"
> {
  duracao?: number;
}

/**
 * Mostra um toast. Some em 5 s, exceto erro ou toast com ação: esses ficam até a pessoa fechar,
 * porque o foco não vai até o toast e ninguém deve perder uma ação por tempo (WCAG 2.2.1).
 */
export function notificar({ duracao, ...props }: NotificarOpcoes) {
  const fica = props.tom === "erro" || props.acao !== undefined;
  const duration = duracao ?? (fica ? Number.POSITIVE_INFINITY : 5000);
  return toast.custom(
    (id) => <ToastCard {...props} onFechar={() => toast.dismiss(id)} />,
    { duration },
  );
}
