/**
 * Cenários da aba Comparar: perfis derivados do perfil preenchido ("eu com +30% de renda", "casal").
 * Cada cenário guarda só o que muda (variação da renda, pessoas na família, UF); o resto vem do
 * perfil, e a posição de cada um é calculada pela API como a de qualquer perfil.
 *
 * Como o perfil, os cenários ficam só no sessionStorage desta aba do navegador e só vão para a URL
 * quando a pessoa compartilha "incluindo meus valores".
 */

import { UFS } from "@/lib/data/ufs";

import { LIMITES, type Perfil } from "./perfil";

export interface Cenario {
  id: string;
  nome: string;
  /** Variação, em %, da renda familiar e da renda pessoal (30 = +30%; -20 = −20%). */
  variacaoRenda: number;
  /** Pessoas na família no cenário; `null` = as do perfil. */
  pessoas: number | null;
  /** UF do cenário; `null` = a do perfil. */
  uf: string | null;
}

/** O perfil preenchido conta como o primeiro cenário ("Eu hoje"): até 2 derivados, 3 ao todo. */
export const MAX_CENARIOS_DERIVADOS = 2;
export const NOME_BASE = "Eu hoje";
export const MAX_NOME = 40;
export const VARIACAO_MIN = -90;
export const VARIACAO_MAX = 500;
export const PESSOAS_MAX = LIMITES.pessoas_na_familia.max;

export const CENARIOS_PADRAO: readonly Cenario[] = [
  { id: "mais-renda", nome: "Eu com +30% de renda", variacaoRenda: 30, pessoas: null, uf: null },
  { id: "casal", nome: "Casal", variacaoRenda: 0, pessoas: 2, uf: null },
];

const SIGLAS = new Set(UFS.map((u) => u.sigla));

/** Renda com a variação, em centavos inteiros (o mesmo arredondamento que o campo de moeda usa). */
function variar(renda: number | null, variacao: number): number | null {
  if (renda === null) return null;
  return Math.round(renda * (1 + variacao / 100) * 100) / 100;
}

/** O perfil do cenário: o preenchido, com as rendas variadas e as pessoas e a UF do cenário. */
export function perfilDoCenario(perfil: Perfil, cenario: Cenario): Perfil {
  return {
    ...perfil,
    renda_familiar_mensal: variar(perfil.renda_familiar_mensal, cenario.variacaoRenda),
    renda_pessoal_mensal: variar(perfil.renda_pessoal_mensal, cenario.variacaoRenda),
    pessoas_na_familia: cenario.pessoas ?? perfil.pessoas_na_familia,
    uf: cenario.uf ?? perfil.uf,
  };
}

/** "+30%", "−20%", "0%". */
export function textoVariacao(variacao: number): string {
  const abs = Math.abs(variacao).toLocaleString("pt-BR", { maximumFractionDigits: 0 });
  if (variacao > 0) return `+${abs}%`;
  if (variacao < 0) return `−${abs}%`;
  return "0%";
}

/** O que o cenário muda em relação ao perfil, numa linha: "renda +30%", "renda igual · 2 pessoas · PE". */
export function descreverCenario(cenario: Cenario): string {
  const partes = [cenario.variacaoRenda === 0 ? "renda igual" : `renda ${textoVariacao(cenario.variacaoRenda)}`];
  if (cenario.pessoas !== null) partes.push(cenario.pessoas === 1 ? "1 pessoa na família" : `${cenario.pessoas} pessoas na família`);
  if (cenario.uf !== null) partes.push(`UF ${cenario.uf}`);
  return partes.join(" · ");
}

function inteiroEntre(v: unknown, min: number, max: number): number | null {
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null;
}

/** Um cenário lido de fora (sessionStorage, link): o que não for válido descarta o cenário inteiro. */
function lerCenario(bruto: unknown, i: number): Cenario | null {
  if (typeof bruto !== "object" || bruto === null) return null;
  const o = bruto as Record<string, unknown>;
  const nome = typeof o.nome === "string" ? o.nome.trim().slice(0, MAX_NOME) : "";
  const variacao = inteiroEntre(o.variacaoRenda, VARIACAO_MIN, VARIACAO_MAX);
  // `undefined` = valor inválido (descarta o cenário); `null` = "o do perfil"
  const pessoas = o.pessoas === null ? null : (inteiroEntre(o.pessoas, 1, PESSOAS_MAX) ?? undefined);
  const uf = o.uf === null ? null : typeof o.uf === "string" && SIGLAS.has(o.uf) ? o.uf : undefined;
  if (!nome || variacao === null || pessoas === undefined || uf === undefined) return null;
  const id = typeof o.id === "string" && /^[a-z0-9-]{1,32}$/.test(o.id) ? o.id : `cenario-${i + 1}`;
  return { id, nome, variacaoRenda: variacao, pessoas, uf };
}

/** Lista de cenários lida de fora; `null` se não for uma lista. Ids repetidos ficam com o primeiro. */
export function lerCenarios(bruto: unknown): Cenario[] | null {
  if (!Array.isArray(bruto)) return null;
  const lidos: Cenario[] = [];
  for (const [i, item] of bruto.slice(0, MAX_CENARIOS_DERIVADOS).entries()) {
    const c = lerCenario(item, i);
    if (c && !lidos.some((x) => x.id === c.id)) lidos.push(c);
  }
  return lidos;
}

export function cenariosSaoPadrao(cenarios: readonly Cenario[]): boolean {
  return JSON.stringify(cenarios) === JSON.stringify(CENARIOS_PADRAO);
}

export const CHAVE_CENARIOS = "calculadora-social:cenarios:v1";

/** Cenários salvos nesta aba do navegador; os padrão se não há, se estão corrompidos ou sem storage. */
export function carregarCenarios(storage: Pick<Storage, "getItem"> | undefined): Cenario[] {
  try {
    const texto = storage?.getItem(CHAVE_CENARIOS);
    return (texto ? lerCenarios(JSON.parse(texto)) : null) ?? [...CENARIOS_PADRAO];
  } catch {
    return [...CENARIOS_PADRAO];
  }
}

/** Grava os cenários só quando a pessoa os mudou; nos padrão, apaga a chave. */
export function salvarCenarios(storage: Pick<Storage, "setItem" | "removeItem"> | undefined, cenarios: readonly Cenario[]): void {
  try {
    if (cenariosSaoPadrao(cenarios)) storage?.removeItem(CHAVE_CENARIOS);
    else storage?.setItem(CHAVE_CENARIOS, JSON.stringify(cenarios));
  } catch {
    // sem storage: os cenários seguem em memória
  }
}

/** Um id ainda não usado, para um cenário novo. */
export function novoIdCenario(cenarios: readonly Cenario[]): string {
  for (let i = 1; ; i++) {
    const id = `cenario-${i}`;
    if (!cenarios.some((c) => c.id === id)) return id;
  }
}
