"use client";

import { MapPin, UserRound } from "lucide-react";
import { useQueryStates } from "nuqs";
import * as React from "react";

import { ResultCard } from "@/components/cards/result-card";
import { ChoroplethBR } from "@/components/charts/choropleth";
import { PercentileCompare } from "@/components/charts/percentile-compare";
import { Button } from "@/components/ui/button";
import { EmptyState, InlineNotice } from "@/components/ui/feedback";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { SourcePopover } from "@/components/ui/source-popover";
import type { IdCamada } from "@/lib/abas";
import type { components } from "@/lib/api/client";
import { useMapa } from "@/lib/api/hooks";
import {
  formatarValor,
  mapaDoUsuario,
  rotuloPercentil,
  type LinhaComparacao,
} from "@/lib/charts/dados";
import { deUf, emUf, ufPorSigla } from "@/lib/data/ufs";
import {
  frasePosicao,
  resumoMapaUf,
  resumoPosicaoUfs,
  rotuloPosicao,
  type CamadaComResultados,
  type Frase,
} from "@/lib/resumos";
import { OPCOES_URL, PARSERS_FILTROS, type Filtros } from "@/lib/state/filtros";
import { perfilParaApi } from "@/lib/state/perfil";
import { useDebounced, usePerfil } from "@/lib/state/perfil-contexto";

import { estadoDoErro } from "./recorte";
import {
  AvisoModoAcima,
  CartaoCamada,
  comoFrase,
  TextoResumo,
  useFaltaNoPerfil,
  useFontes,
} from "./resultados";

type S = components["schemas"];
type Metrica = "posicao" | "p50";

const TITULO_CAMADA: Record<string, string> = {
  br_populacao_pc: "Renda domiciliar per capita",
  br_populacao_pessoal: "Renda pessoal (14 anos ou mais)",
};

/** A UF em destaque no mapa: a escolhida no recorte, a primeira comparada ou a do perfil. */
function ufDestaque(
  filtros: Filtros,
  ufDoPerfil: string | null,
): string | null {
  if (filtros.recorte === "uf") return filtros.uf ?? ufDoPerfil;
  if (filtros.recorte === "comparar") return filtros.ufs[0] ?? ufDoPerfil;
  return ufDoPerfil;
}

export function AbaPorUf() {
  const [filtros, setFiltros] = useQueryStates(PARSERS_FILTROS, OPCOES_URL);
  const { perfil, hidratado } = usePerfil();
  const corpoPerfil = useDebounced(
    React.useMemo(() => perfilParaApi(perfil), [perfil]),
    400,
  );
  const { fonteDe } = useFontes();

  const idCamada: IdCamada | null =
    filtros.unidade === "per-capita"
      ? "br_populacao_pc"
      : filtros.unidade === "pessoal"
        ? "br_populacao_pessoal"
        : null;
  const camadaPedida = idCamada ?? "br_populacao_pc";
  const filtrosAno = React.useMemo(
    () => (filtros.ano === null ? {} : { ano: filtros.ano }),
    [filtros.ano],
  );
  const falta = useFaltaNoPerfil(idCamada, hidratado ? corpoPerfil : {});
  const podePosicionar = hidratado && !!idCamada && !falta;

  const p50 = useMapa(camadaPedida, { metrica: "p50", ...filtrosAno });
  const posicoes = useMapa(
    camadaPedida,
    {},
    hidratado ? corpoPerfil : {},
    filtrosAno,
    { enabled: podePosicionar },
  );
  const mapaPosicao = React.useMemo(
    () => (posicoes.data ? mapaDoUsuario(posicoes.data) : undefined),
    [posicoes.data],
  );

  const [escolha, setEscolha] = React.useState<Metrica | null>(null);
  const metrica: Metrica = escolha ?? (podePosicionar ? "posicao" : "p50");

  const destaque = ufDestaque(filtros, perfil.uf);
  const nomeDestaque = destaque
    ? (ufPorSigla(destaque)?.nome ?? destaque)
    : null;
  const itemDestaque = posicoes.data?.itens.find((i) => i.sigla === destaque);
  const camadaDestaque: CamadaComResultados | undefined =
    posicoes.data && itemDestaque
      ? {
          camada: posicoes.data.camada,
          titulo: posicoes.data.titulo,
          universo: posicoes.data.universo,
          disponivel: true,
          motivo: null,
          avisos: posicoes.data.avisos,
          resultados: [itemDestaque],
        }
      : undefined;

  const semPerfil = hidratado && Object.keys(corpoPerfil).length === 0;
  const unidadeTexto =
    idCamada === "br_populacao_pessoal"
      ? "renda pessoal"
      : "renda domiciliar per capita";
  const textoUnidadeSemDados = {
    titulo: "Sem distribuição da renda domiciliar total por UF",
    descricao:
      "Os dados publicados trazem, por UF, a renda domiciliar per capita e a renda pessoal, mas não a renda domiciliar total. Escolha “Per capita” ou “Pessoal” na unidade de renda.",
  };

  // Resumo em texto (templates de lib/resumos sobre os números da API).
  const frases: Frase[] = [];
  if (camadaDestaque && itemDestaque)
    frases.push(frasePosicao(camadaDestaque, itemDestaque, filtros.modo));
  if (idCamada && posicoes.data) {
    const f = resumoPosicaoUfs(posicoes.data);
    if (f) frases.push(f);
  }
  if (idCamada && p50.data) frases.push(...resumoMapaUf(p50.data, destaque));

  // Mapa: o P50 de cada UF (GET) ou a posição do perfil em cada UF (POST).
  const erroMapa = metrica === "p50" ? p50.error : posicoes.error;
  const estadoMapa = !idCamada
    ? "vazio"
    : metrica === "posicao" && !podePosicionar
      ? "vazio"
      : (estadoDoErro(erroMapa) ??
        ((metrica === "p50" ? p50.data : mapaPosicao)
          ? "pronto"
          : "carregando"));
  const textoVazioMapa = !idCamada
    ? textoUnidadeSemDados
    : metrica === "posicao" && !podePosicionar
      ? {
          titulo: "Preencha o perfil para ver isto",
          descricao:
            falta ?? "Preencha o perfil para ver a sua posição em cada UF.",
        }
      : {
          titulo: "Sem mapa para este recorte",
          descricao: comoFrase(
            erroMapa?.message ?? "a calculadora não recebeu o mapa",
          ),
        };
  const mapa = metrica === "p50" ? p50.data : mapaPosicao;
  const subtituloMapa = mapa
    ? metrica === "p50"
      ? `${mapa.universo} · ${mapa.ano} · ${mapa.unidade}`
      : `${unidadeTexto} · ${mapa.universo} · ${mapa.ano}`
    : undefined;

  return (
    <section aria-labelledby="titulo-aba" className="grid gap-12">
      <div className="grid gap-4">
        <div className="grid max-w-3xl gap-3">
          <AvisoModoAcima modo={filtros.modo} />
          {!idCamada ? (
            <InlineNotice titulo={textoUnidadeSemDados.titulo}>
              {textoUnidadeSemDados.descricao}
            </InlineNotice>
          ) : null}
        </div>
      </div>

      <section aria-labelledby="titulo-sua-uf" className="grid gap-6">
        <h2
          id="titulo-sua-uf"
          className="border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl"
        >
          {nomeDestaque
            ? `Sua posição ${emUf(nomeDestaque)}`
            : "Sua posição na UF"}
        </h2>
        {semPerfil ? (
          <EmptyState
            icone={<UserRound />}
            titulo="Preencha o perfil para ver a sua posição em cada UF"
            descricao="Com a renda familiar mensal e as pessoas na família aparece a renda per capita; com a sua renda pessoal, a renda pessoal. O P50 de cada UF aparece no mapa mesmo sem perfil."
            className="max-w-3xl items-start py-6 text-left"
          />
        ) : !destaque ? (
          <EmptyState
            icone={<MapPin />}
            titulo="Escolha a UF"
            descricao="Preencha a UF no perfil ou escolha uma no filtro “Recorte” para destacá-la no mapa e no ranking."
            className="max-w-3xl items-start py-6 text-left"
          />
        ) : !idCamada ? null : falta ? (
          <ResultCard
            titulo={TITULO_CAMADA[idCamada] ?? unidadeTexto}
            universo={
              nomeDestaque
                ? `entre residentes ${deUf(nomeDestaque)}`
                : "entre residentes"
            }
            ano={null}
            estado={{ tipo: "indisponivel", motivo: falta }}
            className="max-w-xl"
          />
        ) : camadaDestaque ? (
          <CartaoCamada
            camada={camadaDestaque}
            modo={filtros.modo}
            fonteDe={fonteDe}
            titulo={TITULO_CAMADA[idCamada]}
            className="max-w-xl"
          />
        ) : posicoes.error ? (
          <ResultCard
            titulo={TITULO_CAMADA[idCamada] ?? unidadeTexto}
            universo={
              nomeDestaque
                ? `entre residentes ${deUf(nomeDestaque)}`
                : "entre residentes"
            }
            ano={filtros.ano}
            estado={
              estadoDoErro(posicoes.error) === "vazio"
                ? {
                    tipo: "indisponivel",
                    motivo: comoFrase(posicoes.error.message),
                  }
                : {
                    tipo: "indisponivel",
                    motivo: `Não foi possível calcular: ${posicoes.error.message}.`,
                    acao: {
                      rotulo: "Tentar de novo",
                      onClick: () => void posicoes.refetch(),
                    },
                  }
            }
            className="max-w-xl"
          />
        ) : (
          <ResultCard
            titulo={TITULO_CAMADA[idCamada] ?? unidadeTexto}
            universo=""
            ano={null}
            estado={{ tipo: "carregando" }}
            className="max-w-xl"
          />
        )}
      </section>

      {frases.length ? (
        <TextoResumo frases={frases} />
      ) : p50.isPending || posicoes.isFetching ? (
        <Skeleton className="h-32 w-full max-w-prose" />
      ) : null}

      <section aria-labelledby="titulo-mapa" className="grid max-w-4xl gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2
            id="titulo-mapa"
            className="border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl"
          >
            As 27 UFs
          </h2>
          <SegmentedControl<Metrica>
            rotulo="O que o mapa mostra"
            tamanho="sm"
            valor={metrica}
            onValorChange={setEscolha}
            opcoes={[
              { valor: "posicao", rotulo: "Sua posição em cada UF" },
              { valor: "p50", rotulo: "P50 de cada UF" },
            ]}
          />
        </div>
        <ChoroplethBR
          titulo={
            metrica === "p50"
              ? `P50 da ${unidadeTexto} em cada UF`
              : `Sua posição se morasse em cada UF`
          }
          subtitulo={subtituloMapa}
          estado={estadoMapa}
          textoVazio={textoVazioMapa}
          onTentarDeNovo={() =>
            void (metrica === "p50" ? p50.refetch() : posicoes.refetch())
          }
          mapa={mapa}
          destaque={destaque ?? undefined}
          rotuloDestaque={destaque === perfil.uf ? "Sua UF" : "UF escolhida"}
          formatar={metrica === "posicao" ? rotuloPercentil : undefined}
          nota={
            mapa ? (
              <span className="flex flex-wrap items-center gap-x-2">
                {metrica === "p50"
                  ? `Mediana (P50) publicada de cada UF, ${mapa.ano}.`
                  : `Percentil da mesma renda na distribuição de cada UF, ${mapa.ano}: a renda não muda, muda a régua.`}
                <SourcePopover fonte={fonteDe(mapa.fonte)} />
              </span>
            ) : undefined
          }
        />
      </section>

      <Comparacao
        filtros={filtros}
        setFiltros={setFiltros}
        ufDoPerfil={perfil.uf}
        p50={idCamada ? p50.data : undefined}
        posicoes={idCamada && podePosicionar ? posicoes.data : undefined}
        carregando={
          !!idCamada &&
          (p50.isPending || (podePosicionar && posicoes.isPending))
        }
        unidadeTexto={unidadeTexto}
        falta={idCamada ? falta : textoUnidadeSemDados.descricao}
        fonteDe={fonteDe}
      />
    </section>
  );
}

/** Até 3 UFs lado a lado: P50 de cada uma e a posição do perfil nela, com universo, ano e fonte. */
function Comparacao({
  filtros,
  setFiltros,
  ufDoPerfil,
  p50,
  posicoes,
  carregando,
  unidadeTexto,
  falta,
  fonteDe,
}: {
  filtros: Filtros;
  setFiltros: ReturnType<typeof useQueryStates<typeof PARSERS_FILTROS>>[1];
  ufDoPerfil: string | null;
  p50: S["Mapa"] | undefined;
  posicoes: S["MapaUsuario"] | undefined;
  carregando: boolean;
  unidadeTexto: string;
  falta: string | null;
  fonteDe: ReturnType<typeof useFontes>["fonteDe"];
}) {
  const ufs = filtros.recorte === "comparar" ? filtros.ufs : [];
  const linhas: LinhaComparacao[] | undefined = posicoes
    ? ufs.map((sigla) => {
        const item = posicoes.itens.find((i) => i.sigla === sigla);
        const r = item?.resultado;
        return {
          id: sigla,
          camada: posicoes.camada,
          titulo: `Sua posição na ${unidadeTexto}`,
          recorte: item?.nome ?? sigla,
          universo: posicoes.universo,
          ano: item?.ano ?? posicoes.ano,
          percentil: r?.disponivel
            ? r.cauda_aberta || r.cauda_inferior
              ? (r.faixa?.[r.cauda_aberta ? 0 : 1] ?? null)
              : r.percentil
            : null,
          caudaAberta: !!r?.cauda_aberta,
          caudaInferior: !!r?.cauda_inferior,
          motivo: r?.disponivel
            ? null
            : (r?.motivo ?? "sem resultado nesta UF"),
        };
      })
    : undefined;

  return (
    <section aria-labelledby="titulo-comparacao" className="grid gap-4">
      <h2
        id="titulo-comparacao"
        className="border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl"
      >
        UFs lado a lado
      </h2>
      {!ufs.length ? (
        <EmptyState
          icone={<MapPin />}
          titulo="Escolha até 3 UFs para comparar"
          descricao="Em “Recorte”, escolha “Comparar UFs” e as UFs. A seleção fica no endereço da página, para compartilhar."
          acao={
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                void setFiltros({
                  recorte: "comparar",
                  ufs: ufDoPerfil ? [ufDoPerfil] : [],
                })
              }
            >
              Comparar UFs
            </Button>
          }
          className="max-w-3xl items-start py-6 text-left"
        />
      ) : (
        <>
          <ul
            className="grid gap-x-8 gap-y-8 md:grid-cols-3"
            aria-label="UFs comparadas"
          >
            {ufs.map((sigla) => {
              const nome = ufPorSigla(sigla)?.nome ?? sigla;
              const v = p50?.itens.find((i) => i.sigla === sigla);
              const pos = posicoes?.itens.find((i) => i.sigla === sigla);
              return (
                <li
                  key={sigla}
                  className="flex flex-col border-t border-border pt-4"
                >
                  <h3 className="text-base font-semibold text-foreground">
                    {nome}
                  </h3>
                  <dl className="mt-3 grid gap-3 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        P50 da {unidadeTexto}
                      </dt>
                      <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                        {v && p50 ? (
                          v.disponivel && v.valor !== null ? (
                            formatarValor(v.valor, p50.moeda)
                          ) : (
                            <span className="text-sm font-normal text-foreground-soft">
                              {comoFrase(v.motivo ?? "sem dado")}
                            </span>
                          )
                        ) : carregando ? (
                          <Skeleton className="h-6 w-24" />
                        ) : (
                          "—"
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Sua posição
                      </dt>
                      <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                        {pos ? (
                          pos.resultado.disponivel ? (
                            rotuloPosicao(pos.resultado)
                          ) : (
                            <span className="text-sm font-normal text-foreground-soft">
                              {comoFrase(
                                pos.resultado.motivo ?? "indisponível",
                              )}
                            </span>
                          )
                        ) : carregando ? (
                          <Skeleton className="h-6 w-20" />
                        ) : (
                          <span className="text-sm font-normal text-foreground-soft">
                            {falta ?? "—"}
                          </span>
                        )}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-auto flex items-start justify-between gap-x-2 pt-3 text-xs text-muted-foreground">
                    <span className="min-w-0">
                      {p50
                        ? `${p50.universo.replace("de cada UF", deUf(nome))} · ${p50.ano}`
                        : null}
                    </span>
                    {(pos?.fonte ?? v?.fonte) ? (
                      <SourcePopover
                        fonte={fonteDe((pos?.fonte ?? v?.fonte)!)}
                        className="-mt-2 shrink-0"
                      />
                    ) : null}
                  </p>
                </li>
              );
            })}
          </ul>
          <PercentileCompare
            titulo={`Sua posição na ${unidadeTexto} nas UFs comparadas`}
            subtitulo={
              posicoes
                ? `${posicoes.universo} · ${posicoes.ano ?? ""}`
                : undefined
            }
            estado={
              linhas
                ? linhas.length
                  ? "pronto"
                  : "vazio"
                : carregando
                  ? "carregando"
                  : "vazio"
            }
            textoVazio={{
              titulo: "Preencha o perfil para ver isto",
              descricao:
                falta ?? "Preencha o perfil para ver a sua posição nas UFs.",
            }}
            linhas={linhas}
            className="max-w-3xl"
          />
        </>
      )}
    </section>
  );
}
