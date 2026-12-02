import { parseMoedaBR } from "./index";

/**
 * Máscara de valor monetário digitado, no formato brasileiro: pontos de milhar inseridos
 * enquanto a pessoa digita ("1234567" → "1.234.567") e vírgula para até duas casas decimais.
 */

export const MAX_DIGITOS_INTEIROS = 13;

export interface ResultadoMascara {
  texto: string;
  /** Valor numérico, ou `null` se o campo estiver vazio. */
  valor: number | null;
}

function agrupar(inteiro: string): string {
  return inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/**
 * Reformata o que está no campo depois de uma tecla (digitar ou apagar). Pontos são
 * descartados e recolocados; a vírgula é a única marca decimal. Devolve `null` quando a tecla
 * deve ser ignorada: letra, segunda vírgula, terceira casa decimal ou parte inteira longa demais.
 */
export function mascararMoedaDigitada(entrada: string): ResultadoMascara | null {
  const semEspaco = entrada.replace(/\s/g, "");
  if (/[^\d.,]/.test(semEspaco)) return null;
  const partes = semEspaco.replace(/\./g, "").split(",");
  if (partes.length > 2) return null;
  const [inteiroBruto = "", decimais] = partes;
  if (decimais !== undefined && decimais.length > 2) return null;

  let inteiro = inteiroBruto.replace(/^0+(?=\d)/, "");
  if (inteiro.length > MAX_DIGITOS_INTEIROS) return null;
  if (inteiro === "" && decimais !== undefined) inteiro = "0";
  if (inteiro === "") return { texto: "", valor: null };

  const texto = decimais === undefined ? agrupar(inteiro) : `${agrupar(inteiro)},${decimais}`;
  const valor = Number(`${inteiro}.${decimais || "0"}`);
  return { texto, valor };
}

/**
 * Converte em vírgula um "." que a pessoa acabou de digitar: o teclado decimal de muitos celulares
 * e o teclado numérico no layout americano só têm ponto. Os pontos que a própria máscara pôs
 * continuam sendo descartados por `mascararMoedaDigitada`. Só age quando a última edição inseriu
 * exatamente um "." na posição `cursor - 1`; se o campo já tem vírgula, o ponto é ignorado.
 */
export function normalizarPontoDigitado(anterior: string, bruto: string, cursor: number): string {
  if (bruto.length !== anterior.length + 1 || bruto[cursor - 1] !== ".") return bruto;
  if (bruto.slice(0, cursor - 1) + bruto.slice(cursor) !== anterior) return bruto;
  if (anterior.includes(",")) return anterior;
  return `${bruto.slice(0, cursor - 1)},${bruto.slice(cursor)}`;
}

/** A tecla foi recusada por formato numérico (segunda vírgula, terceira casa), não por ser letra. */
export function recusaNumerica(entrada: string): boolean {
  return /^[\d.,\s]+$/.test(entrada) && mascararMoedaDigitada(entrada) === null;
}

const PREFIXOS = { BRL: /^R\$/i, USD: /^(?:US\$|\$)/i } as const;
const QUALQUER_PREFIXO = /^(-?)\s*(R\$|US\$|\$)\s*/i;

/**
 * Lê um valor colado. É mais estrito que a digitação: "12.34" (formato americano) ou "1,234.56"
 * não viram outro número em silêncio. Aceita o prefixo da moeda do campo ("R$" em reais; "US$" ou
 * "$" em dólares) e recusa o de outra moeda: "US$ 10" num campo em reais não vira R$ 10. Devolve
 * `null` se o texto não for um valor válido.
 */
export function lerMoedaColada(entrada: string, moeda: "BRL" | "USD" = "BRL"): ResultadoMascara | null {
  const prefixo = QUALQUER_PREFIXO.exec(entrada.trim());
  if (prefixo?.[2] && !PREFIXOS[moeda].test(prefixo[2])) return null;
  const limpo = entrada.trim().replace(QUALQUER_PREFIXO, "$1");
  if (limpo === "") return { texto: "", valor: null };
  const valor = parseMoedaBR(limpo);
  if (valor === null || valor < 0) return null;
  return mascararMoedaDigitada(limpo.replace(/\./g, ""));
}

/** O texto colado é um número válido, só que com mais dígitos inteiros do que o campo aceita. */
export function excedeDigitos(entrada: string): boolean {
  const limpo = entrada.trim().replace(QUALQUER_PREFIXO, "$1");
  const valor = parseMoedaBR(limpo);
  return valor !== null && valor >= 0 && (limpo.split(",")[0] ?? "").replace(/\D/g, "").replace(/^0+/, "").length > MAX_DIGITOS_INTEIROS;
}

/** Quantos dígitos (e vírgula) há antes da posição `pos`; usado para recolocar o cursor. */
export function contarSignificativos(texto: string, pos: number): number {
  return (texto.slice(0, pos).match(/[\d,]/g) ?? []).length;
}

/** Posição no texto formatado logo depois do n-ésimo dígito ou vírgula. */
export function posicaoAposSignificativos(texto: string, n: number): number {
  if (n <= 0) return 0;
  let vistos = 0;
  for (let i = 0; i < texto.length; i++) {
    if (/[\d,]/.test(texto[i] ?? "")) vistos++;
    if (vistos === n) return i + 1;
  }
  return texto.length;
}

/**
 * Texto do campo para um valor numérico inicial: 1234.5 → "1.234,50"; 1000 → "1.000". O campo
 * não aceita negativos, então um valor negativo deixa o campo vazio (em vez de virar o positivo).
 */
export function textoDeValor(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor) || valor < 0) return "";
  const [inteiro = "0", decimais] = Math.abs(valor).toFixed(2).split(".");
  return decimais === "00" ? agrupar(inteiro) : `${agrupar(inteiro)},${decimais}`;
}
