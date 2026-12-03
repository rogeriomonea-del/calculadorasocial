/**
 * Formatação numérica em pt-BR. Toda saída usa espaço não separável (U+00A0) entre símbolo e
 * número, para que "R$ 1.234,56" nunca quebre de linha; o ICU do Node e o do navegador às vezes
 * diferem no tipo de espaço, e a normalização elimina essa diferença (evita erro de hidratação).
 */

const LOCALE = "pt-BR";
export const NBSP = " ";

const ESPACOS = /[\s  ]+/g;

function normalizar(texto: string): string {
  return texto.replace(ESPACOS, NBSP);
}

type Moeda = "BRL" | "USD";

const cacheFormatadores = new Map<string, Intl.NumberFormat>();

function formatador(opcoes: Intl.NumberFormatOptions): Intl.NumberFormat {
  const chave = JSON.stringify(opcoes);
  let existente = cacheFormatadores.get(chave);
  if (!existente) {
    existente = new Intl.NumberFormat(LOCALE, opcoes);
    cacheFormatadores.set(chave, existente);
  }
  return existente;
}

function moeda(valor: number, codigo: Moeda): string {
  // `valor + 0` troca -0 por 0: "-R$ 0,00" não é um valor que alguém tenha.
  return normalizar(formatador({ style: "currency", currency: codigo }).format(valor + 0));
}

/** 1234.56 → "R$ 1.234,56" */
export function formatarBRL(valor: number): string {
  return moeda(valor, "BRL");
}

/** 1234.56 → "US$ 1.234,56" */
export function formatarUSD(valor: number): string {
  return moeda(valor, "USD");
}

/** Forma compacta com uma casa: 1_234_567 → "R$ 1,2 mi"; 1_200 → "R$ 1,2 mil"; 999 → "R$ 999". */
export function formatarMoedaCompacta(valor: number, codigo: Moeda = "BRL"): string {
  return normalizar(
    formatador({
      style: "currency",
      currency: codigo,
      notation: "compact",
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    }).format(valor),
  );
}

/**
 * Patrimônio de uma grande fortuna em dólares, sempre em bilhões com uma casa (como a lista da Forbes):
 * 35_900_000_000 → "US$ 35,9 bi"; 1_000_000_000 → "US$ 1,0 bi"; 839e9 → "US$ 839,0 bi". Com `semSimbolo`,
 * só o número ("35,9"), para colunas cujo cabeçalho já diz "US$ bi". De 1 trilhão em diante: "US$ 20,1 tri".
 */
export function formatarBilhoesUsd(valor: number, opcoes: { semSimbolo?: boolean } = {}): string {
  const um = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
  if (!opcoes.semSimbolo && Math.abs(valor) >= 1e12) {
    return normalizar(`US$ ${formatador(um).format(valor / 1e12)} tri`);
  }
  const numero = formatador(um).format(valor / 1e9);
  return normalizar(opcoes.semSimbolo ? numero : `US$ ${numero} bi`);
}

/** 1234567 → "1.234.567" (arredonda para o inteiro mais próximo). */
export function formatarInteiro(valor: number): string {
  return normalizar(formatador({ maximumFractionDigits: 0 }).format(valor));
}

/**
 * Uma contagem de pessoas por extenso: 416765 → "416.765"; 185_612_345 → "185,6 milhões";
 * 8_141_808_945 → "8,1 bilhões". Abaixo de um milhão, o inteiro exato.
 */
export function formatarPessoas(valor: number): string {
  const escalas: [number, string, string][] = [
    [1e9, "bilhão", "bilhões"],
    [1e6, "milhão", "milhões"],
  ];
  for (const [base, singular, plural] of escalas) {
    if (Math.abs(valor) >= base) {
      const n = Math.round((valor / base) * 10) / 10;
      const texto = normalizar(formatador({ minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(n));
      return `${texto} ${n < 2 ? singular : plural}`;
    }
  }
  return formatarInteiro(valor);
}

/** Contagem com a unidade: "416.765 declarantes", "185,6 milhões de pessoas". */
export function formatarContagem(valor: number, unidade: string): string {
  const texto = formatarPessoas(valor);
  return /(?:milh|bilh)(?:ão|ões)$/.test(texto) ? `${texto} de ${unidade}` : `${texto} ${unidade}`;
}

/** 1_234_567 → "1,2 mi" */
export function formatarInteiroCompacto(valor: number): string {
  return normalizar(
    formatador({ notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(valor),
  );
}

/**
 * Percentil: por padrão com até duas casas, sem zeros à direita (99.99 → "P99,99"; 50 → "P50").
 * Com `casas`, o número de casas é fixo (35 → "P35,0"), para colunas e listas em que a vírgula
 * precisa cair na mesma posição. Abaixo de 100 nunca arredonda para "P100", que sugeriria o
 * máximo: 99,999 → "P99,99". Lança RangeError fora de [0, 100].
 */
export function formatarPercentil(percentil: number, opcoes: { casas?: number; maxCasas?: number } = {}): string {
  if (!Number.isFinite(percentil) || percentil < 0 || percentil > 100) {
    throw new RangeError(`Percentil fora de [0, 100]: ${percentil}`);
  }
  const max = opcoes.casas ?? opcoes.maxCasas ?? 2;
  const escala = 10 ** max;
  const p = percentil < 100 && Math.round(percentil * escala) >= 100 * escala ? Math.floor(percentil * escala) / escala : percentil;
  const numero = formatador({
    minimumFractionDigits: opcoes.casas ?? 0,
    maximumFractionDigits: max,
    useGrouping: false,
  }).format(p);
  return `P${numero}`;
}

/**
 * Uma posição calculada (interpolada entre limiares publicados): uma casa abaixo de 99 e duas a partir
 * de 99, para não sugerir precisão que a fonte não tem (81,47 → "P81,5"; 99,983 → "P99,98"). Nunca
 * arredonda para "P100" abaixo de 100. Limiares publicados (P99,99) usam `formatarPercentil`.
 */
export function formatarPosicao(percentil: number): string {
  return formatarPercentil(percentil, { maxCasas: percentil >= 99 ? 2 : 1 });
}

/** A mesma posição em porcentagem, com a mesma regra de casas: 81,47 → "81,5%"; 99,983 → "99,98%"; nunca "100%" abaixo de 100. */
export function formatarPorcentagemPosicao(percentil: number): string {
  const casas = percentil >= 99 ? 2 : 1;
  const escala = 10 ** casas;
  const p = percentil < 100 && Math.round(percentil * escala) >= 100 * escala ? Math.floor(percentil * escala) / escala : percentil;
  return formatarPorcentagem(p, casas);
}

/**
 * Porcentagem a partir de pontos percentuais, no formato pt-BR do Intl, sem espaço antes do
 * sinal: 14.2 → "14,2%". O único formatador de porcentagem do projeto (eixos, rótulos e notas).
 */
export function formatarPorcentagem(pontos: number, casas = 1): string {
  return normalizar(
    formatador({ style: "percent", minimumFractionDigits: 0, maximumFractionDigits: casas }).format(pontos / 100 + 0),
  );
}

const MOEDA_BR = /^-?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?$/;

/**
 * Lê um valor monetário digitado no formato brasileiro e devolve o número, ou `null` se a
 * entrada não for um valor válido.
 *
 * Aceita: "1.234,56", "1234,56", "1234", "1.234", "0,5", "R$ 1.234,56", "-10,00".
 * Rejeita: vazio, letras, agrupamento errado ("1.23,45", "12.34"), formato americano
 * ("1,234.56"), mais de duas casas decimais e vírgula sem parte inteira (",5").
 */
export function parseMoedaBR(entrada: string): number | null {
  const limpo = entrada.replace(ESPACOS, "").replace(/^(-?)R\$/i, "$1");
  if (!MOEDA_BR.test(limpo)) return null;
  const valor = Number(limpo.replace(/\./g, "").replace(",", ".")) + 0;
  return Number.isFinite(valor) ? valor : null;
}
