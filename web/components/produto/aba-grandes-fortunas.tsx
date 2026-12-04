"use client";

import { ChevronDown, ChevronUp, UserRound } from "lucide-react";
import * as React from "react";

import { RankingBars } from "@/components/charts/ranking-bars";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, InlineNotice } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/skeleton";
import { SourcePopover, type Fonte } from "@/components/ui/source-popover";
import { useComparacaoFortunas, useGrandesFortunas } from "@/lib/api/hooks";
import type { components } from "@/lib/api/schema";
import type { ItemRanking } from "@/lib/charts/dados";
import {
  formatarBilhoesUsd,
  formatarInteiro,
  formatarMoedaCompacta,
  formatarPorcentagem,
} from "@/lib/format";
import { perfilParaApi } from "@/lib/state/perfil";
import { useDebounced, usePerfil } from "@/lib/state/perfil-contexto";

type S = components["schemas"];

const TITULO_H2 =
  "border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl";

/** Quantos brasileiros aparecem antes de "Ver todos". */
const VISIVEIS = 10;

/** O que cada comparação diz, em poucas palavras (o texto longo é a `explicacao` da API). */
const ROTULO_ITEM: Record<string, string> = {
  patrimonio_vs_menor_brasil: "Diante do último bilionário do Brasil",
  patrimonio_vs_maior_brasil: "Diante do maior bilionário do Brasil",
  patrimonio_vs_maior_mundo: "Diante do maior bilionário do mundo",
  anos_de_renda_para_1bi: "Anos de renda para US$ 1 bilhão",
  anos_de_renda_para_maior_brasil: "Anos de renda para igualar o maior do Brasil",
  distancia_para_o_corte: "Distância até a lista",
};

/** Países como a Forbes os escreve (em inglês) → português; o que não está aqui fica como veio. */
const PAISES: Record<string, string> = {
  "United States": "Estados Unidos",
  France: "França",
  Spain: "Espanha",
  India: "Índia",
  China: "China",
  Germany: "Alemanha",
  Mexico: "México",
  Canada: "Canadá",
  Brazil: "Brasil",
  Switzerland: "Suíça",
  Italy: "Itália",
  Russia: "Rússia",
  "United Kingdom": "Reino Unido",
  Japan: "Japão",
  Singapore: "Singapura",
  "Hong Kong": "Hong Kong",
};

function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** "2026-03-10" → "10 de março de 2026" (sem fuso: a data é um dia, não um instante). */
function dataPorExtenso(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** O número grande de um item: "7.979×", "77.576 anos", "R$ 5,6 bi". Só os números que a API devolveu. */
export function numeroDoItem(item: S["ItemComparacao"]): string | null {
  if (!item.disponivel || item.valor === null) return null;
  if (item.unidade === "vezes") return `${formatarInteiro(item.valor)}×`;
  if (item.unidade === "anos") {
    const n = formatarInteiro(item.valor);
    return n === "1" ? "1 ano" : `${n} anos`;
  }
  if (item.unidade === "R$") return formatarMoedaCompacta(item.valor, "BRL");
  return formatarInteiro(item.valor);
}

/** O patrimônio líquido do usuário em US$: a referência de um item "vezes" dividida pelo múltiplo que a API calculou. */
function liquidoEmUsd(itens: readonly S["ItemComparacao"][]): number | null {
  for (const i of itens) {
    if (
      i.disponivel &&
      i.unidade === "vezes" &&
      i.valor !== null &&
      i.valor > 0 &&
      i.referencia
    ) {
      return i.referencia.patrimonio_usd / i.valor;
    }
  }
  return null;
}

function fonteDaLista(f: S["FonteGrandesFortunas"]): Fonte {
  return {
    dataset_id: f.id,
    ano_ref: f.ano,
    fonte: f.titulo,
    url: f.url,
    localizacao: `Lista completa obtida em ${f.acesso}`,
  };
}

function TabelaPessoas({
  legenda,
  pessoas,
  mostrarPais,
}: {
  legenda: string;
  pessoas: readonly S["Bilionario"][];
  mostrarPais?: boolean;
}) {
  return (
    <table className="w-full border-collapse text-left text-sm">
      <caption className="sr-only">{legenda}</caption>
      <thead>
        <tr className="border-b border-border text-xs text-muted-foreground">
          <th scope="col" className="py-2 pr-3 text-right font-medium">
            <span aria-hidden="true" className="sm:hidden">
              Pos.
            </span>
            <span className="sr-only sm:not-sr-only">Posição no mundo</span>
          </th>
          <th scope="col" className="px-3 py-2 font-medium">
            Nome
          </th>
          <th scope="col" className="px-3 py-2 text-right font-medium">
            US$ bi
            <span className="sr-only"> (patrimônio estimado)</span>
          </th>
          {mostrarPais ? (
            <th scope="col" className="hidden px-3 py-2 font-medium sm:table-cell">
              País
            </th>
          ) : null}
          <th scope="col" className="py-2 pl-3 font-medium">
            Origem da fortuna
          </th>
        </tr>
      </thead>
      <tbody>
        {pessoas.map((p) => (
          <tr key={`${p.rank}-${p.nome}`} className="border-b border-border/60 align-top">
            <td className="py-2 pr-3 text-right tabular-nums text-foreground-soft">
              {formatarInteiro(p.rank)}
            </td>
            <th scope="row" className="px-3 py-2 font-medium text-foreground">
              {p.nome}
              {mostrarPais ? (
                <span className="block text-xs font-normal text-muted-foreground sm:hidden">
                  {PAISES[p.pais] ?? p.pais}
                </span>
              ) : null}
            </th>
            <td className="px-3 py-2 text-right tabular-nums text-foreground">
              {formatarBilhoesUsd(p.patrimonio_usd, { semSimbolo: true })}
            </td>
            {mostrarPais ? (
              <td className="hidden px-3 py-2 text-foreground-soft sm:table-cell">
                {PAISES[p.pais] ?? p.pais}
              </td>
            ) : null}
            <td className="py-2 pl-3 text-foreground-soft">{p.origem_da_fortuna}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ItemDaAbertura({ item }: { item: S["ItemComparacao"] }) {
  const rotulo = ROTULO_ITEM[item.codigo] ?? item.codigo;
  const numero = numeroDoItem(item);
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
      <p className="max-w-prose text-base leading-relaxed text-foreground-soft">
        {item.explicacao}
      </p>
    </li>
  );
}

export function AbaGrandesFortunas() {
  const { perfil, hidratado } = usePerfil();
  const corpoPerfil = useDebounced(
    React.useMemo(() => perfilParaApi(perfil), [perfil]),
    400,
  );
  const lista = useGrandesFortunas();
  const comparacao = useComparacaoFortunas(hidratado ? corpoPerfil : {});
  const [todos, setTodos] = React.useState(false);

  const semPerfil = hidratado && Object.keys(corpoPerfil).length === 0;
  const dados = lista.data;
  const itens = comparacao.data?.itens;
  const liquidoUsd = itens ? liquidoEmUsd(itens) : null;
  const maiorMundo = dados?.mundo.top[0];
  const maiorBrasil = dados?.brasil.top[0];

  const barras: ItemRanking[] | undefined = dados
    ? [
        ...(maiorMundo
          ? [
              {
                codigo: "maior-mundo",
                rotulo: "Maior do mundo",
                nome: `Maior do mundo (${maiorMundo.nome})`,
                valor: maiorMundo.patrimonio_usd,
                destaque: false,
              },
            ]
          : []),
        ...(maiorBrasil
          ? [
              {
                codigo: "maior-brasil",
                rotulo: "Maior do Brasil",
                nome: `Maior do Brasil (${maiorBrasil.nome})`,
                valor: maiorBrasil.patrimonio_usd,
                destaque: false,
              },
            ]
          : []),
        {
          codigo: "corte",
          rotulo: "Corte da lista",
          nome: "Corte da lista (o menor patrimônio listado)",
          valor: dados.mundo.corte_minimo_usd,
          destaque: false,
        },
        ...(liquidoUsd !== null
          ? [
              {
                codigo: "voce",
                rotulo: "Você",
                nome: "Você (patrimônio líquido convertido em US$)",
                valor: liquidoUsd,
                destaque: true,
              },
            ]
          : []),
      ]
    : undefined;

  const vezesMaiorMundo = itens?.find(
    (i) => i.codigo === "patrimonio_vs_maior_mundo" && i.disponivel,
  )?.valor;
  const tituloGrafico =
    vezesMaiorMundo != null
      ? `O maior patrimônio do mundo equivale a ${formatarInteiro(vezesMaiorMundo)} vezes o seu`
      : maiorMundo && dados
        ? `O maior patrimônio do mundo equivale a ${formatarInteiro(maiorMundo.patrimonio_usd / dados.mundo.corte_minimo_usd)} vezes o corte da lista de bilionários`
        : "O maior patrimônio do mundo e o corte da lista de bilionários";

  const fonte = dados ? fonteDaLista(dados.fonte) : null;
  const avisos = [
    ...new Set([
      ...(dados?.avisos ?? []),
      ...(comparacao.data?.avisos ?? []),
      ...(itens ?? []).flatMap((i) => i.avisos),
    ]),
  ];
  const conversao = comparacao.data?.conversao;
  const brasileiros = dados?.brasil.top ?? [];
  const visiveis = todos ? brasileiros : brasileiros.slice(0, VISIVEIS);

  return (
    <section aria-labelledby="titulo-aba" className="grid gap-12">
      <section aria-labelledby="titulo-voce" className="grid max-w-5xl gap-4">
        <h2 id="titulo-voce" className={TITULO_H2}>
          Você e as grandes fortunas
        </h2>
        {semPerfil ? (
          <EmptyState
            icone={<UserRound />}
            titulo="Preencha o perfil para se comparar às grandes fortunas"
            descricao="Com os seus bens e dívidas, e com a sua renda pessoal, a calculadora mostra quantas vezes as maiores fortunas do Brasil e do mundo superam o seu patrimônio, e quantos anos de renda levariam para chegar lá. A lista e os bilionários estão logo abaixo."
            className="items-start py-4 text-left"
          />
        ) : comparacao.error ? (
          <ErrorState
            titulo="Não foi possível calcular as comparações"
            descricao={`${capitalizar(comparacao.error.message)}. Nada do que você preencheu foi perdido.`}
            onTentarDeNovo={() => void comparacao.refetch()}
            className="items-start py-4 text-left"
          />
        ) : itens ? (
          <ul className="divide-y divide-border border-t border-border">
            {itens.map((item) => (
              <ItemDaAbertura key={item.codigo} item={item} />
            ))}
          </ul>
        ) : (
          <div role="status">
            <span className="sr-only">Calculando as comparações</span>
            <Skeleton className="h-64 w-full" />
          </div>
        )}
      </section>

      {lista.error ? (
        <ErrorState
          titulo="Não foi possível carregar a lista de grandes fortunas"
          descricao={`${capitalizar(lista.error.message)}.`}
          onTentarDeNovo={() => void lista.refetch()}
          className="items-start text-left"
        />
      ) : null}

      <RankingBars
        titulo={tituloGrafico}
        subtitulo={
          dados
            ? `Patrimônio em US$, em escala logarítmica · lista da Forbes de ${dados.fonte.ano}, na data de corte de ${dataPorExtenso(dados.data_corte)}`
            : undefined
        }
        estado={lista.error ? "erro" : barras ? "pronto" : "carregando"}
        textoVazio={{ titulo: "Sem dados da lista" }}
        onTentarDeNovo={() => void lista.refetch()}
        itens={barras}
        moeda="USD"
        rotuloValor="Patrimônio (US$)"
        formatar={(v) => formatarMoedaCompacta(v, "USD")}
        rotuloDestaque="Você"
        escala="log"
        nota={
          <span className="flex flex-wrap items-center gap-x-2">
            Escala logarítmica: cada passo é 10 vezes o anterior, então o
            comprimento das barras não é proporcional ao valor.
            {fonte ? <SourcePopover fonte={fonte} /> : null}
          </span>
        }
        className="max-w-4xl"
      />

      <section aria-labelledby="titulo-brasil" className="grid gap-5">
        <h2 id="titulo-brasil" className={TITULO_H2}>
          Bilionários do Brasil
        </h2>
        {dados ? (
          <>
            <dl className="grid max-w-4xl gap-x-10 gap-y-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-muted-foreground">
                  Brasileiros na lista
                </dt>
                <dd className="font-display text-3xl font-medium tabular-nums text-foreground sm:text-4xl">
                  {formatarInteiro(dados.brasil.total_pessoas)}
                </dd>
                <dd className="mt-1 text-sm text-foreground-soft">
                  de {formatarInteiro(dados.mundo.total_pessoas)} pessoas no
                  mundo (
                  {formatarPorcentagem(
                    (dados.brasil.total_pessoas / dados.mundo.total_pessoas) *
                      100,
                    1,
                  )}
                  ).
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">
                  Patrimônio somado, estimado
                </dt>
                <dd className="font-display text-3xl font-medium tabular-nums text-foreground sm:text-4xl">
                  {formatarBilhoesUsd(dados.brasil.patrimonio_total_usd)}
                </dd>
                <dd className="mt-1 text-sm text-foreground-soft">
                  contra {formatarBilhoesUsd(dados.mundo.patrimonio_total_usd)}{" "}
                  no mundo todo.
                </dd>
              </div>
            </dl>
            <div className="max-w-4xl">
              <TabelaPessoas
                legenda={`Bilionários brasileiros da lista da Forbes, do maior para o menor patrimônio (${visiveis.length} de ${brasileiros.length})`}
                pessoas={visiveis}
              />
              {brasileiros.length > VISIVEIS ? (
                <Button
                  variant="outline"
                  className="mt-4"
                  aria-expanded={todos}
                  onClick={() => setTodos((v) => !v)}
                >
                  {todos ? (
                    <ChevronUp aria-hidden="true" />
                  ) : (
                    <ChevronDown aria-hidden="true" />
                  )}
                  {todos
                    ? `Mostrar só os ${VISIVEIS} primeiros`
                    : `Ver todos os ${brasileiros.length}`}
                </Button>
              ) : null}
              <p
                className="mt-3 text-xs text-muted-foreground"
              >
                Nomes e origem da fortuna como a Forbes os publica, em inglês.
                A posição é a do mundo; patrimônios iguais dividem a posição.
              </p>
            </div>
          </>
        ) : lista.error ? null : (
          <Skeleton className="h-80 w-full max-w-4xl" />
        )}
      </section>

      <section aria-labelledby="titulo-mundo" className="grid gap-5">
        <h2 id="titulo-mundo" className={TITULO_H2}>
          Os dez maiores do mundo
        </h2>
        {dados ? (
          <div className="max-w-4xl">
            <TabelaPessoas
              legenda="Os dez maiores patrimônios da lista da Forbes"
              pessoas={dados.mundo.top}
              mostrarPais
            />
          </div>
        ) : lista.error ? null : (
          <Skeleton className="h-64 w-full max-w-4xl" />
        )}
      </section>

      <section aria-labelledby="titulo-notas" className="grid max-w-3xl gap-5">
        <h2 id="titulo-notas" className={TITULO_H2}>
          O que esta lista é e o que não é
        </h2>
        {dados ? (
          <div className="grid gap-4 text-base leading-relaxed text-foreground-soft">
            <p>
              <strong className="font-semibold text-foreground">
                O patrimônio é estimado, não declarado.
              </strong>{" "}
              Os valores são cálculos da revista Forbes sobre participações em
              empresas, imóveis e outros ativos, na data de corte de{" "}
              {dataPorExtenso(dados.data_corte)}. Nenhum deles vem de
              declaração à Receita nem a qualquer fisco.
            </p>
            <p className="border-t border-border pt-4">
              <strong className="font-semibold text-foreground">
                Só entra quem passa de US$ 1 bilhão.
              </strong>{" "}
              A lista reúne as pessoas que a revista identificou com mais de US$
              1 bilhão ({formatarInteiro(dados.mundo.total_pessoas)} no mundo,{" "}
              {formatarInteiro(dados.brasil.total_pessoas)} com nacionalidade
              brasileira). Quem não aparece pode ter patrimônio igual ou maior.
            </p>
            <p className="border-t border-border pt-4">
              <strong className="font-semibold text-foreground">
                Conversão para o seu patrimônio.
              </strong>{" "}
              {conversao
                ? `O seu patrimônio líquido, em reais, é convertido em dólares a R$ ${conversao.taxa.toLocaleString("pt-BR", { maximumFractionDigits: 4 })} por US$ (${conversao.data}). Fonte do câmbio: ${conversao.fonte}.`
                : "Quando você preenche o perfil, o seu patrimônio líquido em reais é convertido em dólares; a taxa, o período e a fonte do câmbio aparecem aqui."}
            </p>
            <p className="border-t border-border pt-4">
              <strong className="font-semibold text-foreground">
                Aqui não há percentil:
              </strong>{" "}
              a lista não é uma distribuição, e a sua
              posição entre declarantes e residentes está nas outras abas.
            </p>
            {avisos.length ? (
              <div className="grid gap-2 border-t border-border pt-4">
                {avisos.map((a) => (
                  <InlineNotice key={a} className="text-xs">
                    {a}
                  </InlineNotice>
                ))}
              </div>
            ) : null}
            <div className="flex flex-wrap items-center gap-x-3 border-t border-border pt-3 text-sm text-muted-foreground">
              <span>
                {dados.fonte.titulo}, obtida em {dataPorExtenso(dados.fonte.acesso)}.
              </span>
              {fonte ? <SourcePopover fonte={fonte} /> : null}
            </div>
          </div>
        ) : lista.error ? null : (
          <Skeleton className="h-64 w-full" />
        )}
      </section>
    </section>
  );
}
