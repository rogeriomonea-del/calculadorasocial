"use client";

import * as RadioGroup from "@radix-ui/react-radio-group";
import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import * as React from "react";

import { cn } from "@/lib/utils";

import { ANEL_FOCO, type EstadoForcado } from "./estilos";

export interface OpcaoSegmento<V extends string> {
  valor: V;
  rotulo: React.ReactNode;
  desabilitada?: boolean;
  /** Só para /_design. */
  forcar?: EstadoForcado;
}

export interface SegmentedControlProps<V extends string> {
  opcoes: readonly OpcaoSegmento<V>[];
  valor?: V;
  valorPadrao?: V;
  onValorChange?: (valor: V) => void;
  /** Nome acessível do grupo (obrigatório: o controle não tem rótulo visível próprio). */
  rotulo: string;
  desabilitado?: boolean;
  tamanho?: "sm" | "md";
  className?: string;
}

/**
 * Escolha entre 2–4 opções mutuamente exclusivas (linear/log, PPC/câmbio). Semântica de
 * radiogroup: Tab entra no grupo, setas trocam a opção. O realce desliza entre as opções.
 */
export function SegmentedControl<V extends string>({
  opcoes,
  valor,
  valorPadrao,
  onValorChange,
  rotulo,
  desabilitado,
  tamanho = "md",
  className,
}: SegmentedControlProps<V>) {
  const id = React.useId();
  const reduzir = useReducedMotion();
  const [interno, setInterno] = React.useState<V | undefined>(
    valorPadrao ?? opcoes[0]?.valor,
  );
  const atual = valor ?? interno;

  return (
    <LayoutGroup id={id}>
      <RadioGroup.Root
        aria-label={rotulo}
        value={atual}
        disabled={desabilitado}
        orientation="horizontal"
        onValueChange={(v) => {
          setInterno(v as V);
          onValorChange?.(v as V);
        }}
        className={cn(
          "inline-flex items-center gap-0.5 rounded-lg border border-border bg-background p-0.5",
          className,
        )}
      >
        {opcoes.map((opcao) => {
          const marcado = opcao.valor === atual;
          return (
            <RadioGroup.Item
              key={opcao.valor}
              value={opcao.valor}
              disabled={opcao.desabilitada}
              data-forcar={opcao.forcar}
              className={cn(
                "relative inline-flex h-11 min-w-11 items-center justify-center whitespace-nowrap rounded-md px-3 font-medium tabular-nums",
                tamanho === "sm" ? "text-xs sm:h-7" : "text-sm sm:h-8",
                "text-muted-foreground transition-colors estado-hover:text-foreground",
                "data-[state=checked]:text-foreground",
                "disabled:pointer-events-none disabled:opacity-50",
                ANEL_FOCO,
              )}
            >
              {marcado ? (
                <motion.span
                  layoutId="realce"
                  aria-hidden="true"
                  className="absolute inset-0 rounded-md bg-surface-raised shadow-edge"
                  transition={
                    reduzir
                      ? { duration: 0 }
                      : { type: "spring", bounce: 0.15, duration: 0.3 }
                  }
                />
              ) : null}
              <span className="relative">{opcao.rotulo}</span>
            </RadioGroup.Item>
          );
        })}
      </RadioGroup.Root>
    </LayoutGroup>
  );
}
