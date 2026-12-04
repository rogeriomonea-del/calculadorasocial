"use client";

/**
 * Hooks TanStack Query sobre a API. Regras:
 * - valores do perfil só no corpo de POST, e também o recorte que pode vir dele (UF, sexo, faixa etária):
 *   `levaRecorte`; a chave de cache leva um hash do corpo, não os valores;
 * - erro sempre ErroApi (formato único); sem nova tentativa automática: quem mostra o erro oferece
 *   "tentar de novo" (`refetch`);
 * - uma consulta por camada: a falha de uma não derruba as outras.
 */

import { keepPreviousData, useQueries, useQuery, type UseQueryResult } from "@tanstack/react-query";

import type { IdCamada } from "@/lib/abas";
import { hashEstavel, type PerfilApi } from "@/lib/state/perfil";

import { api, type components, type operations } from "./client";
import { chamar, type ErroApi } from "./erros";

type S = components["schemas"];
type Query<Op extends keyof operations> = NonNullable<operations[Op]["parameters"]["query"]>;

export type FiltrosPosicao = Partial<S["Filtros"]>;
export type FiltrosSerie = Omit<Partial<S["FiltrosSerie"]>, "ano">;
export type ParamsDistribuicao = Query<"distribuicoes_api_v1_distribuicoes__camada__get">;
export type ParamsConcentracao = Query<"concentracao_api_v1_concentracao__camada__get">;
export type ParamsReferencias = Query<"referencias_api_v1_referencias__camada__get">;
export type ParamsMapa = Query<"mapa_api_v1_mapa__camada__get">;
export type ParamsSerie = Query<"serie_api_v1_serie__camada__get">;

/** Chave de cache de um corpo com o perfil: só o hash dele. */
export function chaveDoCorpo(corpo: unknown): string {
  return `h${hashEstavel(JSON.stringify(corpo))}`;
}

const SEM_RETRY = { retry: false } as const;

/** Posição do perfil em todas as camadas (POST /posicao). Desligado com o perfil vazio. */
export function usePosicao(
  perfil: PerfilApi,
  filtros: FiltrosPosicao = {},
): UseQueryResult<S["RespostaPosicao"], ErroApi> {
  const corpo = { perfil, filtros };
  return useQuery({
    queryKey: ["posicao", chaveDoCorpo(corpo)],
    queryFn: ({ signal }) => chamar(api.POST("/api/v1/posicao", { body: corpo as S["PedidoPosicao"], signal })),
    // perfilParaApi omite campos em branco: sem nenhuma chave, não há o que posicionar.
    enabled: Object.keys(perfil).length > 0,
    placeholderData: keepPreviousData,
    ...SEM_RETRY,
  });
}

export interface CorpoPosicao {
  perfil: PerfilApi;
  filtros: FiltrosPosicao;
}

/**
 * Várias posições de uma vez (ex.: o mesmo perfil em cada UF comparada): uma consulta por corpo, com
 * a mesma chave de `usePosicao` (o cache é compartilhado). A falha de uma não derruba as outras.
 */
export function usePosicoes(corpos: readonly CorpoPosicao[]): UseQueryResult<S["RespostaPosicao"], ErroApi>[] {
  return useQueries({
    queries: corpos.map((corpo) => ({
      queryKey: ["posicao", chaveDoCorpo(corpo)],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        chamar(api.POST("/api/v1/posicao", { body: corpo as S["PedidoPosicao"], signal })),
      enabled: Object.keys(corpo.perfil).length > 0,
      placeholderData: keepPreviousData,
      ...SEM_RETRY,
    })),
  }) as UseQueryResult<S["RespostaPosicao"], ErroApi>[];
}

/** A posição do perfil ano a ano (POST /serie) para cada corpo; desligado com `ativo` falso. */
export function useSeriesDoUsuario(
  camada: IdCamada,
  corpos: readonly { perfil: PerfilApi; filtros: FiltrosSerie }[],
  ativo = true,
): UseQueryResult<S["SerieUsuario"], ErroApi>[] {
  return useQueries({
    queries: corpos.map((corpo) => ({
      queryKey: ["serie-usuario", camada, chaveDoCorpo(corpo)],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        chamar(api.POST("/api/v1/serie/{camada}", { params: { path: { camada } }, body: corpo as never, signal })) as Promise<
          S["SerieUsuario"]
        >,
      enabled: ativo && Object.keys(corpo.perfil).length > 0,
      placeholderData: keepPreviousData,
      ...SEM_RETRY,
    })),
  }) as UseQueryResult<S["SerieUsuario"], ErroApi>[];
}

/** Parâmetros que podem vir do perfil (UF, sexo, faixa etária): com algum deles, o pedido vai no corpo de um POST. */
const RECORTE_DO_PERFIL = ["uf", "sexo", "faixa_etaria"] as const;

/** Se o pedido leva recorte que pode vir do perfil: então não vai na query string (logs e proxies a gravam). */
export function levaRecorte(params: object): boolean {
  return RECORTE_DO_PERFIL.some((k) => (params as Record<string, unknown>)[k] != null);
}

/** Chave e função de uma distribuição: GET com cache HTTP sem recorte; POST (corpo) com recorte, chave só com o hash. */
function consultaDistribuicao(camada: IdCamada, params: ParamsDistribuicao) {
  const noCorpo = levaRecorte(params);
  return {
    queryKey: noCorpo ? ["distribuicoes-corpo", camada, chaveDoCorpo(params)] : ["distribuicoes", camada, params],
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      noCorpo
        ? chamar(api.POST("/api/v1/distribuicoes/{camada}", { params: { path: { camada } }, body: params as S["ParametrosDistribuicao"], signal }))
        : chamar(api.GET("/api/v1/distribuicoes/{camada}", { params: { path: { camada }, query: params }, signal })),
  };
}

export function useDistribuicao(
  camada: IdCamada,
  params: ParamsDistribuicao = {},
  opcoes: { enabled?: boolean } = {},
): UseQueryResult<S["Distribuicoes"], ErroApi> {
  return useQuery({
    ...consultaDistribuicao(camada, params),
    enabled: opcoes.enabled ?? true,
    ...SEM_RETRY,
  });
}

/** Várias distribuições da mesma camada (ex.: uma por faixa etária), cada uma com a chave de `useDistribuicao`. */
export function useDistribuicoes(camada: IdCamada, lista: readonly ParamsDistribuicao[]): UseQueryResult<S["Distribuicoes"], ErroApi>[] {
  return useQueries({
    queries: lista.map((params) => ({
      ...consultaDistribuicao(camada, params),
      ...SEM_RETRY,
    })),
  }) as UseQueryResult<S["Distribuicoes"], ErroApi>[];
}

export function useConcentracao(
  camada: IdCamada,
  params: ParamsConcentracao = {},
  opcoes: { enabled?: boolean } = {},
): UseQueryResult<S["Concentracao"], ErroApi> {
  return useQuery({
    queryKey: ["concentracao", camada, params],
    queryFn: ({ signal }) =>
      chamar(api.GET("/api/v1/concentracao/{camada}", { params: { path: { camada }, query: params }, signal })),
    enabled: opcoes.enabled ?? true,
    ...SEM_RETRY,
  });
}

/** Médias e medianas publicadas de todas as faixas etárias (nunca percentis), numa chamada GET. */
export function useReferencias(
  camada: IdCamada,
  params: ParamsReferencias = {},
  opcoes: { enabled?: boolean } = {},
): UseQueryResult<S["Referencias"], ErroApi> {
  const noCorpo = levaRecorte(params);
  return useQuery({
    queryKey: noCorpo ? ["referencias-corpo", camada, chaveDoCorpo(params)] : ["referencias", camada, params],
    queryFn: ({ signal }) =>
      noCorpo
        ? chamar(api.POST("/api/v1/referencias/{camada}", { params: { path: { camada } }, body: params as S["ParametrosReferencias"], signal }))
        : chamar(api.GET("/api/v1/referencias/{camada}", { params: { path: { camada }, query: params }, signal })),
    enabled: opcoes.enabled ?? true,
    ...SEM_RETRY,
  });
}

/** Sem perfil: GET com a métrica em cada UF/país. Com perfil: POST com a posição dele em cada um. */
export function useMapa(camada: IdCamada, params?: ParamsMapa): UseQueryResult<S["Mapa"], ErroApi>;
export function useMapa(
  camada: IdCamada,
  params: ParamsMapa,
  perfil: PerfilApi,
  filtros?: FiltrosPosicao,
  opcoes?: { enabled?: boolean },
): UseQueryResult<S["MapaUsuario"], ErroApi>;
export function useMapa(
  camada: IdCamada,
  params: ParamsMapa = {},
  perfil?: PerfilApi,
  filtros: FiltrosPosicao = {},
  opcoes: { enabled?: boolean } = {},
): UseQueryResult<S["Mapa"] | S["MapaUsuario"], ErroApi> {
  const corpo = perfil ? { perfil, filtros } : null;
  return useQuery<S["Mapa"] | S["MapaUsuario"], ErroApi>({
    // com perfil, só quando há o que posicionar (como em usePosicao)
    enabled: (opcoes.enabled ?? true) && (!corpo || Object.keys(corpo.perfil).length > 0),
    queryKey: corpo ? ["mapa-usuario", camada, chaveDoCorpo(corpo)] : ["mapa", camada, params],
    queryFn: ({ signal }) =>
      corpo
        ? (chamar(
            api.POST("/api/v1/mapa/{camada}", { params: { path: { camada } }, body: corpo as S["PedidoMapa"], signal }),
          ) as Promise<S["MapaUsuario"]>)
        : chamar(api.GET("/api/v1/mapa/{camada}", { params: { path: { camada }, query: params }, signal })),
    placeholderData: corpo ? keepPreviousData : undefined,
    ...SEM_RETRY,
  });
}

/** Sem perfil: GET com o limiar ano a ano. Com perfil: POST com a posição dele em cada ano. */
export function useSerie(camada: IdCamada, params?: ParamsSerie): UseQueryResult<S["Limiares"], ErroApi>;
export function useSerie(
  camada: IdCamada,
  params: ParamsSerie,
  perfil: PerfilApi,
  filtros?: FiltrosSerie,
): UseQueryResult<S["SerieUsuario"], ErroApi>;
export function useSerie(
  camada: IdCamada,
  params: ParamsSerie = {},
  perfil?: PerfilApi,
  filtros: FiltrosSerie = {},
): UseQueryResult<S["Limiares"] | S["SerieUsuario"], ErroApi> {
  const corpo = perfil ? { perfil, filtros } : null;
  return useQuery<S["Limiares"] | S["SerieUsuario"], ErroApi>({
    queryKey: corpo ? ["serie-usuario", camada, chaveDoCorpo(corpo)] : ["serie", camada, params],
    queryFn: ({ signal }) =>
      corpo
        ? (chamar(
            api.POST("/api/v1/serie/{camada}", { params: { path: { camada } }, // o openapi-fetch lê `ano?: null` de FiltrosSerie como `ano?: undefined`; o corpo segue o schema
            body: corpo as never,
            signal }),
          ) as Promise<S["SerieUsuario"]>)
        : chamar(api.GET("/api/v1/serie/{camada}", { params: { path: { camada }, query: params }, signal })),
    placeholderData: corpo ? keepPreviousData : undefined,
    ...SEM_RETRY,
  });
}

interface Metadados {
  camadas: S["Camada"][];
  fontes: S["FonteCatalogo"][];
  release: S["Release"];
}

function buscarMetadados(tipo: keyof Metadados, signal: AbortSignal): Promise<Metadados[keyof Metadados]> {
  switch (tipo) {
    case "camadas":
      return chamar(api.GET("/api/v1/metadados/camadas", { signal }));
    case "fontes":
      return chamar(api.GET("/api/v1/metadados/fontes", { signal }));
    case "release":
      return chamar(api.GET("/api/v1/metadados/release", { signal }));
  }
}

/** Metadados do release (camadas com anos e entradas, catálogo de fontes, versão). Mudam só no deploy. */
export function useMetadados<T extends keyof Metadados>(tipo: T): UseQueryResult<Metadados[T], ErroApi> {
  return useQuery<Metadados[T], ErroApi>({
    queryKey: ["metadados", tipo],
    queryFn: ({ signal }) => buscarMetadados(tipo, signal) as Promise<Metadados[T]>,
    staleTime: Number.POSITIVE_INFINITY,
    ...SEM_RETRY,
  });
}

/**
 * As 8 faixas mais altas de rendimento total do IRPF (Brasil), com as lacunas que a fonte deixa.
 * GET sem parâmetro e sem dado do perfil; muda só no deploy, então o cache não expira.
 */
export function useFaixasTopoIrpf(): UseQueryResult<S["FaixasTopo"], ErroApi> {
  return useQuery<S["FaixasTopo"], ErroApi>({
    queryKey: ["irpf", "faixas-topo"],
    queryFn: ({ signal }) => chamar(api.GET("/api/v1/irpf/faixas-topo", { signal })),
    staleTime: Number.POSITIVE_INFINITY,
    ...SEM_RETRY,
  });
}

/**
 * A lista de grandes fortunas da Forbes (GET /grandes-fortunas): sem parâmetro e sem dado do perfil;
 * muda só quando o release muda, então o cache não expira.
 */
export function useGrandesFortunas(): UseQueryResult<S["GrandesFortunas"], ErroApi> {
  return useQuery<S["GrandesFortunas"], ErroApi>({
    queryKey: ["grandes-fortunas"],
    queryFn: ({ signal }) => chamar(api.GET("/api/v1/grandes-fortunas", { signal })),
    staleTime: Number.POSITIVE_INFINITY,
    ...SEM_RETRY,
  });
}

/**
 * Comparações do perfil com a lista (POST /grandes-fortunas/comparacao). Mesmo padrão de `usePosicao`:
 * o perfil só vai no corpo, a chave de cache leva o hash dele e nada vai em URL. Desligado com o perfil vazio.
 */
export function useComparacaoFortunas(perfil: PerfilApi): UseQueryResult<S["RespostaComparacao"], ErroApi> {
  const corpo = { perfil };
  return useQuery<S["RespostaComparacao"], ErroApi>({
    queryKey: ["grandes-fortunas-comparacao", chaveDoCorpo(corpo)],
    queryFn: ({ signal }) =>
      chamar(api.POST("/api/v1/grandes-fortunas/comparacao", { body: corpo as S["PedidoComparacao"], signal })),
    enabled: Object.keys(perfil).length > 0,
    placeholderData: keepPreviousData,
    ...SEM_RETRY,
  });
}

/**
 * A régua de liquidez (GET /liquidez): marcos brasileiros, aplicações por centil de renda, os EUA e as lacunas.
 * Sem parâmetro e sem dado do perfil; muda só quando o release muda, então o cache não expira.
 */
export function useLiquidez(): UseQueryResult<S["Liquidez"], ErroApi> {
  return useQuery<S["Liquidez"], ErroApi>({
    queryKey: ["liquidez"],
    queryFn: ({ signal }) => chamar(api.GET("/api/v1/liquidez", { signal })),
    staleTime: Number.POSITIVE_INFINITY,
    ...SEM_RETRY,
  });
}

/**
 * Os investimentos do perfil diante da régua (POST /liquidez/comparacao). Mesmo padrão de `usePosicao`: o
 * perfil só vai no corpo, a chave de cache leva o hash dele e nada vai em URL. Desligado com o perfil vazio.
 */
export function useComparacaoLiquidez(perfil: PerfilApi): UseQueryResult<S["RespostaComparacaoLiquidez"], ErroApi> {
  const corpo = { perfil };
  return useQuery<S["RespostaComparacaoLiquidez"], ErroApi>({
    queryKey: ["liquidez-comparacao", chaveDoCorpo(corpo)],
    queryFn: ({ signal }) =>
      chamar(api.POST("/api/v1/liquidez/comparacao", { body: corpo as S["PedidoComparacaoLiquidez"], signal })),
    enabled: Object.keys(perfil).length > 0,
    placeholderData: keepPreviousData,
    ...SEM_RETRY,
  });
}
