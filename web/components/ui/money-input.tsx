"use client";

import * as React from "react";

import { formatarBRL, formatarUSD } from "@/lib/format";
import {
  contarSignificativos,
  lerMoedaColada,
  mascararMoedaDigitada,
  posicaoAposSignificativos,
  textoDeValor,
} from "@/lib/format/mascara-moeda";
import { cn } from "@/lib/utils";

import { ALTURA_CONTROLE, CAMPO, type EstadoForcado } from "./estilos";
import { Field } from "./field";

type Moeda = "BRL" | "USD";

const PREFIXO: Record<Moeda, string> = { BRL: "R$", USD: "US$" };
const FORMATAR: Record<Moeda, (v: number) => string> = { BRL: formatarBRL, USD: formatarUSD };
const NOME_MOEDA: Record<Moeda, string> = { BRL: "em reais", USD: "em dólares" };

export interface MoneyInputProps {
  rotulo: React.ReactNode;
  descricao?: React.ReactNode;
  moeda?: Moeda;
  valorPadrao?: number | null;
  /** Chamado a cada mudança com o número, ou `null` se vazio, inválido ou acima do máximo. */
  onValueChange?: (valor: number | null) => void;
  /** Valor máximo aceito (inclusive). */
  max?: number;
  /** Erro vindo de fora (validação do formulário). O erro da própria máscara tem precedência. */
  erro?: string;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  name?: string;
  className?: string;
  forcar?: EstadoForcado;
}

type ErroInterno = "invalido" | "maximo" | null;

/**
 * Campo de valor monetário com máscara brasileira: pontos de milhar enquanto digita, vírgula para
 * centavos, prefixo da moeda e teclado numérico no celular (`inputMode="decimal"`). Letras são
 * ignoradas ao digitar; texto colado que não é valor válido fica no campo com erro inline.
 */
export function MoneyInput({
  rotulo,
  descricao,
  moeda = "BRL",
  valorPadrao,
  onValueChange,
  max,
  erro,
  placeholder = "0,00",
  disabled,
  id,
  name,
  className,
  forcar,
}: MoneyInputProps) {
  const [texto, setTexto] = React.useState(() => textoDeValor(valorPadrao));
  const [erroInterno, setErroInterno] = React.useState<ErroInterno>(null);
  const ref = React.useRef<HTMLInputElement>(null);
  const cursorPendente = React.useRef<number | null>(null);
  const idPrefixo = React.useId();

  React.useLayoutEffect(() => {
    const el = ref.current;
    if (el && cursorPendente.current !== null && document.activeElement === el) {
      el.setSelectionRange(cursorPendente.current, cursorPendente.current);
    }
    cursorPendente.current = null;
  }, [texto]);

  function aplicar(novoTexto: string, valor: number | null, cursor: number | null) {
    const acimaDoMax = valor !== null && max !== undefined && valor > max;
    setTexto(novoTexto);
    setErroInterno(acimaDoMax ? "maximo" : null);
    cursorPendente.current = cursor;
    onValueChange?.(acimaDoMax ? null : valor);
  }

  function aoMudar(e: React.ChangeEvent<HTMLInputElement>) {
    const bruto = e.target.value;
    const r = mascararMoedaDigitada(bruto);
    if (r === null) {
      // Texto colado inválido continua editável: a pessoa pode apagar até ele ficar válido.
      if (erroInterno === "invalido") {
        setTexto(bruto);
        onValueChange?.(null);
      }
      return;
    }
    const significativos = contarSignificativos(bruto, e.target.selectionStart ?? bruto.length);
    aplicar(r.texto, r.valor, posicaoAposSignificativos(r.texto, significativos));
  }

  function aoColar(e: React.ClipboardEvent<HTMLInputElement>) {
    const colado = e.clipboardData.getData("text/plain") || e.clipboardData.getData("text");
    e.preventDefault();
    const el = e.currentTarget;
    const inicio = el.selectionStart ?? texto.length;
    const fim = el.selectionEnd ?? texto.length;
    const combinado = texto.slice(0, inicio) + colado + texto.slice(fim);
    const r = lerMoedaColada(combinado);
    if (r === null) {
      setTexto(combinado.trim());
      setErroInterno("invalido");
      onValueChange?.(null);
      return;
    }
    aplicar(r.texto, r.valor, r.texto.length);
  }

  const formatar = FORMATAR[moeda];
  const mensagem =
    erroInterno === "invalido"
      ? `Valor inválido. Use o formato ${moeda === "BRL" ? "1.234,56" : "1.234,56 (vírgula nos centavos)"}.`
      : erroInterno === "maximo" && max !== undefined
        ? `O máximo é ${formatar(max)}.`
        : erro;

  return (
    <Field rotulo={rotulo} descricao={descricao} erro={mensagem} id={id} className={className}>
      {(controle) => (
        <div className="relative">
          <span
            id={idPrefixo}
            className={cn(
              "pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground",
              disabled && "opacity-50",
            )}
          >
            <span aria-hidden="true">{PREFIXO[moeda]}</span>
            <span className="sr-only">{NOME_MOEDA[moeda]}</span>
          </span>
          <input
            ref={ref}
            {...controle}
            aria-describedby={[idPrefixo, controle["aria-describedby"]].filter(Boolean).join(" ")}
            name={name}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            placeholder={placeholder}
            disabled={disabled}
            value={texto}
            onChange={aoMudar}
            onPaste={aoColar}
            data-forcar={forcar}
            className={cn(CAMPO, ALTURA_CONTROLE, "pr-3 text-right font-medium", moeda === "BRL" ? "pl-10" : "pl-12")}
          />
        </div>
      )}
    </Field>
  );
}
