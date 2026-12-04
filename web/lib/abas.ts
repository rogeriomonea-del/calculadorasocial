/**
 * As 12 abas do produto: caminho, título, camadas da API que cada uma mostra e os filtros que usa (a
 * barra de filtros mostra só esses). "/" é o Resumo.
 */

import { PARSERS_ESCALA_LOG, PARSERS_FILTROS, type Escala, type NomeFiltro } from "@/lib/state/filtros";

export const CAMADAS = [
  "br_populacao_pc",
  "br_populacao_pessoal",
  "br_condicional",
  "br_irpf",
  "br_patrimonio_fiscal",
  "eua_renda",
  "eua_patrimonio",
  "mundo_bem_estar",
  "benchmarks",
] as const;
export type IdCamada = (typeof CAMADAS)[number];

/** Filtros que aparecem na barra (uf e ufs vêm junto do recorte). */
export type FiltroDaBarra = Exclude<NomeFiltro, "uf" | "ufs">;

export interface Aba {
  slug: string;
  caminho: string;
  titulo: string;
  /** O que a aba mostra, numa linha (usado na paleta de comandos). */
  resumo: string;
  camadas: readonly IdCamada[];
  /** Camadas cujos anos o filtro "Ano" oferece (padrão: todas as da aba). */
  anosDe?: readonly IdCamada[];
  filtros: readonly FiltroDaBarra[];
  /**
   * Rótulo da opção padrão do filtro "Ano" quando o padrão da API não é o maior ano da camada (ex.:
   * no mundo, 2025 e 2026 são projeções e a API usa o último ano observado). Sem ele: "Mais recente (N)".
   */
  rotuloAnoPadrao?: string;
  /** Escala dos gráficos quando a URL não diz (padrão: linear). */
  escalaPadrao?: Escala;
}

export const ABAS: readonly Aba[] = [
  {
    slug: "resumo",
    caminho: "/",
    titulo: "Resumo",
    resumo: "A sua posição principal e um cartão por camada, com o universo e o ano de cada uma.",
    camadas: CAMADAS,
    filtros: ["modo"],
  },
  {
    slug: "brasil",
    caminho: "/brasil",
    titulo: "Brasil",
    resumo: "Renda per capita e pessoal na população, curva de distribuição, Lorenz e série de 2012 a 2025.",
    camadas: ["br_populacao_pc", "br_populacao_pessoal"],
    filtros: ["ano", "recorte", "unidade", "escala", "modo"],
  },
  {
    slug: "por-uf",
    caminho: "/por-uf",
    titulo: "Por UF",
    resumo: "Mapa e ranking das UFs, e até 3 UFs lado a lado.",
    camadas: ["br_populacao_pc", "br_populacao_pessoal"],
    filtros: ["ano", "recorte", "unidade", "modo"],
  },
  {
    slug: "declarantes-ir",
    caminho: "/declarantes-ir",
    titulo: "Declarantes de IR",
    resumo: "Posição entre declarantes de IRPF por conceito de renda, no Brasil e na UF, com zoom no topo.",
    camadas: ["br_irpf"],
    filtros: ["ano", "recorte", "conceito", "escala", "modo"],
    escalaPadrao: "log",
  },
  {
    slug: "patrimonio",
    caminho: "/patrimonio",
    titulo: "Patrimônio",
    resumo: "Bens declarados ao IRPF (2021), patrimônio líquido e dívidas, e a comparação com os EUA por idade.",
    camadas: ["br_patrimonio_fiscal", "eua_patrimonio", "benchmarks"],
    // o ano escolhido vale para os bens declarados no Brasil; o SCF e as referências têm ano próprio
    anosDe: ["br_patrimonio_fiscal"],
    filtros: ["ano", "faixa", "escala", "modo"],
    escalaPadrao: "log",
  },
  {
    slug: "investimentos",
    caminho: "/investimentos",
    titulo: "Investimentos",
    resumo: "Quanto do seu patrimônio é dinheiro de verdade: a régua brasileira de aplicações, os marcos e a comparação com os EUA.",
    // a régua não é uma camada de distribuição: não há percentil nem filtros
    camadas: [],
    filtros: [],
  },
  {
    slug: "idade-e-perfil",
    caminho: "/idade-e-perfil",
    titulo: "Idade e perfil",
    resumo: "Posição entre pessoas da mesma idade, sexo e UF, e valores de referência por idade.",
    camadas: ["br_condicional", "benchmarks"],
    filtros: ["unidade", "faixa", "sexo", "modo"],
  },
  {
    slug: "eua",
    caminho: "/eua",
    titulo: "EUA",
    resumo: "Renda domiciliar e patrimônio entre famílias americanas, em dólares por PPC ou câmbio.",
    camadas: ["eua_renda", "eua_patrimonio"],
    // o ano escolhido vale para a renda (Census, desde 1967); o SCF só tem 2025
    anosDe: ["eua_renda"],
    filtros: ["ano", "moeda", "escala", "modo"],
    // o patrimônio do SCF vai de dívidas líquidas a dezenas de milhões de dólares
    escalaPadrao: "log",
  },
  {
    slug: "mundo",
    caminho: "/mundo",
    titulo: "Mundo",
    resumo: "Percentil global de bem-estar, mapa-múndi e a curva mundial com o seu marcador.",
    camadas: ["mundo_bem_estar"],
    filtros: ["ano", "escala", "modo"],
    // a renda diária vai de menos de US$ 1 a centenas de dólares
    escalaPadrao: "log",
    rotuloAnoPadrao: "Último ano observado",
  },
  {
    slug: "grandes-fortunas",
    caminho: "/grandes-fortunas",
    titulo: "Grandes fortunas",
    resumo: "O seu patrimônio e a sua renda diante dos bilionários do Brasil e do mundo, pela lista da Forbes.",
    // a lista da Forbes não é uma camada de distribuição: não há percentil nem filtros
    camadas: [],
    filtros: [],
  },
  {
    slug: "comparar",
    caminho: "/comparar",
    titulo: "Comparar",
    resumo: "Até 3 cenários lado a lado, com a diferença de percentil em cada camada.",
    camadas: CAMADAS,
    // o conceito de IR muda a camada de declarantes em todos os cenários
    filtros: ["conceito", "modo"],
  },
  {
    slug: "metodologia",
    caminho: "/metodologia",
    titulo: "Metodologia e fontes",
    resumo: "As fontes de cada número, a versão do release, as regras de cálculo e as correções conhecidas.",
    camadas: [],
    filtros: [],
  },
];

export function abaDoCaminho(caminho: string): Aba {
  const limpo = caminho.replace(/\/+$/, "") || "/";
  return ABAS.find((a) => a.caminho === limpo) ?? ABAS[0]!;
}

export function abaPorSlug(slug: string): Aba {
  const aba = ABAS.find((a) => a.slug === slug);
  if (!aba) throw new Error(`aba desconhecida: ${slug}`);
  return aba;
}

/** Os parsers dos filtros da aba (a escala pode ter outro padrão). */
export function parsersDaAba(aba: Pick<Aba, "escalaPadrao">): typeof PARSERS_FILTROS {
  return aba.escalaPadrao === "log" ? PARSERS_ESCALA_LOG : PARSERS_FILTROS;
}
