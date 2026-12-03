"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";
import { InlineNotice } from "@/components/ui/feedback";
import { SkeletonGrafico } from "@/components/ui/skeleton";
import { SourcePopover, type Fonte } from "@/components/ui/source-popover";
import { formatarPercentil, formatarPosicao } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Estados possíveis de um resultado. Cauda aberta e faixa não inventam um número que a fonte
 * não tem: mostram o limite ("acima de P99,99") ou o intervalo ("entre P0 e P1").
 */
export type EstadoResultado =
  | { tipo: "normal"; percentil: number }
  | { tipo: "cauda"; acimaDe: number }
  | { tipo: "faixa"; de: number; ate: number }
  | {
      tipo: "indisponivel";
      motivo: string;
      acao?: { rotulo: string; onClick?: () => void };
    }
  | {
      tipo: "erro-parcial";
      percentil: number;
      aviso: string;
      onTentarDeNovo?: () => void;
    }
  | { tipo: "carregando" };

export interface ResultCardProps {
  /** Rótulo curto do cartão, ex.: "Posição no Brasil". */
  titulo: string;
  /** Frase direta com o resultado, ex.: "Sua renda é maior que a de 87% das pessoas no Brasil." */
  frase?: React.ReactNode;
  /** Linha de apoio abaixo da frase (outros recortes da mesma camada). */
  apoio?: React.ReactNode;
  /** Detalhes da posição (contagem e analogias do topo), logo abaixo da frase. */
  detalhes?: React.ReactNode;
  universo: React.ReactNode;
  /** null quando não há resultado (camada indisponível): o ano aparece como travessão. */
  ano: number | null;
  fonte?: Fonte;
  estado: EstadoResultado;
  /** Avisos junto do resultado (InlineNotice): dado antigo, conversão, cauda… */
  avisos?: React.ReactNode;
  /** Versão destacada (HeroCard): número maior e régua de posição. */
  destaque?: boolean;
  /**
   * O resultado mostrado é o anterior (placeholder) enquanto o novo pedido não volta: o cartão fica
   * esmaecido e com aria-busy, para não passar por atual.
   */
  atualizando?: boolean;
  className?: string;
}

// O percentil é o número-herói: serifada de display, peso médio, algarismos tabulares.
const PERCENTIL =
  "font-display font-medium tabular-nums leading-none text-foreground";
const AUXILIAR =
  "font-sans text-base font-medium tracking-normal text-muted-foreground";
const KICKER =
  "text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground";

function Numero({
  estado,
  destaque,
}: {
  estado: EstadoResultado;
  destaque: boolean;
}) {
  const tamanho = destaque
    ? "text-[clamp(4.5rem,12vw,8rem)] tracking-[-0.04em]"
    : "text-[2.5rem] tracking-tight";
  switch (estado.tipo) {
    case "normal":
    case "erro-parcial":
      return (
        // sem animação de contagem: o número aparece pronto (captura e leitura rápida nunca veem "P0")
        <p className={cn(PERCENTIL, tamanho)}>
          {formatarPosicao(estado.percentil)}
        </p>
      );
    case "cauda":
      return (
        <p
          className={cn(
            PERCENTIL,
            tamanho,
            "flex flex-wrap items-baseline gap-x-2",
          )}
        >
          <span className={AUXILIAR}>acima de</span>
          {formatarPercentil(estado.acimaDe)}
        </p>
      );
    case "faixa":
      return (
        <p
          className={cn(
            PERCENTIL,
            tamanho,
            "flex flex-wrap items-baseline gap-x-2",
          )}
        >
          <span className={AUXILIAR}>entre</span>
          {formatarPercentil(estado.de)}
          <span className={AUXILIAR}>e</span>
          {formatarPercentil(estado.ate)}
        </p>
      );
    case "indisponivel":
      return (
        <p
          className={cn(
            "font-display font-medium tracking-tight text-muted-foreground",
            destaque ? "text-3xl" : "text-2xl",
          )}
        >
          Indisponível
        </p>
      );
    case "carregando":
      return null;
  }
}

/**
 * Régua 0–100 com a posição marcada (só na versão destacada). É uma leitura, não um controle:
 * trilho fino sem raio, trecho até a posição em tinta e o marcador "Você" no acento. O marcador
 * nunca sai do trilho: perto de P100 ele se alinha pela borda direita.
 */
function Regua({ estado }: { estado: EstadoResultado }) {
  let de: number;
  let ate: number;
  if (estado.tipo === "normal" || estado.tipo === "erro-parcial")
    [de, ate] = [0, estado.percentil];
  else if (estado.tipo === "cauda") [de, ate] = [0, estado.acimaDe];
  else if (estado.tipo === "faixa") [de, ate] = [estado.de, estado.ate];
  else return null;
  const intervalo = estado.tipo === "faixa";
  const naBorda = ate > 94;
  return (
    <div aria-hidden="true" className="mt-12">
      <div className="relative h-0.5 bg-input">
        <div
          className={cn(
            "absolute inset-y-0",
            intervalo ? "h-1 -translate-y-px bg-warning" : "bg-foreground",
          )}
          style={{
            left: `${de}%`,
            width: `${Math.max(Math.min(ate, 100) - de, 0.6)}%`,
          }}
        />
        {intervalo ? null : (
          <div
            className={cn(
              "absolute bottom-0 flex flex-col",
              naBorda
                ? "-translate-x-full items-end"
                : "-translate-x-1/2 items-center",
            )}
            style={{ left: `${Math.min(ate, 100)}%` }}
          >
            <span className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
              Você
            </span>
            <span className="h-4 w-0.5 bg-primary" />
          </div>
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
 * Resultado: percentil grande (pronto, sem contagem), frase direta, universo e ano, com o botão
 * "Fonte". Cobre os estados normal, cauda aberta, faixa, indisponível, erro parcial e carregando.
 * Sem caixa: a versão destacada abre como uma seção de jornal (fio grosso em cima, fino embaixo) e
 * as demais são colunas separadas por fios.
 */
export function ResultCard({
  titulo,
  frase,
  apoio,
  detalhes,
  universo,
  ano,
  fonte,
  estado,
  avisos,
  destaque = false,
  atualizando = false,
  className,
}: ResultCardProps) {
  const carregando = estado.tipo === "carregando";
  const indisponivel = estado.tipo === "indisponivel";

  const credito = (
    <footer
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground",
        destaque ? "mt-8 border-t border-border pt-3" : "mt-auto pt-5",
      )}
    >
      <dl className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
        <div className="min-w-0">
          <dt className="sr-only">Universo</dt>
          <dd className="text-foreground-soft">{universo}</dd>
        </div>
        <div className="border-l border-border pl-4">
          <dt className="sr-only">Ano</dt>
          <dd className="tabular-nums text-foreground-soft">{ano ?? "—"}</dd>
        </div>
      </dl>
      {fonte ? (
        <SourcePopover
          fonte={fonte}
          className="-my-2 -ml-2 sm:ml-auto sm:-mr-2"
        />
      ) : null}
    </footer>
  );

  const alertas =
    estado.tipo === "erro-parcial" || avisos ? (
      <div className="mt-5 grid max-w-prose gap-2">
        {estado.tipo === "erro-parcial" ? (
          <InlineNotice
            motivo="parcial"
            acao={
              estado.onTentarDeNovo ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={estado.onTentarDeNovo}
                >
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
    ) : null;

  const indisponivelCorpo =
    estado.tipo === "indisponivel" ? (
      <div className="mt-3 grid gap-3">
        <p className="max-w-prose text-sm leading-relaxed text-foreground-soft">
          {estado.motivo}
        </p>
        {estado.acao ? (
          <Button
            variant="outline"
            size="sm"
            className="justify-self-start"
            onClick={estado.acao.onClick}
          >
            {estado.acao.rotulo}
          </Button>
        ) : null}
      </div>
    ) : null;

  return (
    <article
      aria-busy={carregando || atualizando || undefined}
      aria-label={titulo}
      data-atualizando={atualizando || undefined}
      className={cn(
        "flex flex-col motion-safe:transition-opacity",
        atualizando && "opacity-60",
        // O resultado principal abre a seção com um fio grosso; os demais ficam em colunas com fio fino no topo.
        destaque
          ? "border-b border-t-2 border-border border-t-foreground py-8 sm:py-10"
          : "border-t border-border pt-4",
        className,
      )}
    >
      <h3 className={KICKER}>{titulo}</h3>

      {carregando ? (
        <SkeletonGrafico
          forma="cartao"
          rotulo={`Calculando: ${titulo}`}
          className="mt-4"
        />
      ) : destaque ? (
        <>
          <div
            className={cn(
              "mt-4 grid gap-x-12 gap-y-6",
              !indisponivel && "lg:grid-cols-[auto_minmax(0,1fr)] lg:items-end",
            )}
          >
            <div className="-mt-3 lg:-mt-5">
              <Numero estado={estado} destaque />
            </div>
            {indisponivel ? (
              indisponivelCorpo
            ) : (
              <div className="min-w-0">
                {frase ? (
                  <p className="max-w-[36ch] font-display text-2xl font-medium leading-snug text-foreground sm:text-3xl">
                    {frase}
                  </p>
                ) : null}
                {apoio ? (
                  <div className="mt-3 max-w-prose text-base leading-relaxed text-foreground-soft">
                    {apoio}
                  </div>
                ) : null}
                {detalhes}
              </div>
            )}
          </div>
          <Regua estado={estado} />
          {alertas}
          {credito}
        </>
      ) : (
        <>
          <div className="mt-3">
            <Numero estado={estado} destaque={false} />
          </div>
          {indisponivelCorpo ??
            (frase ? (
              <>
                <p className="mt-3 text-sm leading-relaxed text-foreground-soft">
                  {frase}
                  {apoio}
                </p>
                {detalhes}
              </>
            ) : null)}
          {alertas}
          {credito}
        </>
      )}
    </article>
  );
}

/** Versão destacada do resultado principal: abertura editorial, com número maior e régua de posição. */
export function HeroCard(props: Omit<ResultCardProps, "destaque">) {
  return <ResultCard {...props} destaque />;
}
