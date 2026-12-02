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

/** Resultado de uma edição: `pendente` quando o texto termina num "." digitado ainda indeciso. */
export interface ResultadoEdicao extends ResultadoMascara {
  pendente: boolean;
}

/**
 * Lê o texto inteiro no formato brasileiro, sem descartar pontos: "10.000" é 10000 e
 * "2.500,50" é 2500,5, como ao colar. Um "." digitado seguido de até dois dígitos ("10.", "10.00",
 * "1.500.5") ainda pode ser separador de milhar ou marca decimal: fica `pendente`, com valor
 * `null`, até a pessoa completar três dígitos ou sair do campo (`resolverPontoPendente`). Devolve
 * `null` se o texto não puder ser um valor ("12.3,4", "1..", "1,234.5").
 */
export function lerMoedaDigitadaEstrita(entrada: string): ResultadoEdicao | null {
  const texto = entrada.replace(/\s/g, "");
  if (texto === "") return { texto: "", valor: null, pendente: false };
  if (/[^\d.,]/.test(texto)) return null;
  const comZero = texto.startsWith(",") ? `0${texto}` : texto;
  const semVirgulaFinal = comZero.endsWith(",") ? comZero.slice(0, -1) : comZero;
  if (parseMoedaBR(semVirgulaFinal) !== null) {
    const r = mascararMoedaDigitada(comZero.replace(/\./g, ""));
    return r && { ...r, pendente: false };
  }
  const indeciso = /^([\d.]*)\.(\d{0,2})$/.exec(texto);
  if (indeciso && parseMoedaBR(`${indeciso[1]}.${(indeciso[2] ?? "").padEnd(3, "0")}`) !== null) {
    return { texto, valor: null, pendente: true };
  }
  return null;
}

/**
 * Ao sair do campo (ou com Enter), um "." indeciso vira vírgula: o teclado decimal de muitos
 * celulares e o teclado numérico no layout americano só têm ponto ("1500.50" → "1.500,50").
 */
export function resolverPontoPendente(texto: string): ResultadoMascara | null {
  const i = texto.lastIndexOf(".");
  return mascararMoedaDigitada(`${texto.slice(0, i)},${texto.slice(i + 1)}`);
}

/**
 * Interpreta uma tecla (digitar ou apagar). Fora de um estado `estrito`, os pontos no campo são
 * os da própria máscara: são descartados e recolocados. Um "." que a pessoa acabou de digitar
 * (exatamente um a mais, na posição `cursor - 1`) passa à leitura estrita, que o aceita como
 * separador de milhar ou o deixa pendente; se o campo já tem vírgula, o ponto é ignorado. Com
 * `estrito` (ponto pendente ou texto inválido no campo), a leitura é sempre a estrita.
 */
export function editarMoedaDigitada(
  anterior: string,
  bruto: string,
  cursor: number,
  estrito: boolean,
): ResultadoEdicao | null {
  if (estrito) return lerMoedaDigitadaEstrita(bruto);
  const inseriuPonto =
    bruto.length === anterior.length + 1 &&
    bruto[cursor - 1] === "." &&
    bruto.slice(0, cursor - 1) + bruto.slice(cursor) === anterior;
  if (inseriuPonto) {
    if (anterior.includes(",")) return { ...(mascararMoedaDigitada(anterior) ?? { texto: anterior, valor: null }), pendente: false };
    return lerMoedaDigitadaEstrita(bruto);
  }
  const r = mascararMoedaDigitada(bruto);
  return r && { ...r, pendente: false };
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
