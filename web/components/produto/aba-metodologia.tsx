"use client";

import { ArrowUpRight } from "lucide-react";
import * as React from "react";

import { ANEL_FOCO } from "@/components/ui/estilos";
import { ErrorState } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/skeleton";
import { useMetadados } from "@/lib/api/hooks";
import { dataDoRelease, faixasDeAnos, resumoMetodologia } from "@/lib/resumos";
import { cn } from "@/lib/utils";

import { TextoResumo } from "./resultados";

const REGRAS: { titulo: string; texto: string }[] = [
  {
    titulo: "Universos separados",
    texto:
      "Cada resultado diz com quem você está sendo comparado: residentes no Brasil, declarantes de Imposto de Renda, famílias americanas ou a população mundial. Uma distribuição nunca responde pela outra, e os percentis de universos diferentes não se somam nem formam média.",
  },
  {
    titulo: "Só o limite de cada faixa posiciona",
    texto:
      "A posição vem sempre dos limites publicados (o valor a partir do qual alguém está no percentil seguinte). Médias e medianas de faixa servem para conferir e para os resumos; somas e participações, só para a curva de Lorenz.",
  },
  {
    titulo: "Interpolação entre limites",
    texto:
      "Entre dois limites publicados, a posição é estimada por uma interpolação que nunca inverte a ordem e trabalha no logaritmo do valor (a renda cresce em proporção, não em linha reta). Abaixo do primeiro limite, a interpolação parte de zero.",
  },
  {
    titulo: "Cauda aberta",
    texto:
      "Acima do último limite publicado (por exemplo, P99), a fonte não diz mais nada. A calculadora mostra “acima de P99” e não extrapola um número que a fonte não tem.",
  },
  {
    titulo: "Platô",
    texto:
      "Quando vários limites seguidos têm o mesmo valor (muita gente com a mesma renda, como um salário mínimo), não há como dizer em qual deles você está: o resultado é a faixa inteira, “do P20 ao P30”.",
  },
  {
    titulo: "Sem percentil condicional inventado",
    texto:
      "Posição por idade, sexo e UF ao mesmo tempo só aparece quando a fonte tem os dados cruzados. Sem eles, a camada fica indisponível e diz por quê; nunca se multiplicam distribuições separadas.",
  },
  {
    titulo: "Moeda e tempo",
    texto:
      "A renda que você digita é de hoje. Para comparar com um ano passado, ela é deflacionada pelo IPCA até a média daquele ano. Para os EUA há duas conversões: pela paridade do poder de compra (PPC, o padrão, que compara o que o dinheiro compra em cada país) ou pelo câmbio de mercado (quantos dólares o real compra hoje); a conversão usada aparece junto do resultado. Para o mundo, os valores estão em dólares PPC de 2021 por pessoa por dia.",
  },
  {
    titulo: "Valores de referência não são percentis",
    texto:
      "Médias e medianas publicadas por idade e sexo (benchmarks) aparecem como referência, para comparar ordens de grandeza. Elas não dizem em que percentil você está.",
  },
];

const CORRECOES: string[] = [
  "Os centis da Receita Federal não usam um conceito único de renda: são 11 rankings (RTB e RB1 a RB10), um por tabela.",
  "As tabelas de centis têm 60 colunas e 120 linhas; as linhas 100, 110 e 120 repetem o grupo agregado e nunca servem de limite.",
  "Nas tabelas de bens, as somas estão em milhões de reais e os limites em reais; a linha “centil 0” reúne quem declarou bens zerados.",
  "A tabela 7438 do IBGE (SIDRA) está a preços médios de cada ano, não a preços constantes; por isso a sua renda é deflacionada ano a ano.",
  "Uma conversão de percentil de declarante para percentil da população, sem fonte, foi removida; comparações PNAD × IRPF sem documento primário foram excluídas.",
  "Limites de obrigatoriedade da declaração de IR não verificados não são usados.",
  "O IPCA vem do número-índice do Banco Central (SGS 433), não da composição de taxas mensais, que difere por arredondamento.",
  "Médias de patrimônio por idade do SCF 2025 (35–44 e 75+) foram conferidas no relatório do Federal Reserve e adicionadas.",
  "Dados extraídos de PDFs sem conferência na fonte primária (PPC, PTAX, salário mínimo e outros) ficam fora do release até serem verificados.",
];

function Secao({
  id,
  titulo,
  children,
  className,
}: {
  id: string;
  titulo: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn("grid min-w-0 gap-4", className)}
    >
      <h2
        id={id}
        className="border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl"
      >
        {titulo}
      </h2>
      {children}
    </section>
  );
}

function BlocoRelease() {
  const release = useMetadados("release");
  if (release.error) {
    return (
      <ErrorState
        titulo="Não foi possível carregar a versão do release"
        descricao={`A rota de metadados do release falhou (${release.error.message}). As fontes abaixo seguem valendo.`}
        onTentarDeNovo={() => void release.refetch()}
        tentando={release.isFetching}
      />
    );
  }
  if (!release.data)
    return (
      <Skeleton
        role="status"
        aria-label="Carregando a versão do release"
        className="h-24 w-full max-w-xl"
      />
    );
  const tabelas = Object.entries(release.data.tabelas);
  const conjuntos = Object.keys(release.data.linhas_por_dataset_id).length;
  const linhas: [string, React.ReactNode][] = [
    ["Versão", release.data.versao],
    ["Gerado em", dataDoRelease(release.data.gerado_em)],
    ["Tabelas", tabelas.length],
    ["Conjuntos de dados", conjuntos],
  ];
  return (
    <dl className="grid max-w-xl grid-cols-2 gap-x-8 gap-y-4 border-t border-border pt-4 sm:grid-cols-4">
      {linhas.map(([rotulo, valor]) => (
        <div key={rotulo} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{rotulo}</dt>
          <dd className="mt-0.5 text-base font-semibold tabular-nums text-foreground">
            {valor}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * `#fonte-<dataset_id>` (da paleta de comandos) leva à linha da fonte: rola até ela e a foca, na
 * lista do celular ou na tabela, a que estiver à vista.
 */
function useIrParaFonte(pronto: boolean) {
  React.useEffect(() => {
    if (!pronto) return;
    function irParaFonte() {
      const m = /^#fonte-(.+)$/.exec(window.location.hash);
      if (!m) return;
      const id = decodeURIComponent(m[1]!);
      const alvo = [
        ...document.querySelectorAll<HTMLElement>("[data-fonte]"),
      ].find((el) => el.dataset.fonte === id && el.offsetParent !== null);
      alvo?.scrollIntoView({ block: "center" });
      alvo?.focus({ preventScroll: true });
    }
    // depois do roteador gravar a URL e da paleta devolver o foco ao fechar
    const t = window.setTimeout(irParaFonte, 150);
    window.addEventListener("hashchange", irParaFonte);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("hashchange", irParaFonte);
    };
  }, [pronto]);
}

const ALVO_FONTE = "outline-none focus:bg-surface-raised";

function TabelaFontes() {
  const fontes = useMetadados("fontes");
  useIrParaFonte(!!fontes.data);
  if (fontes.error) {
    return (
      <ErrorState
        titulo="Não foi possível carregar o catálogo de fontes"
        descricao={`A rota de metadados das fontes falhou (${fontes.error.message}).`}
        onTentarDeNovo={() => void fontes.refetch()}
        tentando={fontes.isFetching}
      />
    );
  }
  if (!fontes.data) {
    return (
      <div
        role="status"
        aria-label="Carregando as fontes"
        className="grid gap-2"
      >
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    );
  }
  const linhas = fontes.data.flatMap((f) =>
    f.documentos.map((d, i) => ({ f, d, chave: `${f.dataset_id}-${i}` })),
  );
  linhas.sort(
    (a, b) =>
      a.d.orgao.localeCompare(b.d.orgao, "pt-BR") ||
      a.f.dataset_id.localeCompare(b.f.dataset_id),
  );
  return (
    <div className="grid min-w-0 gap-3">
      <p className="max-w-prose text-sm text-muted-foreground">
        {fontes.data.length} conjuntos de dados. A localização exata de cada
        número (aba, tabela, célula) vem junto dele, no botão “Fonte” de cada
        resultado: o catálogo lista o documento de origem de cada conjunto.
      </p>
      {/* Celular: uma ficha por fonte; da largura média em diante, a tabela. */}
      <ul className="grid gap-0 md:hidden">
        {linhas.map(({ f, d, chave }) => (
          <li
            key={chave}
            data-fonte={f.dataset_id}
            tabIndex={-1}
            className={cn(
              "grid gap-1 border-b border-border py-3 text-sm",
              ALVO_FONTE,
            )}
          >
            <p className="font-medium text-foreground">{d.orgao}</p>
            {d.documento ? (
              <p className="text-foreground-soft">{d.documento}</p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              <span className="tabular-nums">{faixasDeAnos(f.anos)}</span>
              {f.universo ? ` · ${f.universo}` : ""}
            </p>
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 break-all font-mono text-2xs text-foreground-soft">
                {f.dataset_id}
              </span>
              <a
                href={d.url}
                target="_blank"
                rel="noreferrer noopener"
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center gap-1 rounded-sm underline underline-offset-4",
                  ANEL_FOCO,
                )}
              >
                Abrir
                <ArrowUpRight aria-hidden="true" className="size-4" />
                <span className="sr-only">
                  documento de {f.dataset_id} (abre em nova aba)
                </span>
              </a>
            </div>
          </li>
        ))}
      </ul>
      <div
        role="region"
        aria-label="Tabela de fontes (rola na horizontal)"
        tabIndex={0}
        className={cn(
          "relative hidden min-w-0 overflow-x-auto rounded-sm md:block",
          ANEL_FOCO,
        )}
      >
        <table className="w-full min-w-[56rem] border-collapse text-left text-sm">
          <caption className="sr-only">
            Fontes de dados do release, por órgão
          </caption>
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th scope="col" className="py-2 pr-4 font-medium">
                Órgão
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                Documento
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                Conjunto de dados
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                Anos
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                Universo
              </th>
              <th scope="col" className="py-2 font-medium">
                Link
              </th>
            </tr>
          </thead>
          <tbody>
            {linhas.map(({ f, d, chave }) => (
              <tr
                key={chave}
                data-fonte={f.dataset_id}
                tabIndex={-1}
                className={cn("border-b border-border align-top", ALVO_FONTE)}
              >
                <td className="py-2.5 pr-4 text-foreground">{d.orgao}</td>
                <td className="py-2.5 pr-4 text-foreground-soft">
                  {d.documento ?? "—"}
                </td>
                <td className="break-all py-2.5 pr-4 font-mono text-2xs text-foreground-soft">
                  {f.dataset_id}
                </td>
                <td className="whitespace-nowrap py-2.5 pr-4 tabular-nums text-foreground-soft">
                  {faixasDeAnos(f.anos)}
                </td>
                <td className="py-2.5 pr-4 text-foreground-soft">
                  {f.universo ?? "—"}
                </td>
                <td className="py-1 text-foreground">
                  <a
                    href={d.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className={cn(
                      "inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-sm underline underline-offset-4 sm:min-h-8",
                      ANEL_FOCO,
                    )}
                  >
                    Abrir
                    <ArrowUpRight aria-hidden="true" className="size-4" />
                    <span className="sr-only">
                      documento de {f.dataset_id} (abre em nova aba)
                    </span>
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ResumoTexto() {
  const release = useMetadados("release");
  const fontes = useMetadados("fontes");
  if (!release.data || !fontes.data) {
    return release.error || fontes.error ? null : (
      <Skeleton className="h-16 w-full max-w-prose" />
    );
  }
  return (
    <TextoResumo frases={[resumoMetodologia(release.data, fontes.data)]} />
  );
}

/** Aba Metodologia e fontes: release, catálogo de fontes, regras de cálculo, correções e privacidade. */
export function AbaMetodologia() {
  return (
    <section aria-labelledby="titulo-aba" className="grid gap-12">
      <header className="max-w-3xl">
        <h1
          id="titulo-aba"
          className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
        >
          Metodologia e fontes
        </h1>
        <p className="mt-2 max-w-prose text-base leading-relaxed text-foreground-soft">
          De onde vem cada número, como a posição é calculada e o que a
          calculadora se recusa a inventar.
        </p>
      </header>

      <ResumoTexto />

      <Secao id="titulo-release" titulo="Versão dos dados">
        <BlocoRelease />
      </Secao>

      <Secao id="titulo-fontes" titulo="Fontes">
        <TabelaFontes />
      </Secao>

      <Secao
        id="titulo-regras"
        titulo="Regras de cálculo, em linguagem simples"
        className="max-w-3xl"
      >
        <ol className="grid gap-5">
          {REGRAS.map((r, i) => (
            <li
              key={r.titulo}
              className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2"
            >
              <span className="text-sm font-semibold tabular-nums text-muted-foreground">
                {i + 1}.
              </span>
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  {r.titulo}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-foreground-soft">
                  {r.texto}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </Secao>

      <Secao
        id="titulo-correcoes"
        titulo="Correções conhecidas"
        className="max-w-3xl"
      >
        <p className="text-sm text-muted-foreground">
          Afirmações de pesquisas anteriores conferidas nos arquivos primários
          (registro de 01/12/2026). O que estava errado foi corrigido ou
          retirado:
        </p>
        <ul className="grid list-disc gap-2 pl-5 text-sm leading-relaxed text-foreground-soft">
          {CORRECOES.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </Secao>

      <Secao id="titulo-privacidade" titulo="Privacidade" className="max-w-3xl">
        <ul className="grid list-disc gap-2 pl-5 text-sm leading-relaxed text-foreground-soft">
          <li>
            Os valores que você digita (renda, bens, dívidas) vão para o
            servidor só no corpo da requisição, para o cálculo.
          </li>
          <li>
            O servidor não registra esses valores em log nem os guarda: cada
            cálculo é respondido e esquecido.
          </li>
          <li>
            No navegador, o perfil fica só nesta aba (armazenamento da sessão) e
            some ao fechá-la.
          </li>
          <li>
            O endereço da página leva só os filtros (aba, ano, UF, conceito,
            moeda, escala, modo). O link compartilhado só leva os seus valores
            se você marcar “incluir meus valores”.
          </li>
        </ul>
      </Secao>
    </section>
  );
}
