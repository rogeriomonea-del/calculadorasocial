"use client";

import { UserRound } from "lucide-react";
import * as React from "react";

import { EmptyState, ErrorState, InlineNotice } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/skeleton";
import { SourcePopover, type Fonte } from "@/components/ui/source-popover";
import { useComparacaoLiquidez, useLiquidez } from "@/lib/api/hooks";
import type { components } from "@/lib/api/schema";
import {
  centilDoUsuario,
  fatosDoBrasil,
  marcosDaRegua,
  numeroDoItemLiquidez,
  tituloDaLacuna,
} from "@/lib/liquidez/regua";
import { perfilParaApi } from "@/lib/state/perfil";
import { useDebounced, usePerfil } from "@/lib/state/perfil-contexto";

import { ReguaLiquidez } from "./regua-liquidez";
import { SecaoCentis, SecaoEua } from "./tabelas-liquidez";

type S = components["schemas"];

const TITULO_H2 =
  "border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl";

/** A ordem dos itens na tela e o rótulo curto de cada um (o texto longo é a `explicacao` da API). */
const ITENS: readonly [string, string][] = [
  ["meses_de_renda", "Meses de renda"],
  ["fatia_liquida", "Fatia líquida dos seus bens"],
  ["vs_media_da_sua_renda", "Diante de quem tem a sua renda"],
  ["limiar_private", "Distância até o Private"],
  ["eua_ativos_financeiros", "Entre as famílias americanas"],
  ["vs_media_top1", "Diante do 1% de maior renda"],
];

const NOTA_DOS_MARCOS =
  "Os marcos de renda são médias declaradas à Receita por quem tem aquela renda — não são percentis de patrimônio. Não existe no Brasil tabela pública de quantas pessoas têm quanto investido.";

function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function fonteLiquidez(f: S["FonteLiquidez"], localizacao?: string): Fonte {
  return {
    dataset_id: f.id,
    ano_ref: f.ano_ref,
    fonte: f.titulo,
    url: f.url,
    localizacao: localizacao ?? `Período: ${f.periodo}`,
  };
}

function ItemDaLiquidez({
  item,
  rotulo,
}: {
  item: S["ItemComparacaoLiquidez"];
  rotulo: string;
}) {
  const numero = numeroDoItemLiquidez(item);
  if (numero === null) {
    return (
      <li className="grid gap-1 py-4 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] sm:gap-x-8">
        <p className="text-sm text-muted-foreground">{rotulo}</p>
        <p className="text-sm text-muted-foreground">
          {capitalizar(item.motivo ?? "Sem dados para esta comparação.")}
        </p>
      </li>
    );
  }
  return (
    <li className="grid gap-2 py-5 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] sm:items-baseline sm:gap-x-8">
      <p className="font-display text-4xl font-medium leading-none tracking-tight text-foreground tabular-nums sm:text-5xl">
        <span className="sr-only">{rotulo}: </span>
        {numero}
      </p>
      <div className="max-w-prose">
        <p className="text-base leading-relaxed text-foreground-soft">
          {item.explicacao}
        </p>
        {item.avisos.length ? (
          <details className="mt-1 text-xs text-muted-foreground">
            <summary className="inline-flex min-h-11 cursor-pointer items-center underline underline-offset-4 sm:min-h-0">
              Ressalvas
            </summary>
            <ul className="mt-1 grid gap-1">
              {item.avisos.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>
    </li>
  );
}

export function AbaInvestimentos() {
  const { perfil, hidratado } = usePerfil();
  const corpoPerfil = useDebounced(
    React.useMemo(() => perfilParaApi(perfil), [perfil]),
    400,
  );
  const regua = useLiquidez();
  const comparacao = useComparacaoLiquidez(hidratado ? corpoPerfil : {});

  const semPerfil = hidratado && Object.keys(corpoPerfil).length === 0;
  const investimentos = corpoPerfil.investimentos ?? null;
  const semInvestimentos = hidratado && investimentos === null;
  const dados = regua.data;
  const itens = comparacao.data?.itens;
  const marcos = dados ? marcosDaRegua(dados.brasil, investimentos) : undefined;
  const fatos = dados ? fatosDoBrasil(dados.brasil.marcos) : [];

  const fontes = new Map<string, Fonte>();
  if (dados) {
    for (const m of dados.brasil.marcos) {
      fontes.set(
        m.fonte.id,
        fonteLiquidez(
          m.fonte,
          [`Período: ${m.fonte.periodo}`, m.pagina ? `p. ${m.pagina}` : null]
            .filter(Boolean)
            .join(", "),
        ),
      );
    }
    const f = dados.brasil.financeiros_por_centil_de_renda.fonte;
    fontes.set(f.id, fonteLiquidez(f));
  }
  const fonteEua = dados ? fonteLiquidez(dados.eua.fin.fonte) : undefined;
  const fonteCentis = dados
    ? fonteLiquidez(dados.brasil.financeiros_por_centil_de_renda.fonte)
    : undefined;

  return (
    <section aria-labelledby="titulo-aba" className="grid gap-12">
      <section
        aria-labelledby="titulo-liquidez"
        className="grid max-w-5xl gap-4"
      >
        <h2 id="titulo-liquidez" className={TITULO_H2}>
          Sua liquidez
        </h2>
        {semPerfil || semInvestimentos ? (
          <EmptyState
            icone={<UserRound />}
            titulo="Informe seus investimentos no perfil para ver a sua régua"
            descricao="Com o valor das suas aplicações e do saldo em conta, a calculadora mostra quantos meses de renda ele cobre, que fatia dos seus bens ele é e onde ele cai na régua. A régua brasileira e os dados estão logo abaixo."
            className="items-start py-4 text-left"
          />
        ) : comparacao.error ? (
          <ErrorState
            titulo="Não foi possível calcular a sua liquidez"
            descricao={`${capitalizar(comparacao.error.message)}. Nada do que você preencheu foi perdido.`}
            onTentarDeNovo={() => void comparacao.refetch()}
            className="items-start py-4 text-left"
          />
        ) : itens ? (
          <ul className="divide-y divide-border border-t border-border">
            {ITENS.flatMap(([codigo, rotulo]) => {
              const item = itens.find((i) => i.codigo === codigo);
              return item
                ? [<ItemDaLiquidez key={codigo} item={item} rotulo={rotulo} />]
                : [];
            })}
          </ul>
        ) : (
          <div role="status">
            <span className="sr-only">Calculando a sua liquidez</span>
            <Skeleton className="h-64 w-full" />
          </div>
        )}
      </section>

      <section aria-labelledby="titulo-regua" className="grid gap-6">
        <h2 id="titulo-regua" className={TITULO_H2}>
          A régua brasileira
        </h2>
        {regua.error ? (
          <ErrorState
            titulo="Não foi possível carregar a régua"
            descricao={`${capitalizar(regua.error.message)}.`}
            onTentarDeNovo={() => void regua.refetch()}
            className="items-start text-left"
          />
        ) : marcos ? (
          <>
            <ReguaLiquidez
              titulo="Quanto os brasileiros têm em aplicações, em reais"
              subtitulo="Média de aplicações por declarante, por faixa de renda, e o piso do segmento Private · escala logarítmica"
              marcos={marcos}
              nota={
                <span className="grid gap-1">
                  <span>
                    Escala logarítmica: cada passo é 10 vezes o anterior.
                  </span>
                  <span>{NOTA_DOS_MARCOS}</span>
                </span>
              }
            />
            <ul className="grid max-w-4xl gap-x-10 gap-y-5 sm:grid-cols-3">
              {fatos.map((f) => (
                <li
                  key={f.codigo}
                  className="border-t border-border pt-3 text-base leading-snug text-foreground-soft"
                >
                  <span className="font-display text-3xl font-medium tabular-nums text-foreground sm:text-4xl">
                    {f.destaque}
                  </span>{" "}
                  {f.texto}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <Skeleton className="h-56 w-full max-w-4xl" />
        )}
      </section>

      {regua.error ? null : (
        <SecaoEua
          eua={dados?.eua}
          item={itens?.find((i) => i.codigo === "eua_ativos_financeiros")}
          fonte={fonteEua}
        />
      )}

      {regua.error ? null : (
        <SecaoCentis
          financeiros={dados?.brasil.financeiros_por_centil_de_renda}
          centilUsuario={
            semPerfil || semInvestimentos ? null : centilDoUsuario(itens)
          }
          fonte={fonteCentis}
        />
      )}

      <section
        aria-labelledby="titulo-lacunas"
        className="grid max-w-3xl gap-5"
      >
        <h2 id="titulo-lacunas" className={TITULO_H2}>
          O que esta régua não mostra
        </h2>
        {dados ? (
          <div className="grid gap-4 text-base leading-relaxed text-foreground-soft">
            {dados.lacunas.map((l, i) => (
              <p
                key={l.codigo}
                className={i > 0 ? "border-t border-border pt-4" : undefined}
              >
                <strong className="font-semibold text-foreground">
                  {tituloDaLacuna(l.codigo)}.
                </strong>{" "}
                {l.texto}
              </p>
            ))}
            {comparacao.data?.avisos.length ? (
              <div className="grid gap-2 border-t border-border pt-4">
                {comparacao.data.avisos.map((a) => (
                  <InlineNotice key={a} className="text-xs">
                    {a}
                  </InlineNotice>
                ))}
              </div>
            ) : null}
            <ul className="grid gap-1 border-t border-border pt-3 text-sm text-muted-foreground">
              {[...fontes.values()].map((f) => (
                <li
                  key={f.dataset_id}
                  className="flex flex-wrap items-center gap-x-3"
                >
                  <span>{f.fonte}.</span>
                  <SourcePopover fonte={f} />
                </li>
              ))}
            </ul>
          </div>
        ) : regua.error ? null : (
          <Skeleton className="h-64 w-full" />
        )}
      </section>
    </section>
  );
}
