/**
 * Erro da API no formato único `{codigo, mensagem, detalhe, camada}`, mais o que o navegador sabe:
 * se a requisição nem chegou (rede) ou qual status voltou. Nenhum erro carrega valores do perfil.
 */

import type { components } from "./client";

type CorpoErro = components["schemas"]["Erro"];

export class ErroApi extends Error {
  readonly tipo: "rede" | "http";
  readonly status: number | null;
  readonly codigo: string;
  readonly detalhe: CorpoErro["detalhe"];
  readonly camada: string | null;

  constructor(dados: {
    tipo: "rede" | "http";
    status: number | null;
    codigo: string;
    mensagem: string;
    detalhe?: CorpoErro["detalhe"];
    camada?: string | null;
  }) {
    super(dados.mensagem);
    this.name = "ErroApi";
    this.tipo = dados.tipo;
    this.status = dados.status;
    this.codigo = dados.codigo;
    this.detalhe = dados.detalhe ?? null;
    this.camada = dados.camada ?? null;
  }

  /** A API não está respondendo: rede, proxy sem destino (5xx) ou release não carregado (503). */
  get apiFora(): boolean {
    return this.tipo === "rede" || (this.status !== null && this.status >= 500);
  }
}

function corpoNoFormatoUnico(corpo: unknown): corpo is CorpoErro {
  if (typeof corpo !== "object" || corpo === null) return false;
  const o = corpo as Record<string, unknown>;
  return typeof o.codigo === "string" && typeof o.mensagem === "string";
}

/** ErroApi de uma resposta não-2xx; corpo fora do formato único (ex.: proxy sem API) vira genérico. */
export function erroDaResposta(status: number, corpo: unknown): ErroApi {
  if (corpoNoFormatoUnico(corpo)) {
    return new ErroApi({
      tipo: "http",
      status,
      codigo: corpo.codigo,
      mensagem: corpo.mensagem,
      detalhe: corpo.detalhe,
      camada: corpo.camada,
    });
  }
  return new ErroApi({
    tipo: "http",
    status,
    codigo: status >= 500 ? "api_indisponivel" : "erro_http",
    mensagem: status >= 500 ? "a API não respondeu" : `a API respondeu com status ${status}`,
  });
}

/** ErroApi de uma falha antes da resposta (rede, CORS, requisição abortada pelo navegador). */
export function erroDeRede(): ErroApi {
  return new ErroApi({ tipo: "rede", status: null, codigo: "sem_conexao", mensagem: "sem conexão com a API" });
}

/**
 * Executa uma chamada do openapi-fetch e devolve `data`, ou lança ErroApi. Cancelamento (AbortError)
 * passa adiante como está: o TanStack Query o trata como cancelamento, não como erro.
 */
export async function chamar<T>(
  requisicao: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let r: { data?: T; error?: unknown; response: Response };
  try {
    r = await requisicao;
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw erroDeRede();
  }
  if (!r.response.ok || r.data === undefined) throw erroDaResposta(r.response.status, r.error);
  return r.data;
}

export function ehErroApi(e: unknown): e is ErroApi {
  return e instanceof ErroApi;
}
