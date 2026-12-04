/**
 * Transformações puras das respostas da API em dados de gráfico. Sem React e sem ECharts, para
 * serem testadas em vitest.
 */
import type { components } from "@/lib/api/schema";
import { formatarBRL, formatarMoedaCompacta, formatarPercentil, formatarUSD } from "@/lib/format";

export { formatarPorcentagem } from "@/lib/format";

type Esquemas = components["schemas"];
export type RespostaDistribuicoes = Esquemas["Distribuicoes"];
export type RespostaConcentracao = Esquemas["Concentracao"];
export type RespostaMapa = Esquemas["Mapa"];
export type RespostaSerieUsuario = Esquemas["SerieUsuario"];
export type RespostaPosicao = Esquemas["RespostaPosicao"];

/* ------------------------------------------------------------------------------------------ */
/* Formatação                                                                                  */
/* ------------------------------------------------------------------------------------------ */

/** Moedas que a API devolve. `USD_PPP2021` é dólar PPC de 2021 (o "US$" vem com a unidade no subtítulo). */
export type MoedaApi = "BRL" | "USD" | "USD_PPP2021" | string;

function codigo(moeda: MoedaApi): "BRL" | "USD" {
  return moeda === "BRL" ? "BRL" : "USD";
}

/** Valor monetário: sem centavos a partir de 100 e em números inteiros (R$ 1.430, R$ 0); com centavos abaixo. */
export function formatarValor(valor: number, moeda: MoedaApi): string {
  const fmt = codigo(moeda) === "BRL" ? formatarBRL : formatarUSD;
  const semCentavos = Math.abs(valor) >= 100 || Number.isInteger(valor);
  return semCentavos ? fmt(Math.round(valor)).replace(/,00$/, "") : fmt(valor);
}

export function formatarValorCompacto(valor: number, moeda: MoedaApi): string {
  if (Math.abs(valor) < 1000) return formatarValor(valor, moeda);
  return formatarMoedaCompacta(valor, codigo(moeda));
}

/** Mantissas de teto de eixo e em quantas partes cada uma se divide em passos redondos. */
const MANTISSAS: readonly [number, number][] = [
  [1, 5],
  [1.5, 3],
  [2, 4],
  [2.5, 5],
  [3, 3],
  [4, 4],
  [5, 5],
  [6, 3],
  [8, 4],
  [10, 5],
];

/** Escala de eixo legível: o menor teto "redondo" ≥ valor e um intervalo que o divide sem sobra. */
export function escalaRedonda(valor: number): { max: number; intervalo: number } {
  if (valor <= 0) return { max: 1, intervalo: 0.2 };
  const ordem = 10 ** Math.floor(Math.log10(valor));
  const [m, partes] = MANTISSAS.find(([m]) => m * ordem >= valor * (1 - 1e-12)) ?? [10, 5];
  return { max: m * ordem, intervalo: (m * ordem) / partes };
}

export function tetoRedondo(valor: number): number {
  return escalaRedonda(valor).max;
}

/** Percentil com uma casa fixa, para a vírgula cair na mesma posição em colunas: 78,73 → "P78,7"; 35 → "P35,0". */
export function rotuloPercentil(percentil: number): string {
  return formatarPercentil(percentil, { casas: 1 });
}

/**
 * Percentil de um limiar publicado: uma casa, ou duas quando a fonte as tem (o topo da RFB vai de
 * P99,91 a P99,99 e não pode virar dez linhas "P99,9"): 50 → "P50,0"; 99,9 → "P99,9"; 99,91 → "P99,91".
 */
export function rotuloLimiar(percentil: number): string {
  const duasCasas = Math.round(percentil * 100) % 10 !== 0;
  return formatarPercentil(percentil, { casas: duasCasas ? 2 : 1 });
}

/* ------------------------------------------------------------------------------------------ */
/* Distribuição (CDF) e densidade                                                              */
/* ------------------------------------------------------------------------------------------ */

export interface PontoCdf {
  percentil: number;
  valor: number;
}

/** Pontos da curva acumulada, ordenados por percentil (a API já manda assim; garantimos). */
export function pontosCdf(serie: Esquemas["Serie"]): PontoCdf[] {
  return [...serie.pontos].sort((a, b) => a.percentil - b.percentil);
}

/** Valor do limiar de um percentil exato, se a série o tiver. */
export function valorNoPercentil(pontos: readonly PontoCdf[], percentil: number): number | undefined {
  return pontos.find((p) => p.percentil === percentil)?.valor;
}

export interface FaixaDensidade {
  de: number;
  ate: number;
  /** Fatia da população na faixa, em pontos percentuais. */
  participacao: number;
  /** Fatia por 100 unidades de moeda: a altura honesta de uma barra de largura variável. */
  densidade: number;
  /** Percentis que limitam a faixa. */
  pDe: number;
  pAte: number;
}

/**
 * Histograma por faixas a partir dos limiares: entre dois limiares consecutivos ficam
 * (p_i − p_{i−1})% das pessoas. A primeira faixa começa em 0. Acima do último limiar (P99) a
 * fonte não diz nada: a cauda fica fora, para ser desenhada como região aberta.
 */
export function faixasDensidade(pontos: readonly PontoCdf[]): FaixaDensidade[] {
  const faixas: FaixaDensidade[] = [];
  let anterior: PontoCdf = { percentil: 0, valor: 0 };
  for (const p of pontos) {
    const largura = p.valor - anterior.valor;
    const participacao = p.percentil - anterior.percentil;
    if (largura > 0 && participacao > 0) {
      faixas.push({
        de: anterior.valor,
        ate: p.valor,
        participacao,
        densidade: (participacao / largura) * 100,
        pDe: anterior.percentil,
        pAte: p.percentil,
      });
    }
    anterior = p;
  }
  return faixas;
}

/** Índice da faixa que contém o valor; −1 se estiver acima do último limiar (cauda aberta). */
/**
 * Altura honesta de uma barra num eixo de renda em escala log: fatia da população a cada vez que
 * a renda dobra (% por dobra). Assim a área continua proporcional às pessoas da faixa. A faixa que
 * começa em 0 é medida a partir do início do eixo (`inicio`).
 */
export function densidadePorDobra(faixa: Pick<FaixaDensidade, "de" | "ate" | "participacao">, inicio: number): number {
  const de = Math.max(faixa.de, inicio);
  const dobras = Math.log2(faixa.ate / de);
  return dobras > 0 ? faixa.participacao / dobras : 0;
}

export function indiceFaixa(faixas: readonly FaixaDensidade[], valor: number): number {
  return faixas.findIndex((f) => valor >= f.de && valor < f.ate);
}

/* ------------------------------------------------------------------------------------------ */
/* Lorenz                                                                                       */
/* ------------------------------------------------------------------------------------------ */

export interface PontoLorenz {
  pop: number;
  renda: number;
}

export function pontosLorenz(conc: RespostaConcentracao): PontoLorenz[] {
  return conc.lorenz.map((p) => ({ pop: p.pop_acum, renda: p.renda_acum }));
}

/* ------------------------------------------------------------------------------------------ */
/* Ranking e mapas                                                                             */
/* ------------------------------------------------------------------------------------------ */

export interface ItemRanking {
  codigo: string;
  /** Rótulo curto (sigla da UF ou nome do país). */
  rotulo: string;
  nome: string;
  valor: number | null;
  destaque: boolean;
}

/** Itens do mapa em ordem decrescente de valor; os sem dado vão para o fim. */
export function rankingDoMapa(mapa: RespostaMapa, destaque?: string): ItemRanking[] {
  return mapa.itens
    .map((i) => ({
      codigo: i.codigo,
      rotulo: i.sigla ?? i.nome ?? i.codigo,
      nome: i.nome ?? i.sigla ?? i.codigo,
      valor: i.disponivel ? i.valor : null,
      destaque: i.codigo === destaque || i.sigla === destaque,
    }))
    .sort((a, b) => (b.valor ?? -Infinity) - (a.valor ?? -Infinity));
}

/**
 * A posição do perfil em cada UF (POST /mapa) no formato do mapa coroplético: o valor de cada UF é o
 * percentil que a API devolveu. Cauda aberta vira o último limiar publicado (o piso da faixa, com
 * "acima do" no nome); resultado sem percentil (indisponível) fica sem dado, com o motivo da API.
 * Nos países a API só dá a faixa entre médias de bins (P50 a P75): o valor é o piso da faixa, e o
 * rótulo da API vai no nome ("Brazil (entre as médias dos bins de P75 e P90)").
 */
export function mapaDoUsuario(resp: Esquemas["MapaUsuario"]): RespostaMapa | undefined {
  const fonte = resp.itens.find((i) => i.fonte)?.fonte;
  if (!fonte || resp.ano === null) return undefined;
  const soFaixa = (r: Esquemas["Resultado"]) => r.disponivel && r.percentil === null && !r.cauda_aberta && !r.cauda_inferior && !!r.faixa;
  return {
    camada: resp.camada,
    nivel: resp.nivel,
    metrica: "posicao",
    rotulo_metrica: resp.itens.some((i) => soFaixa(i.resultado)) ? "Sua posição (piso da faixa)" : "Sua posição",
    universo: resp.universo,
    unidade: "percentil",
    moeda: "percentil",
    base_preco: "",
    ano: resp.ano,
    fonte,
    avisos: resp.avisos,
    itens: resp.itens.map((i) => {
      const r = i.resultado;
      const faixa = soFaixa(r);
      const valor = !r.disponivel
        ? null
        : r.cauda_aberta || faixa
          ? (r.faixa?.[0] ?? null)
          : r.cauda_inferior
            ? (r.faixa?.[1] ?? null)
            : r.percentil;
      const nome = i.nome ?? i.rotulo;
      return {
        codigo: i.codigo,
        sigla: i.sigla,
        nome: r.cauda_aberta
          ? `${nome} (acima do último limiar)`
          : r.cauda_inferior
            ? `${nome} (abaixo do primeiro limiar)`
            : nome, // faixa: só o país (o valor é o piso da faixa, dito na métrica); o rótulo longo da fonte não cabe no ranking
        tem_geometria: i.tem_geometria,
        valor,
        disponivel: valor !== null,
        motivo: valor === null ? (r.motivo ?? "sem percentil") : null,
        fonte: i.fonte,
      };
    }),
  };
}

/**
 * Países fora da malha do mapa (`tem_geometria` falso) continuam no ranking e em "Ver dados": o nome
 * diz que eles não estão desenhados. Sem nome na API, fica o código ISO.
 */
export function marcarForaDoMapa(mapa: RespostaMapa): RespostaMapa {
  return {
    ...mapa,
    itens: mapa.itens.map((i) => (i.tem_geometria === false ? { ...i, nome: `${i.nome ?? i.codigo} (fora do mapa)` } : i)),
  };
}

export interface ClassesSequenciais {
  /** Limites internos, crescentes: n−1 valores para n classes. */
  limites: number[];
  /** Índice da classe (0 = mais baixa) de um valor. */
  classe: (valor: number) => number;
}

/** Arredonda para 2 algarismos significativos (limites legíveis na legenda). */
export function arredondarLimite(valor: number): number {
  if (valor === 0) return 0;
  const ordem = 10 ** (Math.floor(Math.log10(Math.abs(valor))) - 1);
  return Math.round(valor / ordem) * ordem;
}

/**
 * Classes por quantis dos valores disponíveis (cada classe com ~o mesmo número de regiões),
 * limites arredondados; classes que coincidirem depois do arredondamento se fundem.
 */
export function classesSequenciais(valores: readonly number[], n: number): ClassesSequenciais {
  const ordenados = [...valores].filter(Number.isFinite).sort((a, b) => a - b);
  const limites: number[] = [];
  for (let k = 1; k < n; k++) {
    if (!ordenados.length) break;
    const pos = (k / n) * (ordenados.length - 1);
    const baixo = ordenados[Math.floor(pos)] ?? 0;
    const alto = ordenados[Math.ceil(pos)] ?? baixo;
    const limite = arredondarLimite(baixo + (alto - baixo) * (pos - Math.floor(pos)));
    if (limite > (limites[limites.length - 1] ?? -Infinity)) limites.push(limite);
  }
  return {
    limites,
    classe: (valor) => {
      let i = 0;
      while (i < limites.length && valor >= (limites[i] ?? Infinity)) i++;
      return i;
    },
  };
}

/** Classes com limites dados (ex.: as faixas de posição por país, P25, P50…), em vez de quantis. */
export function classesComLimites(limites: readonly number[]): ClassesSequenciais {
  const ordenados = [...new Set(limites)].sort((a, b) => a - b);
  return {
    limites: ordenados,
    classe: (valor) => ordenados.filter((l) => valor >= l).length,
  };
}

/** Rótulos das classes para a legenda: "até X", "X–Y", "Z ou mais". */
export function rotulosClasses(limites: readonly number[], fmt: (v: number) => string): string[] {
  if (!limites.length) return ["todos os valores"];
  const primeiro = limites[0] ?? 0;
  const ultimo = limites[limites.length - 1] ?? 0;
  const meio = limites.slice(1).map((l, i) => `${fmt(limites[i] ?? 0)}–${fmt(l)}`);
  return [`abaixo de ${fmt(primeiro)}`, ...meio, `${fmt(ultimo)} ou mais`];
}

/* ------------------------------------------------------------------------------------------ */
/* Série temporal do percentil                                                                 */
/* ------------------------------------------------------------------------------------------ */

export interface SerieTemporal {
  rotulo: string;
  /** Percentil por ano (null = lacuna: sem dado para aquele ano). */
  valores: (number | null)[];
  /** O valor é o piso da cauda aberta (acima do último limiar). */
  caudaAberta: boolean[];
}

export interface DadosSerieTemporal {
  anos: number[];
  projecao: boolean[];
  series: SerieTemporal[];
}

export function seriesDoUsuario(resp: RespostaSerieUsuario): DadosSerieTemporal {
  const anos = resp.pontos.map((p) => p.ano);
  const rotulos: string[] = [];
  for (const p of resp.pontos) for (const i of p.itens) if (!rotulos.includes(i.rotulo)) rotulos.push(i.rotulo);
  return {
    anos,
    projecao: resp.pontos.map((p) => p.projecao),
    series: rotulos.map((rotulo) => {
      const itens = resp.pontos.map((p) => (p.disponivel ? p.itens.find((i) => i.rotulo === rotulo) : undefined));
      return {
        rotulo,
        valores: itens.map((i) => {
          const r = i?.resultado;
          if (!r?.disponivel) return null;
          if (r.percentil !== null) return r.percentil;
          return r.cauda_aberta ? (r.faixa?.[0] ?? null) : null;
        }),
        caudaAberta: itens.map((i) => i?.resultado.cauda_aberta ?? false),
      };
    }),
  };
}

/**
 * Divide uma série em trecho observado (linha cheia) e trecho projetado (tracejado). O ponto
 * observado vizinho de uma projeção entra nos dois, para as linhas se encontrarem.
 */
export function separarProjecao(valores: readonly (number | null)[], projecao: readonly boolean[]) {
  const observado = valores.map((v, i) => (projecao[i] ? null : v));
  const projetado = valores.map((v, i) => (projecao[i] || projecao[i - 1] || projecao[i + 1] ? v : null));
  return { observado, projetado };
}

/** Intervalos contíguos de anos [início, fim] em que a condição vale. */
export function intervalos(anos: readonly number[], condicao: readonly boolean[]): [number, number][] {
  const saida: [number, number][] = [];
  anos.forEach((ano, i) => {
    if (!condicao[i]) return;
    const ultimo = saida[saida.length - 1];
    if (ultimo && condicao[i - 1]) ultimo[1] = ano;
    else saida.push([ano, ano]);
  });
  return saida;
}

/* ------------------------------------------------------------------------------------------ */
/* Comparação de percentis entre universos (Resumo)                                            */
/* ------------------------------------------------------------------------------------------ */

export interface LinhaComparacao {
  id: string;
  camada: string;
  titulo: string;
  recorte: string;
  universo: string;
  ano: number | null;
  percentil: number | null;
  caudaAberta: boolean;
  caudaInferior: boolean;
  /**
   * Empate (platô): a API devolve uma faixa de percentis compatíveis [de, até] com de < até (ex.: renda
   * zero, "entre P0 e P19"). O `percentil` é o teto da faixa, como a API o manda; a linha desenha a faixa.
   */
  empate?: [number, number] | null;
  motivo: string | null;
}

/**
 * Uma linha por resultado de cada camada. Valores de referência (sem percentil por definição,
 * como os benchmarks) ficam fora; resultados indisponíveis ficam, com o motivo.
 */
export function linhasComparacao(resp: RespostaPosicao): LinhaComparacao[] {
  return resp.camadas.flatMap((c) =>
    c.resultados
      .filter((r) => !(r.resultado.disponivel && r.resultado.percentil === null && !r.resultado.cauda_aberta && !r.resultado.cauda_inferior))
      .map(({ rotulo, ano, resultado: r }, i) => ({
        id: `${c.camada}-${i}`,
        camada: c.camada,
        titulo: c.titulo,
        recorte: rotulo,
        universo: c.universo,
        ano,
        // Cauda aberta: o piso é o último limiar que a fonte publicou (P95 no Census, P99,99 na RFB), nunca um P99 fixo.
        percentil: !r.disponivel
          ? null
          : r.cauda_aberta
            ? (r.faixa?.[0] ?? null)
            : r.cauda_inferior
              ? (r.faixa?.[1] ?? null)
              : r.percentil,
        caudaAberta: r.cauda_aberta,
        caudaInferior: r.cauda_inferior,
        empate: r.disponivel && !r.cauda_aberta && !r.cauda_inferior && r.faixa && r.faixa[0] < r.faixa[1] ? r.faixa : null,
        motivo: r.disponivel ? null : (r.motivo ?? "indisponível"),
      })),
  );
}

/* ------------------------------------------------------------------------------------------ */
/* 100 pessoas                                                                                  */
/* ------------------------------------------------------------------------------------------ */

/** Quantas das 100 pessoas ganham menos que você (a sua é a seguinte). Entre 0 e 99. */
export function pessoasAbaixo(percentil: number): number {
  return Math.min(99, Math.max(0, Math.floor(percentil)));
}
