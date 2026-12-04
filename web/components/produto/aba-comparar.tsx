"use client";

import { Pencil, Plus, RotateCcw, Trash2, UserRound } from "lucide-react";
import { useQueryStates } from "nuqs";
import * as React from "react";

import { PercentileCompare } from "@/components/charts/percentile-compare";
import { Button } from "@/components/ui/button";
import { CAMPO } from "@/components/ui/estilos";
import { EmptyState, ErrorState, InlineNotice } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NumberStepper } from "@/components/ui/number-stepper";
import { Skeleton } from "@/components/ui/skeleton";
import { SourcePopover, type Fonte } from "@/components/ui/source-popover";
import { CAMADAS } from "@/lib/abas";
import type { components } from "@/lib/api/client";
import { usePosicoes, type CorpoPosicao } from "@/lib/api/hooks";
import {
  linhasComparacao,
  pessoasAbaixo,
  type LinhaComparacao,
} from "@/lib/charts/dados";
import { ufPorSigla, UFS_POR_NOME } from "@/lib/data/ufs";
import { formatarContagem, NBSP } from "@/lib/format";
import {
  deltaPercentil,
  formatarDelta,
  formatarValor,
  itemCorrespondente,
  linhasDosCenarios,
  resumoComparacao,
  rotuloPosicao,
  type CamadaComResultados,
  type CenarioComResultados,
  type Item,
} from "@/lib/resumos";
import {
  CENARIOS_PADRAO,
  cenariosSaoPadrao,
  descreverCenario,
  MAX_CENARIOS_DERIVADOS,
  MAX_NOME,
  NOME_BASE,
  novoIdCenario,
  PESSOAS_MAX,
  perfilDoCenario,
  textoVariacao,
  VARIACAO_MAX,
  VARIACAO_MIN,
  type Cenario,
} from "@/lib/state/cenarios";
import {
  OPCOES_URL,
  PARSERS_FILTROS,
  type ModoExibicao,
} from "@/lib/state/filtros";
import { perfilParaApi, type Perfil } from "@/lib/state/perfil";
import { useDebounced, usePerfil } from "@/lib/state/perfil-contexto";
import { cn } from "@/lib/utils";

import {
  AvisoModoAcima,
  Avisos,
  comoFrase,
  TextoResumo,
  useFontes,
} from "./resultados";

type S = components["schemas"];
type Consulta = ReturnType<typeof usePosicoes>[number];

interface Coluna {
  id: string;
  nome: string;
  consulta: Consulta | undefined;
  camadas: S["ResultadoCamada"][] | null;
}

const SELECT = cn(CAMPO, "h-11 w-full py-0 pl-3 pr-8 text-sm sm:h-9");

function ordenar(
  lista: readonly S["ResultadoCamada"][] | undefined,
): S["ResultadoCamada"][] | null {
  if (!lista) return null;
  return [...lista].sort(
    (a, b) =>
      CAMADAS.indexOf(a.camada as never) - CAMADAS.indexOf(b.camada as never),
  );
}

/** "Renda familiar R$ 13.000 · renda pessoal R$ 7.800 · 3 pessoas · São Paulo": o perfil que vai à API. */
function resumoDoPerfil(p: Perfil): string {
  const partes: string[] = [];
  if (p.renda_familiar_mensal !== null)
    partes.push(
      `renda familiar ${formatarValor(p.renda_familiar_mensal, "BRL")}`,
    );
  if (p.renda_pessoal_mensal !== null)
    partes.push(
      `renda pessoal ${formatarValor(p.renda_pessoal_mensal, "BRL")}`,
    );
  if (p.pessoas_na_familia !== null)
    partes.push(
      p.pessoas_na_familia === 1
        ? `1${NBSP}pessoa`
        : `${p.pessoas_na_familia}${NBSP}pessoas`,
    );
  if (p.uf !== null) partes.push(ufPorSigla(p.uf)?.nome ?? p.uf);
  const texto = partes.join(" · ");
  return texto
    ? texto.charAt(0).toUpperCase() + texto.slice(1)
    : "Sem renda, pessoas nem UF no perfil";
}

/* ------------------------------------------------------------------------------------------ */
/* Edição dos cenários                                                                         */
/* ------------------------------------------------------------------------------------------ */

function FormularioCenario({
  cenario,
  perfil,
  onMudar,
}: {
  cenario: Cenario;
  perfil: Perfil;
  onMudar: (c: Cenario) => void;
}) {
  const [nome, setNome] = React.useState(cenario.nome);
  const ufPerfil = perfil.uf
    ? (ufPorSigla(perfil.uf)?.nome ?? perfil.uf)
    : null;
  return (
    <div className="grid gap-4 border-l-2 border-border pl-4">
      <Field
        rotulo="Nome do cenário"
        erro={nome.trim() ? undefined : "Dê um nome ao cenário."}
      >
        {(controle) => (
          <Input
            {...controle}
            value={nome}
            maxLength={MAX_NOME}
            onChange={(e) => {
              setNome(e.target.value);
              if (e.target.value.trim())
                onMudar({ ...cenario, nome: e.target.value.trim() });
            }}
          />
        )}
      </Field>
      <NumberStepper
        rotulo="Variação da renda (%)"
        descricao="Aplicada à renda familiar e à renda pessoal do perfil."
        valor={cenario.variacaoRenda}
        min={VARIACAO_MIN}
        max={VARIACAO_MAX}
        textoValor={textoVariacao}
        onValorChange={(v) => onMudar({ ...cenario, variacaoRenda: v })}
      />
      <Field rotulo="Pessoas na família">
        {(controle) => (
          <select
            {...controle}
            className={SELECT}
            value={cenario.pessoas ?? ""}
            onChange={(e) =>
              onMudar({
                ...cenario,
                pessoas: e.target.value ? Number(e.target.value) : null,
              })
            }
          >
            <option value="">
              {perfil.pessoas_na_familia
                ? `As do perfil (${perfil.pessoas_na_familia})`
                : "As do perfil"}
            </option>
            {Array.from(
              { length: Math.min(PESSOAS_MAX, 12) },
              (_, i) => i + 1,
            ).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field rotulo="UF">
        {(controle) => (
          <select
            {...controle}
            className={SELECT}
            value={cenario.uf ?? ""}
            onChange={(e) =>
              onMudar({ ...cenario, uf: e.target.value || null })
            }
          >
            <option value="">
              {ufPerfil ? `A do perfil (${ufPerfil})` : "A do perfil"}
            </option>
            {UFS_POR_NOME.map((u) => (
              <option key={u.sigla} value={u.sigla}>
                {u.nome}
              </option>
            ))}
          </select>
        )}
      </Field>
    </div>
  );
}

function CabecalhoCenario({
  coluna,
  perfil,
  cenario,
  onMudar,
  onRemover,
}: {
  coluna: Coluna;
  perfil: Perfil;
  cenario?: Cenario;
  onMudar?: (c: Cenario) => void;
  onRemover?: () => void;
}) {
  const [editando, setEditando] = React.useState(false);
  const idForm = React.useId();
  const derivado = cenario ? perfilDoCenario(perfil, cenario) : perfil;
  const erro = coluna.consulta?.error;
  return (
    <section
      aria-label={`Cenário: ${coluna.nome}`}
      className="grid min-w-0 content-start gap-3 border-t border-border pt-4"
    >
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="break-words text-base font-semibold text-foreground">
            {coluna.nome}
          </h3>
          <p className="text-sm text-muted-foreground">
            {cenario
              ? descreverCenario(cenario)
              : "o seu perfil, como está preenchido"}
          </p>
        </div>
        {cenario ? (
          <div className="-mr-2 -mt-1 flex shrink-0">
            <Button
              variant="ghost"
              size="icon"
              aria-expanded={editando}
              aria-controls={idForm}
              aria-label={`Editar o cenário ${coluna.nome}`}
              onClick={() => setEditando((v) => !v)}
            >
              <Pencil />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Remover o cenário ${coluna.nome}`}
              onClick={onRemover}
            >
              <Trash2 />
            </Button>
          </div>
        ) : null}
      </div>
      <p className="text-xs tabular-nums text-foreground-soft">
        {resumoDoPerfil(derivado)}
      </p>
      {cenario && onMudar ? (
        <div id={idForm} hidden={!editando}>
          {editando ? (
            <FormularioCenario
              cenario={cenario}
              perfil={perfil}
              onMudar={onMudar}
            />
          ) : null}
        </div>
      ) : null}
      {erro ? (
        <InlineNotice
          motivo="parcial"
          acao={
            <button
              type="button"
              onClick={() => void coluna.consulta?.refetch()}
              className="min-h-11 text-sm font-medium underline underline-offset-4 sm:min-h-0"
            >
              Tentar de novo
            </button>
          }
        >
          Não foi possível calcular este cenário ({erro.message}). As outras
          colunas seguem completas.
        </InlineNotice>
      ) : null}
    </section>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* Tabela de diferenças                                                                        */
/* ------------------------------------------------------------------------------------------ */

function valorNoModo(item: Item, modo: ModoExibicao): string {
  const r = item.resultado;
  if (
    modo === "cem" &&
    r.percentil !== null &&
    !r.cauda_aberta &&
    !r.cauda_inferior
  ) {
    return `à frente de ${pessoasAbaixo(r.percentil)} em 100`;
  }
  // a contagem é da API (total do universo × percentil); sem ela, o percentil
  if (modo === "acima" && item.populacao?.abaixo != null) {
    return `à frente de ${formatarContagem(item.populacao.abaixo, item.populacao.unidade)}`;
  }
  return rotuloPosicao(r);
}

/** O conteúdo de uma célula: a posição do cenário e, fora da base, a diferença para a base. */
function Celula({
  camada,
  indice,
  base,
  coluna,
  modo,
  eBase,
}: {
  camada: CamadaComResultados;
  indice: number;
  base: Item;
  coluna: Coluna;
  modo: ModoExibicao;
  eBase: boolean;
}) {
  if (!coluna.camadas) {
    return coluna.consulta?.error ? (
      <span className="text-sm text-muted-foreground">sem resultado</span>
    ) : (
      <Skeleton className="h-5 w-20" aria-label="Calculando" />
    );
  }
  const c = coluna.camadas.find((x) => x.camada === camada.camada);
  if (!c?.disponivel)
    return (
      <span className="text-sm text-muted-foreground">
        {comoFrase(c?.motivo ?? "indisponível")}
      </span>
    );
  const item = itemCorrespondente(
    { nome: coluna.nome, camadas: coluna.camadas },
    camada.camada,
    indice,
  );
  if (!item?.resultado.disponivel)
    return (
      <span className="text-sm text-muted-foreground">
        {comoFrase(item?.resultado.motivo ?? "indisponível")}
      </span>
    );
  const d = eBase ? null : deltaPercentil(base, item);
  let detalhe: React.ReactNode = null;
  if (d && "delta" in d) {
    detalhe = (
      <span className="text-xs font-medium tabular-nums text-foreground-soft">
        {formatarDelta(d.delta)}
      </span>
    );
  } else if (d?.motivo === "outro-universo") {
    detalhe = (
      <span className="text-xs text-muted-foreground">
        outro universo ({item.rotulo}
        {item.ano ? `, ${item.ano}` : ""}): sem diferença
      </span>
    );
  } else if (d) {
    detalhe = (
      <span className="text-xs text-muted-foreground">
        sem diferença exata (
        {item.resultado.cauda_aberta ? "cauda aberta" : "faixa"})
      </span>
    );
  }
  return (
    <span className="grid gap-0.5">
      <span className="text-sm font-semibold tabular-nums text-foreground">
        {valorNoModo(item, modo)}
      </span>
      {detalhe}
    </span>
  );
}

function CabecalhoLinha({
  camada,
  item,
  primeira,
  fonteDe,
}: {
  camada: CamadaComResultados;
  item: Item;
  primeira: boolean;
  fonteDe: (f: S["Fonte"]) => Fonte;
}) {
  return (
    <span className="grid min-w-0 gap-1">
      {primeira ? (
        <span className="text-sm font-medium text-foreground">
          {camada.titulo}
        </span>
      ) : null}
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-foreground-soft">
        <span>
          {item.rotulo}
          {item.ano ? (
            <span className="tabular-nums text-muted-foreground">
              {" "}
              · {item.ano}
            </span>
          ) : null}
        </span>
        {item.fonte ? (
          <SourcePopover fonte={fonteDe(item.fonte)} className="-my-1" />
        ) : null}
      </span>
      {primeira ? (
        <span className="text-xs text-muted-foreground">{camada.universo}</span>
      ) : null}
      {primeira && camada.avisos.length ? (
        <span className="grid gap-1">
          <Avisos avisos={camada.avisos} />
        </span>
      ) : null}
    </span>
  );
}

type Entrada =
  | {
      tipo: "item";
      camada: CamadaComResultados;
      indice: number;
      item: Item;
      primeira: boolean;
    }
  | { tipo: "sem"; camada: CamadaComResultados };

/** As linhas da tabela na ordem das camadas: um item por linha; camada sem resultado, uma linha com o motivo. */
function entradas(base: CenarioComResultados): Entrada[] {
  const linhas = linhasDosCenarios(base);
  return base.camadas
    .filter((c) => c.camada !== "benchmarks")
    .flatMap((camada): Entrada[] => {
      const daCamada = linhas.filter((l) => l.camada === camada);
      if (!daCamada.length) return [{ tipo: "sem", camada }];
      return daCamada.map((l, i) => ({
        tipo: "item",
        camada,
        indice: l.indice,
        item: l.item,
        primeira: i === 0,
      }));
    });
}

function chave(e: Entrada): string {
  return e.tipo === "item" ? `${e.camada.camada}-${e.indice}` : e.camada.camada;
}

/** Camada sem resultado para o perfil: o título, o universo e o motivo da API ("preencha X para ver isto"). */
function SemResultado({ camada }: { camada: CamadaComResultados }) {
  return (
    <span className="text-sm text-muted-foreground">
      {comoFrase(camada.motivo ?? "indisponível")}
    </span>
  );
}

function TituloCamada({ camada }: { camada: CamadaComResultados }) {
  return (
    <span className="grid gap-1">
      <span className="text-sm font-medium text-foreground">
        {camada.titulo}
      </span>
      <span className="text-xs text-muted-foreground">{camada.universo}</span>
    </span>
  );
}

function TabelaDiferencas({
  colunas,
  base,
  modo,
  fonteDe,
}: {
  colunas: Coluna[];
  base: CenarioComResultados;
  modo: ModoExibicao;
  fonteDe: (f: S["Fonte"]) => Fonte;
}) {
  const lista = entradas(base);
  return (
    <>
      {/* Celular: um bloco por linha, os cenários empilhados. */}
      <ul className="grid gap-0 md:hidden">
        {lista.map((e) => (
          <li key={chave(e)} className="grid gap-3 border-b border-border py-4">
            {e.tipo === "sem" ? (
              <>
                <TituloCamada camada={e.camada} />
                <SemResultado camada={e.camada} />
              </>
            ) : (
              <>
                <CabecalhoLinha
                  camada={e.camada}
                  item={e.item}
                  primeira={e.primeira}
                  fonteDe={fonteDe}
                />
                <dl className="grid gap-2">
                  {colunas.map((col, i) => (
                    <div
                      key={col.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3"
                    >
                      <dt className="min-w-0 text-xs text-muted-foreground">
                        {col.nome}
                      </dt>
                      <dd className="text-right">
                        <Celula
                          camada={e.camada}
                          indice={e.indice}
                          base={e.item}
                          coluna={col}
                          modo={modo}
                          eBase={i === 0}
                        />
                      </dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
          </li>
        ))}
      </ul>
      <div
        role="region"
        aria-label="Tabela de cenários por camada"
        tabIndex={0}
        className="hidden min-w-0 overflow-x-auto rounded-sm md:block"
      >
        <table className="w-full min-w-[44rem] table-fixed border-collapse text-left">
          <caption className="sr-only">
            Posição em cada cenário, por camada, com a diferença para “
            {colunas[0]?.nome}”
          </caption>
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th scope="col" className="w-[34%] py-2 pr-4 font-medium">
                Camada e recorte
              </th>
              {colunas.map((col) => (
                <th key={col.id} scope="col" className="py-2 pr-4 font-medium">
                  {col.nome}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lista.map((e) =>
              e.tipo === "sem" ? (
                <tr key={chave(e)} className="border-t border-border align-top">
                  <th scope="row" className="py-3 pr-4 font-normal">
                    <TituloCamada camada={e.camada} />
                  </th>
                  <td colSpan={colunas.length} className="py-3 pr-4">
                    <SemResultado camada={e.camada} />
                  </td>
                </tr>
              ) : (
                <tr
                  key={chave(e)}
                  className={cn(
                    "align-top",
                    e.primeira ? "border-t border-border" : "",
                  )}
                >
                  <th scope="row" className="py-3 pr-4 font-normal">
                    <CabecalhoLinha
                      camada={e.camada}
                      item={e.item}
                      primeira={e.primeira}
                      fonteDe={fonteDe}
                    />
                  </th>
                  {colunas.map((col, i) => (
                    <td key={col.id} className="py-3 pr-4">
                      <Celula
                        camada={e.camada}
                        indice={e.indice}
                        base={e.item}
                        coluna={col}
                        modo={modo}
                        eBase={i === 0}
                      />
                    </td>
                  ))}
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

function linhasDoGrafico(colunas: Coluna[]): LinhaComparacao[] | undefined {
  if (colunas.some((c) => !c.camadas && !c.consulta?.error)) return undefined;
  const porCamada = new Map<string, LinhaComparacao[]>();
  for (const col of colunas) {
    if (!col.camadas) continue;
    const linhas = linhasComparacao({
      release: "",
      camadas: col.camadas,
    }).filter((l) => l.id.endsWith("-0"));
    for (const l of linhas) {
      const lista = porCamada.get(l.camada) ?? [];
      lista.push({
        ...l,
        id: `${col.id}-${l.id}`,
        recorte: `${col.nome} · ${l.recorte}`,
      });
      porCamada.set(l.camada, lista);
    }
  }
  return [...porCamada.values()].flat();
}

function Carregando() {
  return (
    <div
      role="status"
      aria-label="Calculando os cenários"
      className="grid gap-3"
    >
      {Array.from({ length: 8 }, (_, i) => (
        <div
          key={i}
          className="grid grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))] gap-4 border-b border-border py-3"
        >
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-5 w-16" />
          <Skeleton className="h-5 w-16" />
          <Skeleton className="h-5 w-16" />
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* Aba                                                                                         */
/* ------------------------------------------------------------------------------------------ */

/** Aba Comparar: até 3 cenários (o perfil e 2 derivados), cada um calculado pela API, lado a lado. */
export function AbaComparar() {
  const [{ modo, conceito }] = useQueryStates(PARSERS_FILTROS, OPCOES_URL);
  const { perfil, hidratado, cenarios, definirCenarios } = usePerfil();
  const { fonteDe } = useFontes();

  // O conceito padrão (RB4) vai como filtro vazio: a consulta da base é a mesma do painel (cache comum).
  const corpos = React.useMemo<CorpoPosicao[]>(() => {
    const filtros = conceito === "RB4" ? {} : { conceito_ir: conceito };
    return [perfil, ...cenarios.map((c) => perfilDoCenario(perfil, c))].map(
      (p) => ({ perfil: perfilParaApi(p), filtros }),
    );
  }, [perfil, cenarios, conceito]);
  const estaveis = useDebounced(corpos, 400);
  const consultas = usePosicoes(hidratado ? estaveis : []);

  const vazio = hidratado && Object.keys(corpos[0]!.perfil).length === 0;
  const nomes = [NOME_BASE, ...cenarios.map((c) => c.nome)];
  const ids = ["base", ...cenarios.map((c) => c.id)];
  const colunas: Coluna[] = nomes.map((nome, i) => {
    const consulta = consultas[i];
    return {
      id: ids[i]!,
      nome,
      consulta,
      camadas: ordenar(consulta?.data?.camadas),
    };
  });
  const prontas = consultas.length === nomes.length;

  const mudar = (c: Cenario) =>
    definirCenarios(cenarios.map((x) => (x.id === c.id ? c : x)));
  const remover = (id: string) =>
    definirCenarios(cenarios.filter((x) => x.id !== id));
  const adicionar = () =>
    definirCenarios([
      ...cenarios,
      {
        id: novoIdCenario(cenarios),
        nome: `Cenário ${cenarios.length + 2}`,
        variacaoRenda: 0,
        pessoas: null,
        uf: null,
      },
    ]);

  let corpo: React.ReactNode;
  const base = colunas[0];
  if (vazio) {
    corpo = (
      <EmptyState
        icone={<UserRound />}
        titulo="Preencha o perfil para comparar cenários"
        descricao="Os cenários partem do seu perfil: comece pela renda familiar mensal e pelo número de pessoas na família. Cada cenário muda a renda, as pessoas ou a UF, e a calculadora calcula a posição de cada um."
        className="max-w-3xl items-start py-6 text-left"
      />
    );
  } else if (!prontas || !base?.camadas) {
    corpo =
      base?.consulta?.error && !base.consulta.error.apiFora ? (
        <ErrorState
          titulo="Não foi possível calcular a sua posição"
          descricao={`A calculadora recusou o pedido: ${base.consulta.error.message}. Confira o perfil e tente de novo.`}
          onTentarDeNovo={() => void base.consulta?.refetch()}
          tentando={!!base.consulta?.isFetching}
        />
      ) : (
        <Carregando />
      );
  } else {
    const comResultado: CenarioComResultados[] = colunas
      .filter((c) => c.camadas)
      .map((c) => ({ nome: c.nome, camadas: c.camadas! }));
    const cenarioBase = comResultado[0]!;
    corpo = (
      <div className="grid gap-12">
        <TextoResumo
          frases={resumoComparacao(cenarioBase, comResultado.slice(1))}
        />
        <section
          aria-labelledby="titulo-diferencas"
          className="grid min-w-0 gap-4"
        >
          <div>
            <h2
              id="titulo-diferencas"
              className="border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl"
            >
              Posição e diferença por camada
            </h2>
            <p className="mt-3 max-w-prose text-base leading-relaxed text-foreground-soft">
              A diferença é em pontos de percentil, para “{NOME_BASE}”, no mesmo
              universo e ano. Valores de referência, que não são percentis,
              ficam de fora.
            </p>
          </div>
          <TabelaDiferencas
            colunas={colunas}
            base={cenarioBase}
            modo={modo}
            fonteDe={fonteDe}
          />
        </section>
        <PercentileCompare
          titulo="Percentil de cada cenário, por camada"
          subtitulo="recorte principal de cada camada · cada camada é um universo, com o seu ano"
          linhas={linhasDoGrafico(colunas)}
          nota="Cada grupo compara os cenários dentro de um mesmo universo; entre grupos, os percentis não se comparam como uma escala única."
          className="max-w-4xl"
        />
      </div>
    );
  }

  return (
    <section aria-labelledby="titulo-aba" className="grid gap-8">
      <div className="grid max-w-3xl gap-4">
        <AvisoModoAcima modo={modo} />
      </div>
      {vazio ? null : (
        <section aria-labelledby="titulo-cenarios" className="grid gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2
              id="titulo-cenarios"
              className="border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl"
            >
              Cenários
            </h2>
            {cenariosSaoPadrao(cenarios) ? null : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => definirCenarios(CENARIOS_PADRAO)}
              >
                <RotateCcw />
                Voltar aos cenários de exemplo
              </Button>
            )}
          </div>
          <div className="grid gap-x-8 gap-y-6 md:grid-cols-3">
            {colunas.map((col, i) => (
              <CabecalhoCenario
                key={col.id}
                coluna={col}
                perfil={perfil}
                cenario={i === 0 ? undefined : cenarios[i - 1]}
                onMudar={mudar}
                onRemover={() => remover(col.id)}
              />
            ))}
            {cenarios.length < MAX_CENARIOS_DERIVADOS ? (
              <div className="flex items-start border-t border-border pt-4">
                <Button variant="outline" size="sm" onClick={adicionar}>
                  <Plus />
                  Adicionar cenário
                </Button>
              </div>
            ) : null}
          </div>
        </section>
      )}
      {corpo}
    </section>
  );
}
