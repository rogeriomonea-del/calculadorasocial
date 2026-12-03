"use client";

import * as React from "react";

import {
  ResultCard,
  type EstadoResultado,
} from "@/components/cards/result-card";
import { InlineNotice, type MotivoAviso } from "@/components/ui/feedback";
import { SourcePopover, type Fonte } from "@/components/ui/source-popover";
import type { components } from "@/lib/api/client";
import { useMetadados } from "@/lib/api/hooks";
import {
  formatarValor,
  fraseContagem,
  frasePosicao,
  type CamadaComResultados,
  type Frase,
  type Item,
} from "@/lib/resumos";
import type { ModoExibicao } from "@/lib/state/filtros";
import {
  NOME_CAMPO,
  type CampoPerfil,
  type PerfilApi,
} from "@/lib/state/perfil";
import { cn } from "@/lib/utils";

type S = components["schemas"];

/**
 * Grade de duas colunas de resultados: sem caixas, as colunas se separam por um fio vertical fino
 * (os fios horizontais vêm do topo de cada resultado).
 */
export const GRADE_2COL =
  "grid gap-y-10 md:grid-cols-2 md:[&>*:nth-child(odd)]:pr-8 md:[&>*:nth-child(even)]:border-l md:[&>*:nth-child(even)]:border-border md:[&>*:nth-child(even)]:pl-8";

/** Motivo da API ("preencha X para ver isto") como frase: inicial maiúscula e ponto final. */
export function comoFrase(texto: string): string {
  const t = texto.charAt(0).toUpperCase() + texto.slice(1);
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

/**
 * A fonte de um número como a API a devolve, mais o órgão e o título do documento vindos de
 * /metadados/fontes. Se o catálogo falhar, o botão "Fonte" segue com o que veio no resultado e diz
 * isso dentro do popover (o resultado está completo: não é um alerta da página).
 */
export function useFontes() {
  const catalogo = useMetadados("fontes");
  const porId = React.useMemo(
    () => new Map((catalogo.data ?? []).map((f) => [f.dataset_id, f])),
    [catalogo.data],
  );
  const semCatalogo = catalogo.isError;
  const fonteDe = React.useCallback(
    (fonte: S["Fonte"]): Fonte => {
      const doc =
        porId
          .get(fonte.dataset_id)
          ?.documentos.find((d) => d.url === fonte.url) ??
        porId.get(fonte.dataset_id)?.documentos[0];
      if (doc)
        return {
          ...fonte,
          documento: { orgao: doc.orgao, documento: doc.documento },
        };
      return semCatalogo ? { ...fonte, semCatalogo: true } : fonte;
    },
    [porId, semCatalogo],
  );
  return { fonteDe };
}

/** O estado do cartão a partir do resultado da API: nunca inventa o número que a fonte não tem. */
export function estadoDoItem(
  camada: CamadaComResultados,
  item: Item | undefined,
): EstadoResultado {
  if (!camada.disponivel)
    return {
      tipo: "indisponivel",
      motivo: comoFrase(camada.motivo ?? "indisponível"),
    };
  if (!item)
    return {
      tipo: "indisponivel",
      motivo: "A calculadora não recebeu resultado para esta camada.",
    };
  const r = item.resultado;
  if (!r.disponivel)
    return {
      tipo: "indisponivel",
      motivo: comoFrase(r.motivo ?? "indisponível"),
    };
  const [inicio, fim] = r.faixa ?? [r.percentil ?? 0, r.percentil ?? 0];
  if (r.cauda_aberta) return { tipo: "cauda", acimaDe: inicio };
  if (r.cauda_inferior) return { tipo: "faixa", de: 0, ate: fim };
  if (r.percentil === null)
    return {
      tipo: "indisponivel",
      motivo: "Valor de referência, não é percentil.",
    };
  if (inicio !== fim) return { tipo: "faixa", de: inicio, ate: fim };
  return { tipo: "normal", percentil: r.percentil };
}

function motivoDoAviso(texto: string): MotivoAviso {
  if (/^dado de \d{4}/i.test(texto)) return "dado-antigo";
  if (/convers|PPC|câmbio/i.test(texto)) return "conversao";
  if (/cauda|último limiar/i.test(texto)) return "cauda";
  return "geral";
}

/** Avisos da camada e do resultado, cada um com o ícone do seu motivo, junto do número. */
export function Avisos({
  avisos,
  extra,
}: {
  avisos: readonly string[];
  extra?: React.ReactNode;
}) {
  const unicos = [...new Set(avisos)];
  if (!unicos.length && !extra) return null;
  return (
    <>
      {unicos.map((a) => (
        <InlineNotice key={a} motivo={motivoDoAviso(a)} className="text-xs">
          {comoFrase(a)}
        </InlineNotice>
      ))}
      {extra}
    </>
  );
}

/** Aviso de cauda aberta junto do resultado (a fonte não detalha acima do último limiar). */
function avisoCauda(item: Item | undefined): React.ReactNode {
  if (!item?.resultado.cauda_aberta) return null;
  return (
    <InlineNotice motivo="cauda" className="text-xs">
      Acima do último limiar publicado a fonte não detalha a posição: o número é
      o limite, não o seu percentil exato.
    </InlineNotice>
  );
}

/** Os outros recortes da mesma camada (UF, outra medida), numa linha cada: "São Paulo · P74,74". */
function OutrosRecortes({
  camada,
  itens,
  modo,
}: {
  camada: CamadaComResultados;
  itens: readonly Item[];
  modo: ModoExibicao;
}) {
  if (!itens.length) return null;
  return (
    // spans, e não lista: a frase do cartão é um <p>
    <span className="mt-3 grid gap-1.5 text-sm text-foreground-soft">
      {itens.map((item) => (
        <span key={item.rotulo} className="block">
          {frasePosicao(camada, item, modo).texto}
        </span>
      ))}
    </span>
  );
}

/**
 * Os detalhes da posição, separados em contagem e analogias. No modo "Acima de N" a frase principal
 * já diz quantas pessoas ficam abaixo (quando a fonte publica o total), então a contagem não se repete.
 */
export function detalhesDaPosicao(
  camada: CamadaComResultados,
  item: Item,
  modo: ModoExibicao,
): { contagem: string | null; analogias: string[] } {
  const detalhes = frasePosicao(camada, item, modo).detalhes ?? [];
  const contagemTexto = fraseContagem(camada, item);
  let contagem = detalhes.find((d) => d === contagemTexto) ?? null;
  if (modo === "acima" && item.populacao?.abaixo != null) contagem = null;
  return { contagem, analogias: detalhes.filter((d) => d !== contagemTexto) };
}

/** Contagem como parágrafo de apoio; analogias do topo numa lista editorial com fios finos. */
export function DetalhesPosicao({
  contagem,
  analogias,
  className,
}: {
  contagem: string | null;
  analogias: readonly string[];
  className?: string;
}) {
  if (!contagem && !analogias.length) return null;
  return (
    <div className={cn("mt-4 grid max-w-prose gap-4", className)}>
      {contagem ? (
        <p className="text-base leading-relaxed text-foreground-soft">
          {contagem}
        </p>
      ) : null}
      {analogias.length ? (
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Para ter a dimensão
          </p>
          <ul className="mt-1 divide-y divide-border border-t border-border">
            {analogias.map((a) => (
              <li
                key={a}
                className="py-2.5 text-base leading-relaxed text-foreground-soft"
              >
                {a}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Um resultado por camada: o primeiro item (o recorte principal) dá o número; os demais recortes
 * da camada vêm em frases abaixo. Universo, ano e fonte vão junto.
 */
export function CartaoCamada({
  camada,
  modo,
  fonteDe,
  titulo,
  itemPrincipal,
  mostrarOutros = true,
  destaque = false,
  atualizando = false,
  className,
}: {
  camada: CamadaComResultados;
  modo: ModoExibicao;
  fonteDe: (f: S["Fonte"]) => Fonte;
  titulo?: string;
  itemPrincipal?: Item;
  mostrarOutros?: boolean;
  /** O resultado principal da aba (HeroCard): o único cartão, com a régua de posição. */
  destaque?: boolean;
  /** Resultado anterior à espera do novo pedido (ver ResultCard). */
  atualizando?: boolean;
  className?: string;
}) {
  const item = itemPrincipal ?? camada.resultados[0];
  const estado = estadoDoItem(camada, item);
  const outros = mostrarOutros
    ? camada.resultados.filter((i) => i !== item && i.resultado.disponivel)
    : [];
  const frase =
    item && estado.tipo !== "indisponivel"
      ? frasePosicao(camada, item, modo).texto
      : undefined;
  const det = item && frase ? detalhesDaPosicao(camada, item, modo) : undefined;
  return (
    <ResultCard
      titulo={titulo ?? camada.titulo}
      frase={frase}
      apoio={
        frase ? (
          <OutrosRecortes camada={camada} itens={outros} modo={modo} />
        ) : undefined
      }
      detalhes={det ? <DetalhesPosicao {...det} /> : undefined}
      universo={item ? `${camada.universo} · ${item.rotulo}` : camada.universo}
      ano={item?.ano ?? null}
      fonte={item?.fonte ? fonteDe(item.fonte) : undefined}
      estado={estado}
      avisos={
        <Avisos
          avisos={[...camada.avisos, ...(item?.resultado.avisos ?? [])]}
          extra={avisoCauda(item)}
        />
      }
      destaque={destaque}
      atualizando={atualizando}
      className={className}
    />
  );
}

/**
 * Valores de referência (benchmarks): médias e medianas publicadas pela fonte, sem percentil. Ficam
 * num bloco próprio, rotulados como referência, para não se passarem por uma posição do perfil.
 */
export function BlocoReferencia({
  camada,
  fonteDe,
  className,
}: {
  camada: CamadaComResultados;
  fonteDe: (f: S["Fonte"]) => Fonte;
  className?: string;
}) {
  const itens = camada.disponivel
    ? camada.resultados.filter((i) => i.resultado.disponivel)
    : [];
  return (
    <article
      aria-label={camada.titulo}
      className={cn("flex flex-col border-t border-border pt-4", className)}
    >
      <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
        {camada.titulo}
      </h3>
      <InlineNotice className="mt-2 text-xs">
        Valores de referência publicados pela fonte, não são percentis nem
        posições suas.
      </InlineNotice>
      {itens.length ? (
        <ul className="mt-3 grid gap-3">
          {itens.map((item) => (
            <li
              key={item.rotulo}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1"
            >
              <span className="text-sm text-foreground-soft">
                {item.rotulo}
              </span>
              {item.fonte ? (
                <SourcePopover
                  fonte={fonteDe(item.fonte)}
                  className="-mr-2 -mt-1"
                />
              ) : (
                <span />
              )}
              <span className="font-display text-xl font-medium tabular-nums text-foreground">
                {item.valor_usado === null
                  ? "—"
                  : formatarValor(item.valor_usado, item.moeda)}
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {item.ano}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-foreground-soft">
          {comoFrase(camada.motivo ?? "indisponível")}
        </p>
      )}
      <dl className="mt-5 text-xs text-muted-foreground">
        <dt className="sr-only">Universo</dt>
        <dd className="text-foreground-soft">{camada.universo}</dd>
      </dl>
    </article>
  );
}

/** Resumo textual: uma frase por linha, cada uma com os seus avisos logo abaixo. */
export function TextoResumo({
  frases,
  className,
}: {
  frases: readonly Frase[];
  className?: string;
}) {
  return (
    <section
      aria-labelledby="titulo-resumo-texto"
      className={cn("max-w-prose", className)}
    >
      <h2
        id="titulo-resumo-texto"
        className="border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl"
      >
        Em resumo
      </h2>
      <ul className="mt-3 grid gap-3 text-base leading-relaxed text-foreground-soft">
        {frases.map((f) => (
          <li key={f.texto} className="grid gap-2">
            <span>{f.texto}</span>
            <Avisos avisos={f.avisos} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Explicação do modo "acima de N pessoas": de onde vem o tamanho de cada universo e quando não há conta. */
export function AvisoModoAcima({ modo }: { modo: ModoExibicao }) {
  if (modo !== "acima") return null;
  return (
    <InlineNotice titulo="Como contamos as pessoas">
      O total de cada universo vem da fonte: população expandida da PNAD
      Contínua, declarantes da Receita, famílias do SCF ou população do Banco
      Mundial. Quantos ficam abaixo de você é o percentil vezes esse total,
      calculado pela API. Onde a fonte não publica o total, ou acima do último
      limiar publicado, o resultado diz isso e segue em percentil.
    </InlineNotice>
  );
}

/**
 * O que falta no perfil para uma camada, pelas entradas que a própria API declara em
 * /metadados/camadas: "Preencha renda familiar mensal e pessoas na família para ver isto." ou null.
 */
export function useFaltaNoPerfil(
  camada: string | null,
  perfil: PerfilApi,
): string | null {
  const meta = useMetadados("camadas");
  const entradas = meta.data?.find((c) => c.id === camada)?.entradas ?? [];
  const faltando = entradas.filter(
    (e) =>
      perfil[e as keyof PerfilApi] === undefined ||
      perfil[e as keyof PerfilApi] === null,
  );
  if (!faltando.length) return null;
  const nomes = faltando.map((e) => NOME_CAMPO[e as CampoPerfil] ?? e);
  const lista =
    nomes.length > 1
      ? `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`
      : nomes[0];
  return `Preencha ${lista} para ver isto.`;
}
