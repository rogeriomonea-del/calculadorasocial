"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { SourcePopover, type Fonte } from "@/components/ui/source-popover";
import type { components } from "@/lib/api/schema";
import {
  formatarInteiro,
  formatarMoedaCompacta,
  formatarPorcentagem,
  NBSP,
} from "@/lib/format";
import {
  linhasDeCentis,
  linhasEua,
  numeroDoItemLiquidez,
} from "@/lib/liquidez/regua";

type S = components["schemas"];

const TITULO_H2 =
  "border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl";

function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function zeros(d: S["DistribuicaoEUA"]): string | null {
  return d.fracao_de_familias_com_zero === null
    ? null
    : `${formatarPorcentagem(d.fracao_de_familias_com_zero * 100, 1)} das famílias têm saldo zero em ${d.rotulo.toLowerCase()}`;
}

function CelulaDupla({ brl, usd }: { brl: number | null; usd: number }) {
  return (
    <td className="px-3 py-2 text-right tabular-nums">
      <span className="block text-foreground">
        {brl === null ? "—" : `R$${NBSP}${formatarInteiro(brl)}`}
      </span>
      <span className="block text-xs text-muted-foreground">
        {`US$${NBSP}${formatarInteiro(usd)}`}
      </span>
    </td>
  );
}

export function SecaoEua({
  eua,
  item,
  fonte,
}: {
  eua: S["EUALiquidez"] | undefined;
  item: S["ItemComparacaoLiquidez"] | undefined;
  fonte: Fonte | undefined;
}) {
  const linhas = eua ? linhasEua(eua) : [];
  const numero = item ? numeroDoItemLiquidez(item) : null;
  const zerosTexto = eua
    ? [zeros(eua.fin), zeros(eua.liq)].filter(Boolean)
    : [];
  return (
    <section aria-labelledby="titulo-eua" className="grid max-w-4xl gap-5">
      <h2 id="titulo-eua" className={TITULO_H2}>
        Nos Estados Unidos, onde o dado existe
      </h2>
      {item ? (
        numero !== null ? (
          <div className="grid gap-2 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] sm:items-baseline sm:gap-x-8">
            <p className="font-display text-4xl font-medium leading-none tracking-tight text-foreground tabular-nums sm:text-5xl">
              <span className="sr-only">Entre as famílias americanas: </span>
              {numero}
            </p>
            <p className="max-w-prose text-base leading-relaxed text-foreground-soft">
              {item.explicacao}
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {capitalizar(item.motivo ?? "Sem dados para esta comparação.")}
          </p>
        )
      ) : null}
      {eua ? (
        <>
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">
              Percentis das famílias americanas em ativos financeiros e em
              contas e poupança, em reais pela paridade de poder de compra e em
              dólares
            </caption>
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-medium">
                  Percentil
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Ativos financeiros
                  <span className="block font-normal">R$ · US$</span>
                </th>
                <th scope="col" className="py-2 pl-3 text-right font-medium">
                  Contas e poupança
                  <span className="block font-normal">R$ · US$</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr
                  key={l.percentil}
                  className="border-b border-border/60 align-top"
                >
                  <th
                    scope="row"
                    className="py-2 pr-3 font-medium text-foreground tabular-nums"
                  >
                    P{l.percentil}
                  </th>
                  <CelulaDupla brl={l.fin.brl} usd={l.fin.usd} />
                  <CelulaDupla brl={l.liq.brl} usd={l.liq.usd} />
                </tr>
              ))}
            </tbody>
          </table>
          {zerosTexto.length ? (
            <p className="text-sm text-foreground-soft">
              {zerosTexto.join("; ")}.
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
            <p>
              São famílias, não pessoas. Ativos financeiros incluem contas de
              aposentadoria.
              {fonte ? ` ${fonte.fonte}.` : ""}
            </p>
            {fonte ? <SourcePopover fonte={fonte} /> : null}
          </div>
        </>
      ) : null}
    </section>
  );
}

export function SecaoCentis({
  financeiros,
  centilUsuario,
  fonte,
}: {
  financeiros: S["FinanceirosPorCentil"] | undefined;
  centilUsuario: number | null;
  fonte: Fonte | undefined;
}) {
  const [todos, setTodos] = React.useState(false);
  const linhas = financeiros
    ? linhasDeCentis(financeiros, todos, centilUsuario)
    : [];
  return (
    <section aria-labelledby="titulo-centis" className="grid max-w-4xl gap-4">
      <h2 id="titulo-centis" className={TITULO_H2}>
        Aplicações declaradas por faixa de renda
      </h2>
      {financeiros ? (
        <>
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">
              Média de aplicações por declarante, por centil de renda
              {todos ? ", todos os centis e o topo" : ", centis selecionados"}
            </caption>
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th scope="col" className="py-2 pr-2 font-medium">
                  Centil
                </th>
                <th scope="col" className="px-2 py-2 text-right font-medium">
                  <span aria-hidden="true" className="sm:hidden">
                    Renda até
                  </span>
                  <span className="sr-only sm:not-sr-only">
                    Renda anual até
                  </span>
                </th>
                <th scope="col" className="px-2 py-2 text-right font-medium">
                  <span aria-hidden="true" className="sm:hidden">
                    Média aplic.
                  </span>
                  <span className="sr-only sm:not-sr-only">
                    Média de aplicações por declarante
                  </span>
                </th>
                <th scope="col" className="py-2 pl-2 text-right font-medium">
                  <span aria-hidden="true" className="sm:hidden">
                    Declar.
                  </span>
                  <span className="sr-only sm:not-sr-only">Declarantes</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr
                  key={l.chave}
                  aria-current={l.usuario ? "true" : undefined}
                  className={
                    l.usuario
                      ? "border-b border-border/60 bg-accent/15 align-top"
                      : "border-b border-border/60 align-top"
                  }
                >
                  <th
                    scope="row"
                    className="py-2 pr-2 font-medium text-foreground"
                  >
                    {l.rotulo}
                    {l.usuario ? (
                      <span className="ml-2 inline-block rounded-sm bg-accent px-1.5 py-0.5 text-xs font-semibold text-accent-foreground">
                        Você
                      </span>
                    ) : null}
                  </th>
                  <td className="px-2 py-2 text-right tabular-nums text-foreground-soft">
                    {l.centil.codigo_centil >= 100 ? (
                      <span title="O último centil e os recortes do topo não têm teto: o valor publicado é o maior do grupo, não um corte.">
                        sem teto
                      </span>
                    ) : (
                      formatarMoedaCompacta(l.centil.limite_superior_renda_brl, "BRL")
                    )}
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums text-foreground">
                    {formatarMoedaCompacta(
                      l.centil.media_aplicacoes_por_declarante_brl,
                      "BRL",
                    )}
                  </td>
                  <td className="py-2 pl-2 text-right tabular-nums text-foreground-soft">
                    {formatarInteiro(l.centil.n_declarantes)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div>
            <Button
              variant="outline"
              aria-expanded={todos}
              onClick={() => setTodos((v) => !v)}
            >
              {todos ? (
                <ChevronUp aria-hidden="true" />
              ) : (
                <ChevronDown aria-hidden="true" />
              )}
              {todos ? "Mostrar só os principais" : "Ver todos os centis"}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
            <p>
              No último centil e nos recortes do topo a Receita publica o maior valor do grupo, não um corte: por isso “sem teto”. É a média declarada por quem tem aquela renda; poucos saldos muito
              altos puxam a média para cima. A tabela ordena por renda, não por
              patrimônio.
            </p>
            {fonte ? <SourcePopover fonte={fonte} /> : null}
          </div>
        </>
      ) : null}
    </section>
  );
}
