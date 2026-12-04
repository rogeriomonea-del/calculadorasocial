"use client";

import { Check, X } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

import { ANEL_FOCO, type EstadoForcado } from "./estilos";

const BASE = [
  "inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded-full border text-sm font-medium transition-colors sm:h-8",
  "disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-3.5 [&_svg]:shrink-0",
].join(" ");

const DESMARCADO =
  "border-border bg-transparent text-foreground-soft estado-hover:border-input estado-hover:bg-muted estado-hover:text-foreground";
// Marcado não usa a cor da marca: contorno claro e ✓ bastam, e a marca fica para o "Você".
const MARCADO =
  "border-foreground bg-transparent text-foreground estado-hover:bg-muted";

export interface FilterChipProps extends Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  "onChange"
> {
  selecionado?: boolean;
  onSelecionadoChange?: (selecionado: boolean) => void;
  forcar?: EstadoForcado;
}

/** Filtro liga/desliga (`aria-pressed`). Marcado ganha o ✓ e o contorno claro. */
export const FilterChip = React.forwardRef<HTMLButtonElement, FilterChipProps>(
  (
    {
      selecionado = false,
      onSelecionadoChange,
      forcar,
      className,
      children,
      onClick,
      ...props
    },
    ref,
  ) => (
    <button
      ref={ref}
      type="button"
      aria-pressed={selecionado}
      data-forcar={forcar}
      onClick={(e) => {
        onClick?.(e);
        onSelecionadoChange?.(!selecionado);
      }}
      className={cn(
        BASE,
        ANEL_FOCO,
        selecionado ? MARCADO : DESMARCADO,
        selecionado ? "pl-2.5 pr-3.5" : "px-3.5",
        className,
      )}
      {...props}
    >
      {selecionado ? <Check aria-hidden="true" /> : null}
      {children}
    </button>
  ),
);
FilterChip.displayName = "FilterChip";

export interface RemovableChipProps {
  children: React.ReactNode;
  /** Texto do botão de remover para leitor de tela, ex.: "Remover filtro Sudeste". */
  rotuloRemover: string;
  onRemover: () => void;
  disabled?: boolean;
  forcar?: EstadoForcado;
  className?: string;
}

/**
 * Depois de remover um chip, o foco vai para o "remover" vizinho (o seguinte, ou o anterior se
 * era o último) ou, sem vizinhos, para o grupo; nunca para o body.
 */
function focarVizinho(botao: HTMLButtonElement) {
  const grupo =
    botao.closest<HTMLElement>("[data-grupo-chips]") ??
    botao.parentElement?.parentElement ??
    null;
  if (!grupo) return;
  const todos = [
    ...grupo.querySelectorAll<HTMLButtonElement>(
      "button[data-remover-chip]:not(:disabled)",
    ),
  ];
  const i = todos.indexOf(botao);
  const vizinho = todos[i + 1] ?? todos[i - 1];
  window.setTimeout(() => {
    if (vizinho?.isConnected) return vizinho.focus();
    if (!grupo.hasAttribute("tabindex")) grupo.tabIndex = -1;
    grupo.focus();
  }, 0);
}

/** Filtro aplicado, com botão próprio de remover (alvo de 44 px no celular). */
export function RemovableChip({
  children,
  rotuloRemover,
  onRemover,
  disabled,
  forcar,
  className,
}: RemovableChipProps) {
  return (
    <span
      className={cn(
        "inline-flex h-11 items-center gap-0.5 whitespace-nowrap rounded-full border border-border bg-muted pl-3.5 text-sm font-medium text-foreground-soft sm:h-8",
        disabled && "opacity-50",
        className,
      )}
    >
      {children}
      <button
        type="button"
        aria-label={rotuloRemover}
        data-remover-chip=""
        onClick={(e) => {
          focarVizinho(e.currentTarget);
          onRemover();
        }}
        disabled={disabled}
        data-forcar={forcar}
        className={cn(
          // No desktop o × é menor que o chip: o anel por dentro não encosta na borda dele.
          "inline-flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors sm:mr-1 sm:size-6",
          "estado-hover:bg-surface estado-hover:text-foreground disabled:pointer-events-none",
          ANEL_FOCO,
          // Anel por dentro: com recuo ele cobriria o fim do rótulo do chip.
          "estado-foco:ring-inset estado-foco:ring-offset-0",
        )}
      >
        <X aria-hidden="true" className="size-3.5" />
      </button>
    </span>
  );
}
