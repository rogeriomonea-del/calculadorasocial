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
 * Lê um valor colado. É mais estrito que a digitação: "12.34" (formato americano) ou "1,234.56"
 * não viram outro número em silêncio. Aceita prefixo "R$", "US$" ou "$". Devolve `null` se o
 * texto não for um valor válido.
 */
export function lerMoedaColada(entrada: string): ResultadoMascara | null {
  const limpo = entrada.trim().replace(/^(-?)\s*(?:R\$|US\$|\$)\s*/i, "$1");
  if (limpo === "") return { texto: "", valor: null };
  const valor = parseMoedaBR(limpo);
  if (valor === null || valor < 0) return null;
  return mascararMoedaDigitada(limpo.replace(/\./g, ""));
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

/** Texto do campo para um valor numérico inicial: 1234.5 → "1.234,50"; 1000 → "1.000". */
export function textoDeValor(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return "";
  const [inteiro = "0", decimais] = Math.abs(valor).toFixed(2).split(".");
  return decimais === "00" ? agrupar(inteiro) : `${agrupar(inteiro)},${decimais}`;
}
