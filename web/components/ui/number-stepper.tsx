"use client";

import { Minus, Plus } from "lucide-react";
import * as React from "react";

import { formatarInteiro } from "@/lib/format";
import { cn } from "@/lib/utils";

import { Button } from "./button";
import { CAMPO, type EstadoForcado } from "./estilos";
import { Field } from "./field";

export interface NumberStepperProps {
  rotulo: React.ReactNode;
  descricao?: React.ReactNode;
  valor?: number;
  valorPadrao?: number;
  onValorChange?: (valor: number) => void;
  min?: number;
  max?: number;
  /** Texto anunciado junto do número, ex.: (n) => `${n} pessoas`. */
  textoValor?: (valor: number) => string;
  disabled?: boolean;
  erro?: string;
  id?: string;
  className?: string;
  forcar?: EstadoForcado;
}

function limitar(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

/**
 * Contador inteiro com − e +. O número é um `spinbutton`: setas ↑/↓, Home/End e digitação
 * direta (valida ao sair do campo). Os botões param nos limites.
 */
export function NumberStepper({
  rotulo,
  descricao,
  valor,
  valorPadrao = 1,
  onValorChange,
  min = 1,
  max = 20,
  textoValor,
  disabled,
  erro,
  id,
  className,
  forcar,
}: NumberStepperProps) {
  const [interno, setInterno] = React.useState(valorPadrao);
  const atual = valor ?? interno;
  const [rascunho, setRascunho] = React.useState<string | null>(null);

  function mudar(novo: number) {
    const v = limitar(novo, min, max);
    setInterno(v);
    setRascunho(null);
    if (v !== atual) onValorChange?.(v);
  }

  function confirmarRascunho() {
    if (rascunho === null) return;
    const n = Number.parseInt(rascunho, 10);
    mudar(Number.isNaN(n) ? atual : n);
  }

  return (
    <Field rotulo={rotulo} descricao={descricao} erro={erro} id={id} className={className}>
      {(controle) => (
        <div className="inline-flex w-fit items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label="Diminuir"
            aria-controls={controle.id}
            disabled={disabled || atual <= min}
            onClick={() => mudar(atual - 1)}
          >
            <Minus />
          </Button>
          <input
            {...controle}
            role="spinbutton"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={atual}
            aria-valuetext={textoValor?.(atual)}
            disabled={disabled}
            data-forcar={forcar}
            value={rascunho ?? formatarInteiro(atual)}
            onChange={(e) => setRascunho(e.target.value.replace(/\D/g, ""))}
            onBlur={confirmarRascunho}
            onKeyDown={(e) => {
              const passos: Record<string, () => number> = {
                ArrowUp: () => atual + 1,
                ArrowDown: () => atual - 1,
                PageUp: () => atual + 5,
                PageDown: () => atual - 5,
                Home: () => min,
                End: () => max,
              };
              const passo = passos[e.key];
              if (passo) {
                e.preventDefault();
                mudar(passo());
              } else if (e.key === "Enter") {
                confirmarRascunho();
              }
            }}
            className={cn(CAMPO, "h-11 w-16 px-2 text-center text-base font-semibold sm:h-9")}
          />
          <Button
            variant="outline"
            size="icon"
            aria-label="Aumentar"
            aria-controls={controle.id}
            disabled={disabled || atual >= max}
            onClick={() => mudar(atual + 1)}
          >
            <Plus />
          </Button>
        </div>
      )}
    </Field>
  );
}
