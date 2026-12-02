"use client";

import { animate, useInView, useReducedMotion } from "framer-motion";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { InlineNotice } from "@/components/ui/feedback";
import { SkeletonGrafico } from "@/components/ui/skeleton";
import { SourcePopover, type Fonte } from "@/components/ui/source-popover";
import { formatarPercentil } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Estados possíveis de um resultado. Cauda aberta e faixa não inventam um número que a fonte
 * não tem: mostram o limite ("acima de P99,99") ou o intervalo ("entre P0 e P1").
 */
export type EstadoResultado =
  | { tipo: "normal"; percentil: number }
  | { tipo: "cauda"; acimaDe: number }
  | { tipo: "faixa"; de: number; ate: number }
  | { tipo: "indisponivel"; motivo: string; acao?: { rotulo: string; onClick?: () => void } }
  | { tipo: "erro-parcial"; percentil: number; aviso: string; onTentarDeNovo?: () => void }
  | { tipo: "carregando" };

export interface ResultCardProps {
  /** Rótulo curto do cartão, ex.: "Posição no Brasil". */
  titulo: string;
  /** Frase direta com o resultado, ex.: "Sua renda é maior que a de 87% das pessoas no Brasil." */
  frase?: React.ReactNode;
  universo: React.ReactNode;
  /** null quando não há resultado (camada indisponível): o ano aparece como travessão. */
  ano: number | null;
  fonte?: Fonte;
  estado: EstadoResultado;
  /** Avisos junto do resultado (InlineNotice): dado antigo, conversão, cauda… */
  avisos?: React.ReactNode;
  /** Versão destacada (HeroCard): número maior e régua de posição. */
  destaque?: boolean;
  className?: string;
}

/** Número que conta de 0 até o valor ao entrar na tela; com movimento reduzido, aparece pronto. */
export function ContaAte({
  valor,
  formatar,
  duracao = 0.9,
}: {
  valor: number;
  formatar: (v: number) => string;
  duracao?: number;
}) {
  const reduzir = useReducedMotion();
  const ref = React.useRef<HTMLSpanElement>(null);
  const visivel = useInView(ref, { once: true });
  const [exibido, setExibido] = React.useState(valor);
  const animou = React.useRef(false);

  React.useLayoutEffect(() => {
    if (!reduzir && !animou.current) setExibido(0);
  }, [reduzir]);

  React.useEffect(() => {
    if (reduzir) {
      setExibido(valor);
      return;
    }
    if (!visivel) return;
    animou.current = true;
    const controle = animate(0, valor, {
      duration: duracao,
      ease: [0.2, 0, 0, 1],
      onUpdate: (v) => setExibido(Math.round(v * 100) / 100),
    });
    return () => controle.stop();
  }, [valor, visivel, reduzir, duracao]);

  return (
    <>
      <span ref={ref} aria-hidden="true">
        {formatar(exibido)}
      </span>
      <span className="sr-only">{formatar(valor)}</span>
    </>
  );
}

const PERCENTIL = "font-semibold tracking-tight tabular-nums text-foreground";
const AUXILIAR = "text-base font-medium tracking-normal text-muted-foreground";

function Numero({ estado, destaque }: { estado: EstadoResultado; destaque: boolean }) {
  const tamanho = destaque ? "text-4xl" : "text-3xl";
  switch (estado.tipo) {
    case "normal":
    case "erro-parcial":
      return (
        <p className={cn(PERCENTIL, tamanho)}>
          <ContaAte valor={estado.percentil} formatar={formatarPercentil} />
        </p>
      );
    case "cauda":
      return (
        <p className={cn(PERCENTIL, tamanho, "flex flex-wrap items-baseline gap-x-2")}>
          <span className={AUXILIAR}>acima de</span>
          {formatarPercentil(estado.acimaDe)}
        </p>
      );
    case "faixa":
      return (
        <p className={cn(PERCENTIL, tamanho, "flex flex-wrap items-baseline gap-x-2")}>
          <span className={AUXILIAR}>entre</span>
          {formatarPercentil(estado.de)}
          <span className={AUXILIAR}>e</span>
          {formatarPercentil(estado.ate)}
        </p>
      );
    case "indisponivel":
      return <p className={cn("font-semibold tracking-tight text-muted-foreground", destaque ? "text-2xl" : "text-xl")}>Indisponível</p>;
    case "carregando":
      return null;
  }
}

/**
 * Régua 0–100 com a posição marcada (só na versão destacada). É uma leitura, não um controle:
 * trilho fino sem raio e um tique vertical, para não parecer o polegar arrastável do AgeSlider.
 * O tique nunca sai do trilho: perto de P100 ele se alinha pela borda direita.
 */
function Regua({ estado }: { estado: EstadoResultado }) {
  let de: number;
  let ate: number;
  if (estado.tipo === "normal" || estado.tipo === "erro-parcial") [de, ate] = [0, estado.percentil];
  else if (estado.tipo === "cauda") [de, ate] = [0, estado.acimaDe];
  else if (estado.tipo === "faixa") [de, ate] = [estado.de, estado.ate];
  else return null;
  const intervalo = estado.tipo === "faixa";
  return (
    <div aria-hidden="true" className="mt-6">
      <div className="relative h-1 bg-muted">
        <div
          className={cn("absolute inset-y-0", intervalo ? "bg-warning" : "bg-primary")}
          style={{ left: `${de}%`, width: `${Math.max(Math.min(ate, 100) - de, 0.6)}%` }}
        />
        {intervalo ? null : (
          <div
            className={cn("absolute top-1/2 h-3 w-0.5 -translate-y-1/2 bg-foreground", ate > 97 ? "-translate-x-full" : "-translate-x-1/2")}
            style={{ left: `${Math.min(ate, 100)}%` }}
          />
        )}
      </div>
      <div className="mt-2 flex justify-between text-2xs tabular-nums text-muted-foreground">
        <span>P0</span>
        <span>P50</span>
        <span>P100</span>
      </div>
    </div>
  );
}

/**
 * Cartão de resultado: percentil grande (conta até o valor), frase direta, universo e ano, com o
 * botão "Fonte". Cobre os estados normal, cauda aberta, faixa, indisponível, erro parcial e
 * carregando.
 */
export function ResultCard({ titulo, frase, universo, ano, fonte, estado, avisos, destaque = false, className }: ResultCardProps) {
  const carregando = estado.tipo === "carregando";
  return (
    <article
      aria-busy={carregando || undefined}
      aria-label={titulo}
      className={cn(
        "flex flex-col",
        // Só o resultado principal é um cartão; os demais são blocos abertos com filete no topo.
        destaque ? "rounded-xl border border-border bg-surface p-6 sm:p-8" : "rounded-none border-t border-border pt-5",
        className,
      )}
    >
      <header className="flex min-h-8 items-center justify-between gap-3">
        <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{titulo}</h3>
        {fonte && !carregando ? <SourcePopover fonte={fonte} className="-mr-2" /> : null}
      </header>

      {carregando ? (
        <SkeletonGrafico forma="cartao" rotulo={`Calculando: ${titulo}`} className="mt-3" />
      ) : (
        <>
          <div className="mt-2">
            <Numero estado={estado} destaque={destaque} />
          </div>
          {estado.tipo === "indisponivel" ? (
            <div className="mt-2 grid gap-3">
              <p className="text-sm text-foreground-soft">{estado.motivo}</p>
              {estado.acao ? (
                <Button variant="outline" size="sm" className="justify-self-start" onClick={estado.acao.onClick}>
                  {estado.acao.rotulo}
                </Button>
              ) : null}
            </div>
          ) : frase ? (
            <p className={cn("mt-2 text-foreground-soft", destaque ? "text-base" : "text-sm")}>{frase}</p>
          ) : null}

          {destaque ? <Regua estado={estado} /> : null}

          {estado.tipo === "erro-parcial" || avisos ? (
            <div className="mt-4 grid gap-2">
              {estado.tipo === "erro-parcial" ? (
                <InlineNotice
                  motivo="parcial"
                  acao={
                    estado.onTentarDeNovo ? (
                      <Button variant="outline" size="sm" onClick={estado.onTentarDeNovo}>
                        Tentar de novo
                      </Button>
                    ) : null
                  }
                >
                  {estado.aviso}
                </InlineNotice>
              ) : null}
              {avisos}
            </div>
          ) : null}

          <dl className="mt-6 grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 border-t border-border pt-4 text-xs">
            <div className="min-w-0">
              <dt className="text-muted-foreground">Universo</dt>
              <dd className="mt-0.5 text-foreground-soft">{universo}</dd>
            </div>
            <div>
              <dt className="text-right text-muted-foreground">Ano</dt>
              <dd className="mt-0.5 text-right tabular-nums text-foreground-soft">{ano ?? "—"}</dd>
            </div>
          </dl>
        </>
      )}
    </article>
  );
}

/** Versão destacada do resultado principal: o único cartão, com número maior e régua de posição. */
export function HeroCard(props: Omit<ResultCardProps, "destaque">) {
  return <ResultCard {...props} destaque />;
}
