"use client";

import * as SliderPrimitive from "@radix-ui/react-slider";
import * as React from "react";

import { cn } from "@/lib/utils";

import { CAMPO, type EstadoForcado } from "./estilos";
import { Field } from "./field";

export const IDADE_MAX = 100;
const MARCAS = [0, 18, 30, 45, 60, 75, 100] as const;

function rotuloIdade(idade: number): string {
  return idade >= IDADE_MAX ? `${IDADE_MAX}+` : String(idade);
}

function textoIdade(idade: number): string {
  if (idade >= IDADE_MAX) return `${IDADE_MAX} anos ou mais`;
  return idade === 1 ? "1 ano" : `${idade} anos`;
}

export interface AgeSliderProps {
  rotulo?: React.ReactNode;
  descricao?: React.ReactNode;
  valor?: number;
  valorPadrao?: number;
  onValorChange?: (idade: number) => void;
  disabled?: boolean;
  erro?: string;
  id?: string;
  className?: string;
  /** Só para /_design: força o estado do polegar. */
  forcar?: EstadoForcado;
}

/**
 * Idade de 0 a 100+ (100 significa "100 ou mais"). Slider para ajuste grosso, campo numérico ao
 * lado para valor exato; os dois ficam sincronizados. Marcas em idades de referência.
 */
export function AgeSlider({
  rotulo = "Idade",
  descricao,
  valor,
  valorPadrao = 35,
  onValorChange,
  disabled,
  erro,
  id,
  className,
  forcar,
}: AgeSliderProps) {
  const [interno, setInterno] = React.useState(valorPadrao);
  const atual = valor ?? interno;
  const [rascunho, setRascunho] = React.useState<string | null>(null);
  // "17.5" ou "-3" não viram outro número em silêncio: o texto fica no campo com erro.
  const [rascunhoInvalido, setRascunhoInvalido] = React.useState(false);

  function mudar(novo: number) {
    const v = Math.min(IDADE_MAX, Math.max(0, Math.round(novo)));
    setInterno(v);
    setRascunho(null);
    setRascunhoInvalido(false);
    if (v !== atual) onValorChange?.(v);
  }

  function confirmar() {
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
        rascunhoInvalido
          ? "Digite a idade só com números inteiros, como 35."
          : erro
      }
      id={id}
      className={className}
    >
      {(controle) => (
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <SliderPrimitive.Root
              min={0}
              max={IDADE_MAX}
              step={1}
              value={[atual]}
              onValueChange={([v]) => v !== undefined && mudar(v)}
              disabled={disabled}
              className={cn(
                "relative flex h-11 w-full touch-none select-none items-center sm:h-9",
                disabled && "opacity-50",
              )}
            >
              <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-muted">
                <SliderPrimitive.Range className="absolute h-full bg-primary" />
              </SliderPrimitive.Track>
              <SliderPrimitive.Thumb
                aria-describedby={controle["aria-describedby"]}
                aria-label={typeof rotulo === "string" ? rotulo : "Idade"}
                aria-valuetext={textoIdade(atual)}
                data-forcar={forcar}
                className={cn(
                  "block size-5 rounded-full border-2 border-primary bg-foreground transition-transform",
                  "estado-hover:scale-110 estado-ativo:scale-110",
                  "outline-none estado-foco:ring-2 estado-foco:ring-ring estado-foco:ring-offset-2 estado-foco:ring-offset-background",
                  "data-[disabled]:pointer-events-none",
                )}
              />
            </SliderPrimitive.Root>
            <div aria-hidden="true" className="relative mx-2.5 h-5">
              {MARCAS.map((marca) => (
                <span
                  key={marca}
                  className="absolute top-0 flex -translate-x-1/2 flex-col items-center text-2xs tabular-nums text-muted-foreground"
                  style={{ left: `${(marca / IDADE_MAX) * 100}%` }}
                >
                  <span className="mb-0.5 h-1 w-px bg-border" />
                  {rotuloIdade(marca)}
                </span>
              ))}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {/* O rótulo visível do Field aponta para este campo (um span role=slider não aceita
                label); o nome acessível diz a unidade. */}
            <input
              id={controle.id}
              aria-label={
                typeof rotulo === "string"
                  ? `${rotulo} em anos`
                  : "Idade em anos"
              }
              aria-describedby={controle["aria-describedby"]}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              disabled={disabled}
              aria-invalid={controle["aria-invalid"]}
              value={rascunho ?? rotuloIdade(atual)}
              onChange={(e) => {
                setRascunho(e.target.value);
                setRascunhoInvalido(false);
              }}
              onBlur={confirmar}
              onKeyDown={(e) => {
                if (e.key === "Enter") confirmar();
                if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                  e.preventDefault();
                  mudar(atual + (e.key === "ArrowUp" ? 1 : -1));
                }
              }}
              className={cn(
                CAMPO,
                "h-11 w-16 px-2 text-center text-base font-semibold sm:h-9",
              )}
            />
            <span className="text-sm text-muted-foreground">anos</span>
          </div>
        </div>
      )}
    </Field>
  );
}
