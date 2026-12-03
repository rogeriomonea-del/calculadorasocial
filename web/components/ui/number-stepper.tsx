"use client";

import { Minus, Plus } from "lucide-react";
import * as React from "react";

import { formatarInteiro } from "@/lib/format";
import { cn } from "@/lib/utils";

import { Button } from "./button";
import { type EstadoForcado } from "./estilos";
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

/** Botão − ou + do grupo: sem borda própria (o grupo tem uma só) e sem raio. */
const BOTAO =
  "rounded-none border-0 estado-ativo:scale-100 aria-disabled:cursor-not-allowed aria-disabled:bg-transparent aria-disabled:text-muted-foreground";

/**
 * Contador inteiro com − e +. O número é um `spinbutton`: setas ↑/↓, Home/End e digitação
 * direta (valida ao sair do campo). Nos limites os botões ficam `aria-disabled` em vez de
 * `disabled`: um botão desabilitado perderia o foco de quem chegou ao limite pelo teclado.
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
  // "17.5" ou "-3" não viram outro número em silêncio: o texto fica no campo com erro.
  const [rascunhoInvalido, setRascunhoInvalido] = React.useState(false);

  function mudar(novo: number) {
    const v = limitar(novo, min, max);
    setInterno(v);
    setRascunho(null);
    setRascunhoInvalido(false);
    if (v !== atual) onValorChange?.(v);
  }

  function confirmarRascunho() {
    if (rascunho === null) return;
    if (/[^\d\s]/.test(rascunho)) {
      setRascunhoInvalido(true);
      return;
    }
    const n = Number.parseInt(rascunho, 10);
    mudar(Number.isNaN(n) ? atual : n);
  }

  return (
    <Field
      rotulo={rotulo}
      descricao={descricao}
      erro={
        rascunhoInvalido ? `Digite um número inteiro de ${min} a ${max}.` : erro
      }
      id={id}
      className={className}
    >
      {(controle) => (
        <div
          className={cn(
            "inline-flex w-fit items-stretch divide-x divide-input overflow-hidden rounded-md border border-input",
            "focus-within:border-ring",
            disabled && "opacity-50",
          )}
        >
          <Button
            variant="ghost"
            size="icon"
            aria-label="Diminuir"
            aria-controls={controle.id}
            disabled={disabled}
            aria-disabled={atual <= min || undefined}
            onClick={() => atual > min && mudar(atual - 1)}
            className={BOTAO}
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
            onChange={(e) => {
              setRascunho(e.target.value);
              setRascunhoInvalido(false);
            }}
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
            className={cn(
              "h-11 w-16 bg-transparent px-2 text-center text-base font-semibold tabular-nums text-foreground sm:h-9",
              "outline-none estado-foco:bg-muted aria-[invalid=true]:text-destructive disabled:cursor-not-allowed",
            )}
          />
          <Button
            variant="ghost"
            size="icon"
            aria-label="Aumentar"
            aria-controls={controle.id}
            disabled={disabled}
            aria-disabled={atual >= max || undefined}
            onClick={() => atual < max && mudar(atual + 1)}
            className={BOTAO}
          >
            <Plus />
          </Button>
        </div>
      )}
    </Field>
  );
}
