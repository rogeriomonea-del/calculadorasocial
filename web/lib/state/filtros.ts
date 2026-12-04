/**
 * Filtros da página, na URL (nuqs). A URL carrega só filtros — nunca valores digitados no perfil.
 * Valores padrão não aparecem na URL (`clearOnDefault`), e valor inválido na URL cai no padrão.
 *
 * A aba é o caminho (`/brasil`, `/por-uf`…), não um parâmetro: `hrefDaAba` monta caminho + filtros.
 */

import {
  createLoader,
  createParser,
  createSerializer,
  parseAsInteger,
  parseAsStringLiteral,
  type inferParserType,
} from "nuqs/server";

import { UFS } from "@/lib/data/ufs";

export const RECORTES = ["br", "uf", "comparar"] as const;
export const UNIDADES = ["per-capita", "domiciliar", "pessoal"] as const;
export const CONCEITOS_IR = ["RTB", "RB1", "RB2", "RB3", "RB4", "RB5", "RB6", "RB7", "RB8", "RB9", "RB10"] as const;
/** "total" = ambos os sexos: a célula publicada da PNADC com homens e mulheres (`filtros.recorte.sexo`). */
export const SEXOS_FILTRO = ["masculino", "feminino", "total"] as const;
/** Só dólares: as distribuições americanas vêm da API em US$; a escolha é a conversão (PPC ou câmbio). */
export const MOEDAS = ["usd-ppc", "usd-cambio"] as const;
export const ESCALAS = ["linear", "log"] as const;
export const MODOS = ["percentil", "acima", "cem"] as const;

export type Recorte = (typeof RECORTES)[number];
export type UnidadeRenda = (typeof UNIDADES)[number];
export type ConceitoIR = (typeof CONCEITOS_IR)[number];
export type MoedaFiltro = (typeof MOEDAS)[number];
export type Escala = (typeof ESCALAS)[number];
export type ModoExibicao = (typeof MODOS)[number];

/** Faixas etárias da PNADC, como a API as nomeia (`faixa_pnadc` em api/app/engine/camadas/_comum.py). */
export const FAIXAS_PNADC = ["14-17", "18-24", "25-34", "35-44", "45-54", "55-64", "65+"] as const;
export type FaixaPnadc = (typeof FAIXAS_PNADC)[number];

/**
 * Uma idade dentro da faixa da PNADC (o início dela), para pedir à API a posição "como se" a pessoa
 * tivesse aquela idade: a API escolhe a faixa pela idade. 14 cai em 0-17 na renda per capita e em
 * 14-17 na renda pessoal.
 */
export function idadeDaFaixaPnadc(faixa: FaixaPnadc): number {
  return Number.parseInt(faixa, 10);
}

/** Faixas etárias do SCF (idade de quem chefia a família), como a API as nomeia (`faixa_scf`). */
export const FAIXAS_SCF = ["<35", "35-44", "45-54", "55-64", "65-74", "75+"] as const;
export type FaixaScf = (typeof FAIXAS_SCF)[number];

/** A faixa do SCF de uma idade, com os mesmos limites de `faixa_scf` da API. */
export function faixaScfDaIdade(idade: number): FaixaScf {
  const limites: [number, FaixaScf][] = [
    [35, "<35"],
    [45, "35-44"],
    [55, "45-54"],
    [65, "55-64"],
    [75, "65-74"],
  ];
  return limites.find(([limite]) => idade < limite)?.[1] ?? "75+";
}

/** "<35" → "menos de 35 anos"; "75+" → "75 anos ou mais"; "35-44" → "35 a 44 anos". */
export function rotuloFaixa(faixa: string): string {
  if (faixa.startsWith("<")) return `menos de ${faixa.slice(1)} anos`;
  if (faixa.endsWith("+")) return `${faixa.slice(0, -1)} anos ou mais`;
  return `${faixa.replace("-", " a ")} anos`;
}

export const ANO_MIN = 1960;
export const ANO_MAX = 2100;
export const MAX_UFS_COMPARADAS = 3;

/** Faixa etária como as fontes a escrevem: "35-44", "<35", "65+". Até 8 caracteres (limite da API). */
const PADRAO_FAIXA = /^(?:\d{1,3}-\d{1,3}|<\d{1,3}|\d{1,3}\+)$/;
const SIGLAS = new Set(UFS.map((u) => u.sigla));

const parseAsFaixa = createParser({
  parse: (v: string) => (v.length <= 8 && PADRAO_FAIXA.test(v) ? v : null),
  serialize: (v: string) => v,
});

const parseAsUf = createParser({
  parse: (v: string) => (SIGLAS.has(v.toUpperCase()) ? v.toUpperCase() : null),
  serialize: (v: string) => v,
});

/** Até três UFs distintas, separadas por vírgula; siglas inválidas são descartadas. */
const parseAsUfs = createParser<string[]>({
  parse: (v: string) => {
    const lista = [...new Set(v.split(",").map((s) => s.trim().toUpperCase()).filter((s) => SIGLAS.has(s)))];
    return lista.length ? lista.slice(0, MAX_UFS_COMPARADAS) : null;
  },
  serialize: (v: string[]) => v.join(","),
  eq: (a, b) => a.length === b.length && a.every((s, i) => s === b[i]),
});

const parseAsAno = createParser({
  parse: (v: string) => {
    const n = parseAsInteger.parse(v);
    return n !== null && n >= ANO_MIN && n <= ANO_MAX ? n : null;
  },
  serialize: (v: number) => String(v),
});

/** Parsers dos filtros. Os sem `withDefault` valem `null` quando ausentes (= "o padrão da camada"). */
export const PARSERS_FILTROS = {
  ano: parseAsAno,
  recorte: parseAsStringLiteral(RECORTES).withDefault("br"),
  uf: parseAsUf,
  ufs: parseAsUfs.withDefault([]),
  unidade: parseAsStringLiteral(UNIDADES).withDefault("per-capita"),
  conceito: parseAsStringLiteral(CONCEITOS_IR).withDefault("RB4"),
  faixa: parseAsFaixa,
  sexo: parseAsStringLiteral(SEXOS_FILTRO),
  moeda: parseAsStringLiteral(MOEDAS).withDefault("usd-ppc"),
  escala: parseAsStringLiteral(ESCALAS).withDefault("linear"),
  modo: parseAsStringLiteral(MODOS).withDefault("percentil"),
};

/**
 * Abas cujos gráficos cobrem várias ordens de grandeza (renda de declarantes, bens) abrem em escala
 * log: só o padrão da escala muda, e "linear" passa a ir para a URL.
 */
export const PARSERS_ESCALA_LOG: typeof PARSERS_FILTROS = {
  ...PARSERS_FILTROS,
  escala: parseAsStringLiteral(ESCALAS).withDefault("log") as unknown as typeof PARSERS_FILTROS.escala,
};

export type Filtros = inferParserType<typeof PARSERS_FILTROS>;
export type NomeFiltro = keyof Filtros;
export const NOMES_FILTROS = Object.keys(PARSERS_FILTROS) as NomeFiltro[];

/** Opções comuns a `useQueryStates` e ao serializador: padrões somem da URL. */
export const OPCOES_URL = { clearOnDefault: true, history: "replace", scroll: false } as const;

/** Lê os filtros de uma query string (ou URLSearchParams); chaves desconhecidas são ignoradas. */
export const lerFiltros = createLoader(PARSERS_FILTROS);

/** Query string (com "?", ou "" se tudo no padrão) dos filtros dados, sem os padrões. */
export const serializarFiltros = createSerializer(PARSERS_FILTROS, { clearOnDefault: true });

export const FILTROS_PADRAO: Filtros = lerFiltros("");

/** Caminho da aba com os filtros atuais: `hrefDaAba("/brasil", { ano: 2024 })` → "/brasil?ano=2024". */
export function hrefDaAba(caminho: string, filtros: Partial<Filtros>): string {
  return serializarFiltros(caminho, filtros);
}

/** Conversão PPC/câmbio que a API usa nas camadas dos EUA. */
export function conversaoEua(moeda: MoedaFiltro): "ppc" | "cambio" {
  return moeda === "usd-cambio" ? "cambio" : "ppc";
}

/** O ano escolhido, se a aba tem dados nele; senão `null` (= o mais recente). */
export function anoValido(ano: number | null, disponiveis: readonly number[]): number | null {
  return ano !== null && disponiveis.includes(ano) ? ano : null;
}
