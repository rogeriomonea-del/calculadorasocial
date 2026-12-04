import dados from "./ufs.json";

/** Uma unidade da federação, como vem de `data/release/<ACTIVE>/ufs.parquet` (via `pnpm gen:ufs`). */
export interface Uf {
  codigo: string;
  sigla: string;
  nome: string;
  regiao: string;
}

export const UFS: readonly Uf[] = dados.ufs;

/** UFs em ordem alfabética de nome (pt-BR), para listas de escolha. */
export const UFS_POR_NOME: readonly Uf[] = [...UFS].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

export const PROVENIENCIA_UFS = {
  release: dados.release,
  datasetId: dados.dataset_id,
  anoRef: dados.ano_ref,
  fonte: dados.fonte,
  url: dados.url,
} as const;

/** Minúsculas, sem acento e sem espaços nas pontas: "  São Paulo" → "sao paulo". */
export function normalizarBusca(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

/**
 * Relevância de uma UF para o termo buscado, de 0 (não aparece) a 1. Sigla exata vence; depois
 * nome que começa pelo termo, palavra do nome que começa pelo termo e, por fim, termo no meio do
 * nome. Ignora acentos e caixa: "sao", "SÃO" e "sp" encontram São Paulo.
 */
export function relevanciaUf(uf: Pick<Uf, "sigla" | "nome">, termo: string): number {
  const t = normalizarBusca(termo);
  if (t === "") return 1;
  const sigla = normalizarBusca(uf.sigla);
  const nome = normalizarBusca(uf.nome);
  if (sigla === t) return 1;
  if (nome.startsWith(t)) return 0.9;
  if (nome.split(/\s+/).some((palavra) => palavra.startsWith(t))) return 0.8;
  if (t.length <= 2 && sigla.startsWith(t)) return 0.7;
  if (nome.includes(t)) return 0.5;
  return 0;
}

export function filtrarUfs(termo: string, ufs: readonly Uf[] = UFS_POR_NOME): Uf[] {
  return ufs
    .map((uf) => ({ uf, nota: relevanciaUf(uf, termo) }))
    .filter((x) => x.nota > 0)
    .sort((a, b) => b.nota - a.nota)
    .map((x) => x.uf);
}

export function ufPorSigla(sigla: string): Uf | undefined {
  return UFS.find((uf) => uf.sigla === sigla.toUpperCase());
}

/**
 * A preposição de cada UF, contraída com o artigo que o nome pede: "no Maranhão", "na Bahia",
 * "em São Paulo". Por sigla; o resto da frase vem de `emUf` e `deUf`.
 */
const ARTIGO_UF: Record<string, "o" | "a" | ""> = {
  AC: "o", AL: "", AP: "o", AM: "o", BA: "a", CE: "o", DF: "o", ES: "o", GO: "", MA: "o", MT: "", MS: "", MG: "",
  PA: "o", PB: "a", PR: "o", PE: "", PI: "o", RJ: "o", RN: "o", RS: "o", RO: "", RR: "", SC: "", SP: "", SE: "", TO: "o",
};

function artigoDe(nomeOuSigla: string): "o" | "a" | "" | undefined {
  const uf = ufPorSigla(nomeOuSigla) ?? UFS.find((u) => u.nome === nomeOuSigla);
  return uf ? ARTIGO_UF[uf.sigla] : undefined;
}

/** "Maranhão" → "no Maranhão"; "Bahia" → "na Bahia"; "São Paulo" → "em São Paulo"; nome desconhecido → "em <nome>". */
export function emUf(nome: string): string {
  const artigo = artigoDe(nome);
  return `${artigo === "o" ? "no" : artigo === "a" ? "na" : "em"} ${nome}`;
}

/** "Rio Grande do Sul" → "do Rio Grande do Sul"; "Bahia" → "da Bahia"; "São Paulo" → "de São Paulo". */
export function deUf(nome: string): string {
  const artigo = artigoDe(nome);
  return `${artigo === "o" ? "do" : artigo === "a" ? "da" : "de"} ${nome}`;
}
