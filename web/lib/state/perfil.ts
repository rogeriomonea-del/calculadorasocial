/**
 * Perfil digitado pela pessoa: só em memória e no sessionStorage desta aba do navegador. Nunca vai
 * para a URL (salvo quando a pessoa pede para compartilhar com os valores) nem para log; para a API,
 * só no corpo de POST.
 *
 * Os limites espelham `api/app/schemas/posicao.py` (Perfil): o cliente recusa antes o que a API
 * recusaria com 422, e campo em branco é `null` (a API o trata como "não informado" e desliga as
 * camadas que dependem dele, com "preencha X para ver isto").
 */

import type { components } from "@/lib/api/client";
import { UFS } from "@/lib/data/ufs";

export type PerfilApi = components["schemas"]["Perfil"];
export type Sexo = "masculino" | "feminino";

/** Nível de instrução, nas categorias do IBGE. Nenhuma camada da API usa a escolaridade ainda. */
export const ESCOLARIDADES = [
  { valor: "sem_instrucao", rotulo: "Sem instrução" },
  { valor: "fundamental_incompleto", rotulo: "Fundamental incompleto" },
  { valor: "fundamental_completo", rotulo: "Fundamental completo" },
  { valor: "medio_incompleto", rotulo: "Médio incompleto" },
  { valor: "medio_completo", rotulo: "Médio completo" },
  { valor: "superior_incompleto", rotulo: "Superior incompleto" },
  { valor: "superior_completo", rotulo: "Superior completo" },
] as const;
export type Escolaridade = (typeof ESCOLARIDADES)[number]["valor"];

export interface Perfil {
  renda_familiar_mensal: number | null;
  renda_pessoal_mensal: number | null;
  pessoas_na_familia: number | null;
  idade: number | null;
  sexo: Sexo | null;
  uf: string | null;
  escolaridade: Escolaridade | null;
  bens: number | null;
  /** Aplicações financeiras e saldo em conta; só a aba Investimentos o usa (não é uma camada). */
  investimentos: number | null;
  dividas: number | null;
}

export type CampoPerfil = keyof Perfil;

export const PERFIL_VAZIO: Perfil = {
  renda_familiar_mensal: null,
  renda_pessoal_mensal: null,
  pessoas_na_familia: null,
  idade: null,
  sexo: null,
  uf: null,
  escolaridade: null,
  bens: null,
  investimentos: null,
  dividas: null,
};

export const CAMPOS_PERFIL = Object.keys(PERFIL_VAZIO) as CampoPerfil[];

/** Limites da API (inclusive), por campo. */
export const LIMITES = {
  renda_familiar_mensal: { min: 0, max: 1e10 },
  renda_pessoal_mensal: { min: 0, max: 1e10 },
  pessoas_na_familia: { min: 1, max: 30 },
  idade: { min: 0, max: 120 },
  bens: { min: 0, max: 1e13 },
  investimentos: { min: 0, max: 1e13 },
  dividas: { min: 0, max: 1e13 },
} as const satisfies Partial<Record<CampoPerfil, { min: number; max: number }>>;

type CampoNumerico = keyof typeof LIMITES;
const INTEIROS: readonly CampoNumerico[] = ["pessoas_na_familia", "idade"];
const SIGLAS = new Set(UFS.map((u) => u.sigla));
const VALORES_ESCOLARIDADE = new Set<string>(ESCOLARIDADES.map((e) => e.valor));

/** Nome legível de cada campo, como a API usa em "preencha X para ver isto". */
export const NOME_CAMPO: Record<CampoPerfil, string> = {
  renda_familiar_mensal: "renda familiar mensal",
  renda_pessoal_mensal: "renda pessoal mensal",
  pessoas_na_familia: "pessoas na família",
  idade: "idade",
  sexo: "sexo",
  uf: "UF",
  escolaridade: "escolaridade",
  bens: "bens e direitos",
  investimentos: "investimentos",
  dividas: "dívidas",
};

function erroNumerico(campo: CampoNumerico, v: number): string | null {
  const { min, max } = LIMITES[campo];
  if (!Number.isFinite(v)) return "deve ser um número";
  if (INTEIROS.includes(campo) && !Number.isInteger(v)) return "deve ser um número inteiro";
  if (v < min) return `deve ser no mínimo ${min.toLocaleString("pt-BR")}`;
  if (v > max) return `deve ser no máximo ${max.toLocaleString("pt-BR")}`;
  return null;
}

/** Um erro por campo preenchido com valor que a API recusaria; campo em branco nunca é erro. */
export function validarPerfil(perfil: Perfil): Partial<Record<CampoPerfil, string>> {
  const erros: Partial<Record<CampoPerfil, string>> = {};
  for (const campo of Object.keys(LIMITES) as CampoNumerico[]) {
    const v = perfil[campo];
    if (v === null) continue;
    const erro = erroNumerico(campo, v);
    if (erro) erros[campo] = erro;
  }
  if (perfil.uf !== null && !SIGLAS.has(perfil.uf)) erros.uf = "UF inexistente";
  if (perfil.sexo !== null && perfil.sexo !== "masculino" && perfil.sexo !== "feminino") erros.sexo = "opção inválida";
  if (perfil.escolaridade !== null && !VALORES_ESCOLARIDADE.has(perfil.escolaridade)) {
    erros.escolaridade = "opção inválida";
  }
  return erros;
}

/**
 * Corpo `perfil` da API: só os campos preenchidos e válidos (os inválidos ficam de fora, como se
 * estivessem em branco, e o formulário mostra o erro). A ordem das chaves é fixa, para que o mesmo
 * perfil dê sempre o mesmo corpo (e a mesma chave de cache).
 */
export function perfilParaApi(perfil: Perfil): PerfilApi {
  const erros = validarPerfil(perfil);
  const corpo: Record<string, unknown> = {};
  for (const campo of CAMPOS_PERFIL) {
    const v = perfil[campo];
    if (v !== null && !erros[campo]) corpo[campo] = v;
  }
  return corpo as PerfilApi;
}

export function perfilVazio(perfil: Perfil): boolean {
  return CAMPOS_PERFIL.every((c) => perfil[c] === null);
}

/** Lê um perfil desconhecido (do sessionStorage): campo com tipo ou valor errado vira `null`. */
export function lerPerfil(bruto: unknown): Perfil {
  if (typeof bruto !== "object" || bruto === null) return PERFIL_VAZIO;
  const o = bruto as Record<string, unknown>;
  const candidato: Perfil = { ...PERFIL_VAZIO };
  for (const campo of Object.keys(LIMITES) as CampoNumerico[]) {
    const v = o[campo];
    if (typeof v === "number" && erroNumerico(campo, v) === null) candidato[campo] = v;
  }
  if (typeof o.uf === "string" && SIGLAS.has(o.uf)) candidato.uf = o.uf;
  if (o.sexo === "masculino" || o.sexo === "feminino") candidato.sexo = o.sexo;
  if (typeof o.escolaridade === "string" && VALORES_ESCOLARIDADE.has(o.escolaridade)) {
    candidato.escolaridade = o.escolaridade as Escolaridade;
  }
  return candidato;
}

export const CHAVE_SESSAO = "calculadora-social:perfil:v1";

/** Perfil salvo nesta aba do navegador; vazio se não há, se está corrompido ou sem storage. */
export function carregarPerfil(storage: Pick<Storage, "getItem"> | undefined): Perfil {
  try {
    const texto = storage?.getItem(CHAVE_SESSAO);
    return texto ? lerPerfil(JSON.parse(texto)) : PERFIL_VAZIO;
  } catch {
    return PERFIL_VAZIO;
  }
}

/** Grava (ou apaga, se vazio) o perfil no sessionStorage. Falha de storage é ignorada. */
export function salvarPerfil(storage: Pick<Storage, "setItem" | "removeItem"> | undefined, perfil: Perfil): void {
  try {
    if (perfilVazio(perfil)) storage?.removeItem(CHAVE_SESSAO);
    else storage?.setItem(CHAVE_SESSAO, JSON.stringify(perfil));
  } catch {
    // modo privado sem storage ou cota cheia: o perfil segue em memória
  }
}

/**
 * Hash estável e não reversível de um texto (cyrb53), para chaves de cache: a chave de uma consulta
 * com o perfil não carrega os valores, que assim não aparecem em ferramentas de depuração nem em log.
 */
export function hashEstavel(texto: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
