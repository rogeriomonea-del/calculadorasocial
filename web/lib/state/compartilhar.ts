/**
 * Link de compartilhamento. Por padrão leva só o caminho da aba e os filtros (a query string da
 * página, que nunca tem valores). Só quando a pessoa marca "incluir meus valores" o perfil e os
 * cenários entram — no fragmento (`#valores=…`), que o navegador não envia ao servidor em
 * requisição nenhuma. Ao abrir um link assim, a página lê o fragmento, grava o perfil no
 * sessionStorage e apaga o fragmento da barra de endereço.
 */

import { cenariosSaoPadrao, lerCenarios, type Cenario } from "./cenarios";
import { CAMPOS_PERFIL, lerPerfil, NOME_CAMPO, perfilParaApi, perfilVazio, type CampoPerfil, type Perfil } from "./perfil";

const PREFIXO = "#valores=";

function paraBase64Url(texto: string): string {
  const bytes = new TextEncoder().encode(texto);
  let binario = "";
  for (const b of bytes) binario += String.fromCharCode(b);
  return btoa(binario).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function deBase64Url(texto: string): string {
  const b64 = texto.replace(/-/g, "+").replace(/_/g, "/");
  const binario = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(binario, (c) => c.charCodeAt(0)));
}

export interface ValoresCompartilhados {
  perfil: Perfil;
  /** `null` quando o link não traz cenários (os da aba Comparar ficam como estão). */
  cenarios: Cenario[] | null;
}

/** O fragmento com os valores: só os campos preenchidos e válidos e, se mudaram, os cenários. */
export function fragmentoDosValores(perfil: Perfil, cenarios: readonly Cenario[]): string {
  const dados: { p: Partial<Perfil>; c?: readonly Cenario[] } = { p: perfilParaApi(perfil) as Partial<Perfil> };
  if (!cenariosSaoPadrao(cenarios)) dados.c = cenarios;
  return `${PREFIXO}${paraBase64Url(JSON.stringify(dados))}`;
}

/**
 * O link da página atual: `base` é a URL sem fragmento (origem + caminho + filtros). Com
 * `incluirValores` e um perfil preenchido, acrescenta o fragmento com os valores.
 */
export function linkCompartilhado(base: string, incluirValores: boolean, perfil: Perfil, cenarios: readonly Cenario[]): string {
  const semFragmento = base.split("#")[0]!;
  if (!incluirValores || perfilVazio(perfil)) return semFragmento;
  return `${semFragmento}${fragmentoDosValores(perfil, cenarios)}`;
}

/** Lê os valores de um fragmento `#valores=…`; `null` se não houver ou se estiver corrompido. */
export function lerValoresDoFragmento(fragmento: string): ValoresCompartilhados | null {
  if (!fragmento.startsWith(PREFIXO)) return null;
  try {
    const dados = JSON.parse(deBase64Url(fragmento.slice(PREFIXO.length))) as { p?: unknown; c?: unknown };
    const perfil = lerPerfil(dados.p);
    if (perfilVazio(perfil)) return null;
    return { perfil, cenarios: dados.c === undefined ? null : lerCenarios(dados.c) };
  } catch {
    return null;
  }
}

/** O que o link vai levar, para a caixa "incluir meus valores": os nomes dos campos preenchidos. */
export function camposIncluidos(perfil: Perfil, cenarios: readonly Cenario[]): string[] {
  const corpo = perfilParaApi(perfil);
  const nomes = CAMPOS_PERFIL.filter((c) => c in corpo).map((c: CampoPerfil) => NOME_CAMPO[c]);
  if (nomes.length && !cenariosSaoPadrao(cenarios)) nomes.push("os cenários da aba Comparar");
  return nomes;
}
