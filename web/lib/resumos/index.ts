/**
 * Resumos em texto: templates determinísticos sobre os números da API (sem LLM, sem número inventado).
 * Toda frase cita o universo e o ano; cauda aberta, cauda inferior, faixa (platô), valor de referência
 * e indisponível têm frases próprias, e os avisos da API seguem junto de cada frase.
 *
 * Os três modos de exibição:
 * - "percentil": "acima de 81,5% dos residentes (Brasil, 2025)";
 * - "cem": "se os residentes fossem 100, você estaria à frente de 81 deles" — a parte inteira do
 *   percentil, nunca arredondada para cima;
 * - "acima" (acima de N pessoas): quantos do universo ficam abaixo, como a API conta (`populacao.abaixo`);
 *   sem o tamanho do universo na fonte, a frase diz isso; sem percentil pontual, vale a frase do percentil.
 */

import type { components } from "@/lib/api/client";
import { emUf } from "@/lib/data/ufs";
import {
  formatarContagem,
  formatarInteiro,
  formatarPercentil,
  formatarPessoas,
  formatarPorcentagemPosicao,
  formatarPosicao,
  NBSP,
} from "@/lib/format";
import { rotuloFaixa, type ModoExibicao } from "@/lib/state/filtros";

type S = components["schemas"];
export type CamadaResultado = Pick<
  S["ResultadoCamada"],
  "camada" | "titulo" | "universo" | "disponivel" | "motivo" | "avisos"
>;
export type Item = S["ItemResultado"];
export type SerieDistribuicao = Pick<
  S["Serie"],
  "rotulo" | "moeda" | "base_preco" | "ano" | "pontos" | "ultimo_percentil"
>;

export type TipoFrase =
  | "posicao"
  | "faixa"
  | "cauda-aberta"
  | "cauda-inferior"
  | "referencia"
  | "indisponivel";

export interface Frase {
  tipo: TipoFrase;
  texto: string;
  /** Ressalvas da camada e do resultado, para mostrar junto da frase. */
  avisos: string[];
  /**
   * Frases que detalham a posição, em ordem, para mostrar logo depois de `texto`: quantas pessoas do
   * universo ficam acima e abaixo e, no topo (P99 ou acima), as comparações calculadas. Ausente quando
   * não há o que detalhar.
   */
  detalhes?: string[];
}

/** Como falar de cada camada: o que é medido e com quem se compara. */
interface Descricao {
  /** "Sua renda domiciliar per capita" (com o possessivo concordando). */
  sujeito: string;
  /** O sujeito é plural ("Seus bens e direitos estão"). */
  plural: boolean;
  /** "renda domiciliar per capita", para "você estaria à frente de N deles em …". */
  medida: string;
  /** Com artigo: "os residentes", "as famílias americanas", "todos os declarantes de IRPF". */
  grupo: string;
  /** Recorte entre parênteses, antes do ano ("Brasil", "35-44 anos, masculino, São Paulo"); null se não há. */
  recorte: string | null;
  /** "por mês por pessoa", "por ano"… para o valor que falta até um percentil. */
  periodo: string;
}

const RENDA_PC = {
  sujeito: "Sua renda domiciliar per capita",
  plural: false,
  medida: "renda domiciliar per capita",
};

function descrever(camada: string, item: Item): Descricao | null {
  const rotulo = item.rotulo;
  switch (camada) {
    case "br_populacao_pc":
      return {
        ...RENDA_PC,
        grupo: "os residentes",
        recorte: rotulo,
        periodo: "por mês por pessoa",
      };
    case "br_populacao_pessoal":
      return {
        sujeito: "Sua renda pessoal",
        plural: false,
        medida: "renda pessoal",
        grupo: "as pessoas de 14 anos ou mais",
        recorte: rotulo,
        periodo: "por mês",
      };
    case "br_condicional": {
      // rótulo da API: "<medida> — <faixa> anos, <sexo>, <UF>"
      const [medida, recorte] = rotulo.split(" — ");
      if (!medida || !recorte) return null;
      const pc = medida === "renda domiciliar per capita";
      return {
        sujeito: `Sua ${medida}`,
        plural: false,
        medida,
        grupo: pc ? "os residentes" : "as pessoas",
        recorte,
        periodo: pc ? "por mês por pessoa" : "por mês",
      };
    }
    case "br_irpf":
      // a Receita compara a renda do ano inteiro: a mensal informada vezes 12
      return {
        sujeito: "Sua renda pessoal anual",
        plural: false,
        medida: "renda pessoal anual",
        grupo: "os declarantes de IRPF",
        recorte: rotulo,
        periodo: "por ano",
      };
    case "br_patrimonio_fiscal": {
      const grupos: Record<string, string> = {
        "entre declarantes com bens": "os declarantes de IRPF com bens",
        "entre todos os declarantes": "todos os declarantes de IRPF",
      };
      const grupo = grupos[rotulo];
      if (!grupo) return null;
      return {
        sujeito: "Seus bens e direitos",
        plural: true,
        medida: "bens e direitos",
        grupo,
        recorte: "Brasil",
        periodo: "",
      };
    }
    case "eua_renda":
      return {
        sujeito: "A renda anual da sua família, convertida em dólares,",
        plural: false,
        medida: "renda familiar anual",
        grupo: "os domicílios americanos",
        recorte: null,
        periodo: "por ano",
      };
    case "eua_patrimonio": {
      if (!rotulo.includes("famílias")) return null;
      const grupo =
        rotulo === "todas as famílias"
          ? "as famílias americanas"
          : `as ${rotulo.replace("famílias", "famílias americanas")}`;
      return {
        sujeito: "Seu patrimônio líquido, convertido em dólares,",
        plural: false,
        medida: "patrimônio líquido",
        grupo,
        recorte: null,
        periodo: "",
      };
    }
    case "mundo_bem_estar":
      return {
        ...RENDA_PC,
        sujeito: "Sua renda per capita, em dólares PPC de 2021 por dia,",
        medida: "renda per capita",
        grupo: rotulo === "mundo" ? "as pessoas do mundo" : "os residentes",
        recorte: rotulo === "mundo" ? null : rotulo,
        periodo: "por dia por pessoa",
      };
    default:
      return null;
  }
}

/** "os residentes" → "dos residentes"; "todos os declarantes" → "de todos os declarantes". */
export function comDe(grupo: string): string {
  const contracoes: [string, string][] = [
    ["os ", "dos "],
    ["as ", "das "],
    ["o ", "do "],
    ["a ", "da "],
  ];
  for (const [artigo, contraido] of contracoes) {
    if (grupo.startsWith(artigo)) return contraido + grupo.slice(artigo.length);
  }
  return `de ${grupo}`;
}

/** "deles" ou "delas", pelo gênero do grupo. */
function pronome(grupo: string): string {
  return /^(?:as|todas) /.test(grupo) ? "delas" : "deles";
}

function maiuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function parenteses(recorte: string | null, ano: number | null): string {
  const partes = [recorte, ano === null ? null : String(ano)].filter(
    (p): p is string => !!p,
  );
  return partes.length ? ` (${partes.join(", ")})` : "";
}

const MOEDAS: Record<string, { antes: string; depois: string }> = {
  BRL: { antes: "R$", depois: "" },
  USD: { antes: "US$", depois: "" },
  USD_PPP2021: { antes: "US$", depois: " (PPC de 2021)" },
};

/**
 * Valor com a moeda da API: "R$ 1.234"; abaixo de 100, com centavos ("US$ 33,83 (PPC de 2021)").
 * Moeda desconhecida vai pelo código.
 */
export function formatarValor(valor: number, moeda: string | null): string {
  const m = (moeda && MOEDAS[moeda]) || { antes: moeda ?? "", depois: "" };
  const casas = Math.abs(valor) < 100 ? 2 : 0;
  const numero = valor.toLocaleString("pt-BR", {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  });
  return `${m.antes}${m.antes ? NBSP : ""}${numero}${m.depois}`;
}

function avisosDe(camada: CamadaResultado, item?: Item): string[] {
  return [...camada.avisos, ...(item?.resultado.avisos ?? [])];
}

function indisponivel(
  camada: CamadaResultado,
  motivo: string | null,
  item?: Item,
): Frase {
  const onde = item ? `${camada.titulo} (${item.rotulo})` : camada.titulo;
  return {
    tipo: "indisponivel",
    texto: `Indisponível — ${onde}: ${motivo ?? "o motivo não foi informado"}.`,
    avisos: avisosDe(camada, item),
  };
}

/**
 * Frase da posição de um item de uma camada, no modo de exibição pedido. Com o tamanho do universo,
 * `detalhes` traz a contagem de quem fica acima e abaixo (`fraseContagem`) e, no topo (P99 em diante),
 * analogias da fatia acima (`analogiasDoTopo`).
 */
export function frasePosicao(
  camada: CamadaResultado,
  item: Item,
  modo: ModoExibicao,
): Frase {
  const frase = frasePosicaoSo(camada, item, modo);
  if (frase.tipo === "indisponivel" || frase.tipo === "referencia")
    return frase;
  const contagem = fraseContagem(camada, item);
  const detalhes = [
    ...(contagem ? [contagem] : []),
    ...analogiasDoTopo(camada, item),
  ];
  return detalhes.length ? { ...frase, detalhes } : frase;
}

/* ------------------------------------------------------------------------------------------ */
/* Contagens: quantas pessoas do universo ficam acima e abaixo                                 */
/* ------------------------------------------------------------------------------------------ */

/**
 * O passo de arredondamento de uma contagem: o que o percentil mostrado sustenta. A posição pontual é
 * interpolada e mostrada com 1 casa abaixo de P99 e 2 a partir dele (`formatarPosicao`); um passo dessa
 * casa no percentil vale `total × 10^−casas / 100` pessoas, e a contagem é arredondada à potência de 10
 * logo abaixo disso (nunca menos que 1).
 */
export function passoDaContagem(total: number, percentil: number): number {
  const casas = percentil >= 99 ? 2 : 1;
  const resolucao = (total * 10 ** -casas) / 100;
  return resolucao < 1 ? 1 : 10 ** Math.floor(Math.log10(resolucao));
}

type Arredondamento = "perto" | "cima" | "baixo";

/**
 * Uma contagem arredondada a `passo` (ou a 0,1 milhão/bilhão, quando escrita por extenso): "80.000",
 * "41,6 milhões". "cima"/"baixo" arredondam para o lado que mantém verdadeiro um "no máximo"/"pelo menos".
 */
function textoContagem(
  valor: number,
  passo: number,
  modo: Arredondamento,
): string {
  const unidade = valor >= 1e9 ? 1e8 : valor >= 1e6 ? 1e5 : passo;
  const f =
    modo === "cima" ? Math.ceil : modo === "baixo" ? Math.floor : Math.round;
  const n = f(valor / Math.max(unidade, passo)) * Math.max(unidade, passo);
  return n >= 1e6 ? formatarPessoas(n) : formatarInteiro(n);
}

/** "renda pessoal anual maior que a sua", "mais bens e direitos que você"… pelo gênero da medida. */
function comparativo(d: Descricao, maior: boolean): string {
  if (d.plural) return `${maior ? "mais" : "menos"} ${d.medida} que você`;
  const artigo = /^patrimônio/.test(d.medida) ? "o seu" : "a sua";
  return `${d.medida} ${maior ? "maior" : "menor"} que ${artigo}`;
}

/**
 * "Cerca de 80.000 dos 41,7 milhões de declarantes de IRPF (Brasil, 2024) têm renda pessoal anual maior
 * que a sua; cerca de 41,6 milhões têm menor." A conta é percentil × universo, arredondada a
 * `passoDaContagem`. Cauda aberta: só o que se sabe ("no máximo N acima", a fatia acima do último
 * limiar publicado); faixa (platô): de quanto a quanto; cauda inferior: "no máximo N abaixo".
 * Null sem o tamanho do universo ou sem posição.
 */
export function fraseContagem(
  camada: CamadaResultado,
  item: Item,
): string | null {
  const r = item.resultado;
  const pop = item.populacao;
  const d = descrever(camada.camada, item);
  if (!camada.disponivel || !r.disponivel || !pop || !d || pop.total <= 0)
    return null;
  if (r.percentil === null && !r.cauda_aberta && !r.cauda_inferior) return null;
  const [inicio, fim] = r.faixa ?? [r.percentil ?? 0, r.percentil ?? 0];
  const total = pop.total;
  const passo = passoDaContagem(total, fim);
  const universo = `${universoDe(total, d.grupo)}${parenteses(d.recorte, item.ano)}`;
  const maior = comparativo(d, true);
  const acimaDe = (p: number) => (total * (100 - p)) / 100;
  const abaixoDe = (p: number) => (total * p) / 100;

  if (r.cauda_aberta) {
    return (
      `No máximo ${textoContagem(acimaDe(inicio), passo, "cima")} ${universo} têm ${maior}: ` +
      `é a fatia acima do ${formatarPercentil(inicio)}, o último limiar publicado, e a fonte não diz quantos dela ficam à sua frente. ` +
      `Pelo menos ${textoContagem(abaixoDe(inicio), passo, "baixo")} têm ${d.plural ? "menos" : "menor"}.`
    );
  }
  if (r.cauda_inferior) {
    return (
      `No máximo ${textoContagem(abaixoDe(fim), passo, "cima")} ${universo} têm ${comparativo(d, false)}: ` +
      `abaixo do ${formatarPercentil(fim)}, o primeiro limiar publicado, a fonte não detalha a posição.`
    );
  }
  if (inicio !== fim) {
    return (
      `Entre ${textoContagem(acimaDe(fim), passo, "baixo")} e ${textoContagem(acimaDe(inicio), passo, "cima")} ${universo} têm ${maior}: ` +
      `vários limiares publicados têm o mesmo valor.`
    );
  }
  const p = r.percentil ?? inicio;
  const acima = acimaDe(p);
  const abaixo = pop.abaixo ?? abaixoDe(p);
  const textoAcima =
    Math.round(acima / passo) === 0
      ? `Menos de ${textoContagem(passo, passo, "perto")}`
      : `Cerca de ${textoContagem(acima, passo, "perto")}`;
  return `${textoAcima} ${universo} têm ${maior}; cerca de ${textoContagem(abaixo, passo, "perto")} têm ${d.plural ? "menos" : "menor"}.`;
}

/* ------------------------------------------------------------------------------------------ */
/* Analogias do topo (P99 em diante): a fatia acima, em imagens hipotéticas                    */
/* ------------------------------------------------------------------------------------------ */

/** Ordem fixa das camadas: com a faixa, decide qual analogia cada aba abre (para não repetir a imagem em todas). */
const ORDEM_CAMADAS = [
  "br_populacao_pc",
  "br_populacao_pessoal",
  "br_condicional",
  "br_irpf",
  "br_patrimonio_fiscal",
  "eua_renda",
  "eua_patrimonio",
  "mundo_bem_estar",
];

/** Arredonda a 2 algarismos significativos (inteiro, nunca abaixo de 1), para o lado pedido. */
function doisAlgarismos(valor: number, modo: Arredondamento): number {
  const limpo = Number(valor.toPrecision(9)); // tira o ruído de ponto flutuante antes de arredondar
  const unidade = Math.max(1, 10 ** (Math.floor(Math.log10(limpo)) - 1));
  const f =
    modo === "cima" ? Math.ceil : modo === "baixo" ? Math.floor : Math.round;
  return Math.max(1, f(limpo / unidade) * unidade);
}

/** Distância em centímetros: "40 centímetros", "190 centímetros", "10 metros". */
function textoDistancia(cm: number): string {
  if (cm >= 100 && cm % 100 === 0)
    return `${formatarInteiro(cm / 100)} ${cm === 100 ? "metro" : "metros"}`;
  return `${formatarInteiro(cm)} ${cm === 1 ? "centímetro" : "centímetros"}`;
}

/**
 * Analogias para quem está no 1% do topo, todas calculadas só da fatia acima `f = (100 − p)/100`:
 * cidade de 100 mil habitantes (domicílios, nos universos de famílias), estádio de 70 mil lugares, fila de 1 km, razão atrás/à frente e
 * "quantas pessoas ao acaso até achar uma à frente". 1 analogia de P99 a <P99,5, 2 até <P99,9, 3 de
 * P99,9 em diante; qual delas, pela camada e pela faixa (determinístico). Cauda aberta (só se sabe
 * "acima de Pxx"): a fatia é no máximo `(100 − Pxx)/100`, então toda frase diz "no máximo"/"pelo menos",
 * arredondada para o lado que a mantém verdadeira. Vazio fora do topo, sem posição, em faixa (platô) ou
 * cauda inferior. Não usa o tamanho do universo: as razões valem para qualquer tamanho.
 */
export function analogiasDoTopo(camada: CamadaResultado, item: Item): string[] {
  const r = item.resultado;
  const d = descrever(camada.camada, item);
  if (!camada.disponivel || !r.disponivel || !d || r.cauda_inferior) return [];
  const aberta = !!r.cauda_aberta;
  let piso: number; // percentil conhecido: a posição ou o limiar da cauda aberta
  if (aberta) {
    if (!r.faixa) return [];
    piso = r.faixa[0];
  } else {
    if (r.percentil === null || (r.faixa && r.faixa[0] !== r.faixa[1]))
      return [];
    piso = Math.min(r.percentil, 99.99); // a posição é mostrada até P99,99
  }
  if (!(piso >= 99)) return [];
  const faixa = piso >= 99.9 ? 2 : piso >= 99.5 ? 1 : 0;
  const f = (100 - piso) / 100;
  const cima: Arredondamento = "cima";
  const baixo: Arredondamento = "baixo";
  const perto: Arredondamento = "perto";
  const limite = aberta ? "no máximo" : "cerca de";
  const limiteInf = aberta ? "pelo menos" : "cerca de";
  const m = aberta ? cima : perto; // para o que é proporcional à fatia
  const w = aberta ? baixo : perto; // para o que é inverso dela
  const G = `${d.grupo}${parenteses(d.recorte, item.ano)}`;
  // universos de famílias (camadas eua_*): "família(s)"/"domicílios", nunca "pessoa"/"habitantes"
  const familias = camada.camada.startsWith("eua_");
  const morador = familias ? "domicílios" : "habitantes";
  const unidade = familias ? "família" : "pessoa";
  const unidades = familias ? "famílias" : "pessoas";
  const cidade = () =>
    `Se ${G} fossem uma cidade hipotética de 100 mil ${morador}, ${aberta ? "" : "só "}${limite} ${formatarInteiro(doisAlgarismos(f * 1e5, m))} estariam à sua frente.`;
  const estadio = () =>
    `Se ${G} lotassem um estádio hipotético de 70 mil lugares, quem estaria à sua frente caberia em ${limite} ${formatarInteiro(doisAlgarismos(f * 7e4, m))} cadeiras.`;
  const fila = () =>
    `Se ${G} formassem uma fila de 1 quilômetro, você estaria a ${limite} ${textoDistancia(doisAlgarismos(f * 1e5, m))} da ponta.`;
  const razao = () =>
    `Entre ${G}, para cada ${unidade} à sua frente há ${limiteInf} ${formatarInteiro(doisAlgarismos((1 - f) / f, w))} atrás.`;
  const sala = () =>
    `Entre ${G}, seria preciso reunir ${limiteInf} ${formatarInteiro(doisAlgarismos(1 / f, w))} ${unidades} ao acaso para esperar encontrar uma à sua frente.`;
  const repertorio = [cidade, estadio, fila, razao, sala];
  const indice = Math.max(0, ORDEM_CAMADAS.indexOf(camada.camada));
  const quantas = faixa + 1;
  return Array.from({ length: quantas }, (_, i) =>
    repertorio[(indice + faixa + i) % repertorio.length]!(),
  );
}

/** "dos 41,7 milhões de declarantes de IRPF", "das 832 famílias americanas…": o total com o grupo, sem o artigo do grupo. */
function universoDe(total: number, grupo: string): string {
  const nome = grupo.replace(/^(?:todos os|todas as|os|as) /, "");
  const n = formatarPessoas(total);
  const porExtenso = /(?:milh|bilh)(?:ão|ões)$/.test(n);
  const artigo = porExtenso || !/^(?:as|todas as) /.test(grupo) ? "dos" : "das";
  return `${artigo} ${n} ${porExtenso ? "de " : ""}${nome}`;
}

function frasePosicaoSo(
  camada: CamadaResultado,
  item: Item,
  modo: ModoExibicao,
): Frase {
  if (!camada.disponivel) return indisponivel(camada, camada.motivo);
  const r = item.resultado;
  if (!r.disponivel) return indisponivel(camada, r.motivo, item);

  const avisos = avisosDe(camada, item);
  const valorSemPercentil =
    r.percentil === null && !r.cauda_aberta && !r.cauda_inferior;
  if (valorSemPercentil) {
    // benchmarks ("referência") e itens informativos: o valor é da fonte, não uma posição do perfil
    const informativo = r.rotulo === "informativo";
    const tipo = informativo
      ? "Informativo, sem percentil"
      : "Valor de referência, não é percentil";
    const valor =
      item.valor_usado === null
        ? ""
        : `: ${formatarValor(item.valor_usado, item.moeda)}`;
    // o rótulo da API já diz "(informativo, sem percentil)": não repetir; dívidas nos EUA são as suas, convertidas
    const rotulo = item.rotulo.replace(/\s*\(informativo, sem percentil\)/, "");
    if (
      informativo &&
      camada.camada === "eua_patrimonio" &&
      /^dívidas/.test(rotulo)
    ) {
      return {
        tipo: "referencia",
        texto: `Suas dívidas, convertidas${parenteses(null, item.ano)}${valor} (sem posição).`,
        avisos,
      };
    }
    return {
      tipo: "referencia",
      texto: `${tipo} — ${rotulo}${parenteses(null, item.ano)}${valor}.`,
      avisos,
    };
  }

  const d = descrever(camada.camada, item);
  const onde = parenteses(d ? d.recorte : item.rotulo, item.ano);
  if (!d) {
    // camada nova ainda sem template: universo e rótulo como a API os escreve
    const pos =
      r.rotulo ??
      (r.percentil === null
        ? ""
        : `acima de ${formatarPorcentagemPosicao(r.percentil)}`);
    return {
      tipo: "posicao",
      texto: `${camada.titulo}: ${pos} — ${camada.universo}${onde}.`,
      avisos,
    };
  }
  const verbo = d.plural ? "estão" : "está";
  const dele = pronome(d.grupo);
  const grupoDe = comDe(d.grupo);

  if (modo === "acima") {
    const pop = item.populacao;
    if (!pop) {
      return {
        tipo: "indisponivel",
        texto: `Acima de quantas pessoas: indisponível para ${d.grupo}${onde}, porque a fonte desta distribuição não publica o tamanho do universo.`,
        avisos,
      };
    }
    // sem percentil pontual (cauda aberta, faixa) a API não conta quantos ficam abaixo: vale a frase do percentil
    if (pop.abaixo !== null) {
      return {
        tipo: "posicao",
        texto: `Você está à frente de ${formatarContagem(pop.abaixo, pop.unidade)} em ${d.medida}, de um total de ${formatarPessoas(pop.total)} entre ${d.grupo}${onde}.`,
        avisos: pop.nota
          ? [...avisos, `Total de ${pop.unidade}: ${pop.nota}.`]
          : avisos,
      };
    }
    return frasePosicao(camada, item, "percentil");
  }

  const [inicio, fim] = r.faixa ?? [r.percentil ?? 0, r.percentil ?? 0];
  const seFossem = `Se ${d.grupo}${onde} fossem 100`;

  if (r.cauda_aberta) {
    return {
      tipo: "cauda-aberta",
      texto:
        modo === "cem"
          ? `${seFossem}, você estaria à frente de pelo menos ${Math.floor(inicio)} ${dele} em ${d.medida}; acima do ${formatarPercentil(inicio)}, o último limiar publicado, a fonte não detalha a posição.`
          : `${d.sujeito} ${verbo} acima do ${formatarPercentil(inicio)} ${grupoDe}${onde}, o último limiar publicado; acima dele, a fonte não detalha a posição.`,
      avisos,
    };
  }
  if (r.cauda_inferior) {
    return {
      tipo: "cauda-inferior",
      texto:
        modo === "cem"
          ? `${seFossem}, você estaria à frente de no máximo ${Math.floor(fim)} ${dele} em ${d.medida}; abaixo do ${formatarPercentil(fim)}, o primeiro limiar publicado, a fonte não detalha a posição.`
          : `${d.sujeito} ${verbo} abaixo do ${formatarPercentil(fim)} ${grupoDe}${onde}, o primeiro limiar publicado; abaixo dele, a fonte não detalha a posição.`,
      avisos,
    };
  }
  if (inicio !== fim) {
    return {
      tipo: "faixa",
      texto:
        modo === "cem"
          ? `${seFossem}, você estaria à frente de ${Math.floor(inicio)} a ${Math.floor(fim)} ${dele} em ${d.medida}: vários limiares publicados têm o mesmo valor.`
          : `${d.sujeito} ${verbo} na faixa do ${formatarPercentil(inicio)} ao ${formatarPercentil(fim)} ${grupoDe}${onde}: vários limiares publicados têm o mesmo valor.`,
      avisos,
    };
  }
  const p = r.percentil ?? inicio;
  return {
    tipo: "posicao",
    texto:
      modo === "cem"
        ? `${seFossem}, você estaria à frente de ${Math.floor(p)} ${dele} em ${d.medida}.`
        : `${d.sujeito} ${verbo} acima de ${formatarPorcentagemPosicao(p)} ${grupoDe}${onde}.`,
    avisos,
  };
}

/** Uma frase por item da camada; camada indisponível dá uma frase só, com o motivo. */
export function frasesDaCamada(
  camada: CamadaResultado & { resultados: Item[] },
  modo: ModoExibicao,
): Frase[] {
  if (!camada.disponivel || camada.resultados.length === 0)
    return [indisponivel(camada, camada.motivo)];
  return camada.resultados.map((item) => frasePosicao(camada, item, modo));
}

/**
 * "Para chegar ao P90 dos residentes (Brasil, 2025) faltam R$ X por mês por pessoa." O limiar é o
 * ponto publicado da distribuição (nunca interpolado); a diferença só é feita quando item e série
 * estão no mesmo recorte, ano, moeda e base de preço.
 */
export function fraseFalta(
  camada: CamadaResultado,
  item: Item,
  serie: SerieDistribuicao,
  alvo: number,
): Frase {
  if (!camada.disponivel) return indisponivel(camada, camada.motivo);
  if (!item.resultado.disponivel)
    return indisponivel(camada, item.resultado.motivo, item);
  const avisos = avisosDe(camada, item);
  const d = descrever(camada.camada, item);
  const p = formatarPercentil(alvo);
  if (!d || item.valor_usado === null) {
    return indisponivel(
      camada,
      `não há valor do perfil comparável ao ${p}`,
      item,
    );
  }
  const onde = parenteses(d.recorte, item.ano);
  const mesmaBase =
    serie.rotulo === item.rotulo &&
    serie.ano === item.ano &&
    serie.moeda === item.moeda &&
    serie.base_preco === item.base_preco;
  if (!mesmaBase) {
    return indisponivel(
      camada,
      `a distribuição recebida não é a do mesmo recorte, ano e base de preço do seu resultado`,
      item,
    );
  }
  if (alvo > serie.ultimo_percentil) {
    return {
      tipo: "cauda-aberta",
      texto: `O ${p} ${comDe(d.grupo)}${onde} não é publicado: o último limiar publicado é o ${formatarPercentil(serie.ultimo_percentil)}.`,
      avisos,
    };
  }
  const ponto = serie.pontos.find((pt) => pt.percentil === alvo);
  if (!ponto) {
    return indisponivel(
      camada,
      `o ${p} não está entre os pontos publicados da distribuição`,
      item,
    );
  }
  const falta = ponto.valor - item.valor_usado;
  if (falta <= 0) {
    return {
      tipo: "posicao",
      texto: `${d.sujeito} já ${d.plural ? "estão" : "está"} no ${p} ${comDe(d.grupo)}${onde} ou acima dele.`,
      avisos,
    };
  }
  const periodo = d.periodo ? ` ${d.periodo}` : "";
  const base = descreverBasePreco(item.base_preco);
  return {
    tipo: "posicao",
    texto: `Para chegar ao ${p} ${comDe(d.grupo)}${onde}, faltam ${formatarValor(falta, item.moeda)}${periodo}${base ? `, ${base}` : ""}.`,
    avisos,
  };
}

/**
 * A base de preço do valor que a API usou, para quem lê um "faltam R$ X": a diferença está nos preços da
 * distribuição, não nos de hoje. "precos_medios_2012" → "em reais de 2012 (preços médios do ano)".
 */
export function descreverBasePreco(base: string | null): string | null {
  if (!base) return null;
  const m = /^(precos_medios|corrente|constante)_(\d{4})/.exec(base);
  if (!m) return null;
  const [, tipo, ano] = m;
  if (tipo === "precos_medios")
    return `em reais de ${ano} (preços médios do ano)`;
  if (tipo === "corrente") return `em valores correntes de ${ano}`;
  return `em dólares constantes de ${ano}`;
}

/* ------------------------------------------------------------------------------------------ */
/* Resumos por aba                                                                             */
/* ------------------------------------------------------------------------------------------ */

export type CamadaComResultados = CamadaResultado & { resultados: Item[] };

/** O item tem posição (percentil, faixa ou cauda), e não só um valor de referência. */
function temPosicao(item: Pick<Item, "resultado">): boolean {
  const r = item.resultado;
  return (
    r.disponivel && (r.percentil !== null || r.cauda_aberta || r.cauda_inferior)
  );
}

/** "P81,47" do resultado; cauda aberta vira "acima do P99", cauda inferior "abaixo do P5". */
export function rotuloPosicao(resultado: Item["resultado"]): string {
  const [inicio, fim] = resultado.faixa ?? [
    resultado.percentil ?? 0,
    resultado.percentil ?? 0,
  ];
  if (resultado.cauda_aberta) return `acima do ${formatarPercentil(inicio)}`;
  if (resultado.cauda_inferior) return `abaixo do ${formatarPercentil(fim)}`;
  if (inicio !== fim)
    return `${formatarPercentil(inicio)} a ${formatarPercentil(fim)}`;
  return formatarPosicao(resultado.percentil ?? inicio);
}

/**
 * Resumo da aba Resumo: a posição principal (renda domiciliar per capita no Brasil), quantas camadas
 * têm resultado e, havendo duas ou mais posições, a mais alta e a mais baixa — sempre lembrando que
 * são universos diferentes.
 */
export function resumoGeral(
  camadas: readonly CamadaComResultados[],
  modo: ModoExibicao,
  { comPrincipal = true }: { comPrincipal?: boolean } = {},
): Frase[] {
  const frases: Frase[] = [];
  const pc = camadas.find((c) => c.camada === "br_populacao_pc");
  const principal = pc?.resultados[0];
  // na aba, o cartão principal já diz a posição: o resumo traz só o que ele não mostra
  if (comPrincipal && pc)
    frases.push(
      principal
        ? frasePosicao(pc, principal, modo)
        : indisponivel(pc, pc.motivo),
    );

  const com = camadas.filter((c) => c.disponivel);
  const sem = camadas.filter((c) => !c.disponivel);
  frases.push({
    tipo: "posicao",
    texto:
      `${com.length} de ${camadas.length} camadas ${com.length === 1 ? "tem" : "têm"} resultado com o seu perfil.` +
      (sem.length
        ? ` Sem resultado: ${sem.map((c) => `${c.titulo} (${c.motivo ?? "indisponível"})`).join("; ")}.`
        : ""),
    avisos: [],
  });

  const posicoes = com.flatMap((c) =>
    c.resultados
      .filter(temPosicao)
      .map((item) => ({
        c,
        item,
        p: item.resultado.faixa?.[0] ?? item.resultado.percentil ?? 0,
      })),
  );
  if (posicoes.length >= 2) {
    const ordenadas = [...posicoes].sort((a, b) => b.p - a.p);
    const alta = ordenadas[0]!;
    const baixa = ordenadas[ordenadas.length - 1]!;
    const onde = (x: typeof alta) =>
      `${rotuloPosicao(x.item.resultado)} em ${x.c.titulo.charAt(0).toLowerCase()}${x.c.titulo.slice(1)}${parenteses(x.item.rotulo, x.item.ano)}`;
    frases.push({
      tipo: "posicao",
      texto: `A posição mais alta é ${onde(alta)}; a mais baixa, ${onde(baixa)}. São universos diferentes: os percentis não se somam nem formam uma média.`,
      avisos: [],
    });
  }
  return frases;
}

/** A posição com a preposição certa: "no P81,47", "acima do P99", "na faixa do P0 ao P19". */
function naPosicao(resultado: Item["resultado"]): string {
  const [inicio, fim] = resultado.faixa ?? [
    resultado.percentil ?? 0,
    resultado.percentil ?? 0,
  ];
  if (resultado.cauda_aberta || resultado.cauda_inferior)
    return rotuloPosicao(resultado);
  if (inicio !== fim)
    return `na faixa do ${formatarPercentil(inicio)} ao ${formatarPercentil(fim)}`;
  return `no ${formatarPosicao(resultado.percentil ?? inicio)}`;
}

/** Ponto de `POST /serie`: o ano, se é projeção, e os itens (Brasil e UF) com a posição. */
export interface PontoSerie {
  ano: number;
  projecao: boolean;
  disponivel: boolean;
  itens: Item[];
}

/**
 * "Com o mesmo poder de compra, sua renda domiciliar per capita ficaria no P87,42 dos residentes
 * (Brasil) em 2012 e no P81,47 em 2025." Primeiro e último ano com resultado; a projeção é dita.
 */
export function fraseSerie(
  camada: CamadaResultado,
  pontos: readonly PontoSerie[],
  rotulo: string,
): Frase {
  const comItem = pontos
    .map((p) => ({
      p,
      item: p.disponivel ? p.itens.find((i) => i.rotulo === rotulo) : undefined,
    }))
    .filter(
      (x): x is { p: PontoSerie; item: Item } => !!x.item && temPosicao(x.item),
    );
  const primeiro = comItem[0];
  const ultimo = comItem[comItem.length - 1];
  if (!primeiro || !ultimo || primeiro === ultimo) {
    return indisponivel(
      camada,
      `não há dois anos com resultado para ${rotulo}`,
    );
  }
  const d = descrever(camada.camada, ultimo.item);
  const sujeito = d
    ? d.sujeito.replace(/^Sua /, "sua ").replace(/^Seus /, "seus ")
    : "a sua posição";
  const grupo = d ? ` ${comDe(d.grupo)}` : "";
  const projecao = ultimo.p.projecao ? " (projeção)" : "";
  return {
    tipo: "posicao",
    texto:
      `Com o mesmo poder de compra, ${sujeito} ficaria ${naPosicao(primeiro.item.resultado)}${grupo} (${rotulo}) em ${primeiro.p.ano}` +
      ` e ${naPosicao(ultimo.item.resultado)} em ${ultimo.p.ano}${projecao}.`,
    avisos: [...camada.avisos],
  };
}

/** "2026-12-02T07:02:07+00:00" → "02/12/2026" (a data como a API a escreve, sem fuso). */
export function dataDoRelease(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/** Resumo da aba Metodologia: versão e data do release, quantos conjuntos de dados e de quantos documentos. */
export function resumoMetodologia(
  release: Pick<S["Release"], "versao" | "gerado_em">,
  fontes: readonly Pick<
    S["FonteCatalogo"],
    "dataset_id" | "anos" | "documentos"
  >[],
): Frase {
  // documentos distintos pelo link (o mesmo arquivo pode servir a vários conjuntos de dados)
  const documentos = new Set(
    fontes.flatMap((f) => f.documentos.map((d) => d.url)),
  );
  const anos = fontes.flatMap((f) => f.anos);
  const periodo = anos.length
    ? `, com anos de referência de ${Math.min(...anos)} a ${Math.max(...anos)}`
    : "";
  return {
    tipo: "posicao",
    texto:
      `Os números desta calculadora vêm do release ${release.versao}, gerado em ${dataDoRelease(release.gerado_em)}: ` +
      `${fontes.length} conjuntos de dados tirados de ${documentos.size} ${documentos.size === 1 ? "documento original" : "documentos originais"}${periodo}.`,
    avisos: [],
  };
}

/** [2012, 2013, 2014, 2019] → "2012–2014, 2019": só agrupa os anos que a API listou. */
export function faixasDeAnos(anos: readonly number[]): string {
  const ordenados = [...new Set(anos)].sort((a, b) => a - b);
  const partes: string[] = [];
  let inicio = ordenados[0];
  for (let i = 0; i < ordenados.length; i++) {
    const atual = ordenados[i]!;
    const proximo = ordenados[i + 1];
    if (proximo !== atual + 1) {
      partes.push(inicio === atual ? String(atual) : `${inicio}–${atual}`);
      inicio = proximo;
    }
  }
  return partes.join(", ");
}

/* ------------------------------------------------------------------------------------------ */
/* Aba Por UF                                                                                  */
/* ------------------------------------------------------------------------------------------ */

const MEDIDAS_MAPA: Record<string, { medida: string; periodo: string }> = {
  br_populacao_pc: {
    medida: "renda domiciliar per capita",
    periodo: "por mês por pessoa",
  },
  br_populacao_pessoal: { medida: "renda pessoal", periodo: "por mês" },
  br_irpf: { medida: "renda dos declarantes de IRPF", periodo: "por ano" },
};

/** O que o resumo do mapa usa de `GET /mapa`. */
export interface MapaValores {
  camada: string;
  rotulo_metrica: string;
  ano: number;
  moeda: string;
  itens: {
    sigla: string | null;
    nome: string | null;
    valor: number | null;
    disponivel: boolean;
  }[];
}

/**
 * "O P50 da renda domiciliar per capita vai de R$ 842 (Acre) a R$ 2.512 (Distrito Federal) por mês
 * por pessoa entre as 27 UFs (2025)." e, com uma UF, a posição dela no ranking. Só ordena valores da API.
 */
export function resumoMapaUf(mapa: MapaValores, sigla: string | null): Frase[] {
  const m = MEDIDAS_MAPA[mapa.camada] ?? { medida: mapa.camada, periodo: "" };
  const periodo = m.periodo ? ` ${m.periodo}` : "";
  const itens = mapa.itens
    .filter(
      (i): i is MapaValores["itens"][number] & { valor: number } =>
        i.disponivel && i.valor !== null,
    )
    .sort((a, b) => b.valor - a.valor);
  const maior = itens[0];
  const menor = itens[itens.length - 1];
  if (!maior || !menor || maior === menor) return [];
  const nome = (i: MapaValores["itens"][number]) => i.nome ?? i.sigla ?? "";
  const frases: Frase[] = [
    {
      tipo: "posicao",
      texto:
        `O ${mapa.rotulo_metrica} da ${m.medida} vai de ${formatarValor(menor.valor, mapa.moeda)} (${nome(menor)}) a ` +
        `${formatarValor(maior.valor, mapa.moeda)} (${nome(maior)})${periodo} entre as ${itens.length} UFs com dado (${mapa.ano}).`,
      avisos: [],
    },
  ];
  const n = itens.findIndex((i) => i.sigla === sigla);
  const daUf = itens[n];
  if (daUf) {
    frases.push({
      tipo: "posicao",
      texto: `${maiuscula(emUf(nome(daUf)))}, o ${mapa.rotulo_metrica} é ${formatarValor(daUf.valor, mapa.moeda)}${periodo}, o ${n + 1}º maior entre as ${itens.length} UFs (${mapa.ano}).`,
      avisos: [],
    });
  }
  return frases;
}

/** O que o resumo usa de `POST /mapa`: a posição do perfil em cada UF. */
export interface MapaPosicoes {
  universo: string;
  ano: number | null;
  avisos: string[];
  itens: (Pick<Item, "rotulo" | "resultado"> & { nome: string | null })[];
}

/**
 * "Com a mesma renda, a sua posição seria mais alta em Acre (P91,47) e mais baixa no Distrito
 * Federal… (2025)." Os extremos vêm dos percentis da API, cada um na distribuição da sua UF.
 */
export function resumoPosicaoUfs(mapa: MapaPosicoes): Frase | null {
  const com = mapa.itens
    .filter((i) => temPosicao(i))
    .map((i) => ({
      i,
      p: i.resultado.faixa?.[0] ?? i.resultado.percentil ?? 0,
    }))
    .sort((a, b) => b.p - a.p);
  const alta = com[0];
  const baixa = com[com.length - 1];
  if (!alta || !baixa || alta === baixa) return null;
  const nome = (x: typeof alta) => x.i.nome ?? x.i.rotulo;
  return {
    tipo: "posicao",
    texto:
      `Com a mesma renda, a sua posição seria mais alta ${emUf(nome(alta))} (${rotuloPosicao(alta.i.resultado)}) e mais baixa ` +
      `${emUf(nome(baixa))} (${rotuloPosicao(baixa.i.resultado)}), sempre ${mapa.universo}${mapa.ano === null ? "" : ` (${mapa.ano})`}: ` +
      `cada UF é comparada com a sua própria distribuição.`,
    avisos: [...mapa.avisos],
  };
}

/* ------------------------------------------------------------------------------------------ */
/* Aba Declarantes de IR                                                                       */
/* ------------------------------------------------------------------------------------------ */

/**
 * A renda anual que a API comparou (a mensal × 12, deflacionada) e os limiares do topo publicados no
 * conceito escolhido: "o limiar do P99 … é R$ 1.027.603 por ano; o do P99,99, o último publicado, …".
 */
export function resumoDeclarantes(
  camada: CamadaResultado,
  item: Item,
  conceito: string,
  serie?: SerieDistribuicao,
): Frase[] {
  if (
    !camada.disponivel ||
    !item.resultado.disponivel ||
    item.valor_usado === null
  )
    return [];
  const frases: Frase[] = [
    {
      tipo: "posicao",
      texto:
        `A Receita compara renda anual: no conceito ${conceito}, a sua renda entrou na comparação como ` +
        `${formatarValor(item.valor_usado, item.moeda)} por ano (${item.rotulo}, ${item.ano})` +
        (item.conversoes.length ? ` — ${item.conversoes.join("; ")}.` : "."),
      avisos: [],
    },
  ];
  const p99 = serie?.pontos.find((p) => p.percentil === 99);
  const ultimo = serie?.pontos.find(
    (p) => p.percentil === serie.ultimo_percentil,
  );
  if (serie && p99 && ultimo && ultimo !== p99) {
    frases.push({
      tipo: "posicao",
      texto:
        `No conceito ${conceito}, o limiar do P99 dos declarantes de IRPF (${serie.rotulo}, ${serie.ano}) é ${formatarValor(p99.valor, serie.moeda)} por ano; ` +
        `o do ${formatarPercentil(ultimo.percentil)}, o último publicado, é ${formatarValor(ultimo.valor, serie.moeda)}.`,
      avisos: [],
    });
  }
  return frases;
}

/* ------------------------------------------------------------------------------------------ */
/* Aba Patrimônio                                                                              */
/* ------------------------------------------------------------------------------------------ */

/**
 * Os valores que a pessoa digitou, separados, e o líquido (bens menos dívidas). Nenhuma fonte
 * brasileira da calculadora ordena dívidas nem patrimônio líquido: a frase diz isso.
 */
export function resumoPatrimonio(
  bens: number | null,
  dividas: number | null,
): Frase[] {
  if (bens === null && dividas === null) return [];
  const partes = [
    bens === null ? null : `${formatarValor(bens, "BRL")} em bens`,
    dividas === null ? null : `${formatarValor(dividas, "BRL")} em dívidas`,
  ].filter((p): p is string => !!p);
  const liquido =
    bens !== null && dividas !== null
      ? `: patrimônio líquido de ${formatarValor(bens - dividas, "BRL")}`
      : "";
  return [
    {
      tipo: "posicao",
      texto: `Você informou ${partes.join(" e ")}${liquido}, em valores de hoje.`,
      avisos: [],
    },
    {
      tipo: "indisponivel",
      texto:
        "No Brasil, a posição é só a dos bens e direitos declarados ao IRPF: nenhuma fonte desta calculadora ordena dívidas ou patrimônio líquido entre brasileiros.",
      avisos: [],
    },
  ];
}

/* ------------------------------------------------------------------------------------------ */
/* Aba Idade e perfil                                                                          */
/* ------------------------------------------------------------------------------------------ */

/** "renda pessoal — 35-44 anos, masculino, São Paulo" → { medida, faixa: "35-44", resto: "masculino, São Paulo" }. */
export function partesRotuloCondicional(
  rotulo: string,
): { medida: string; faixa: string; resto: string } | null {
  const m = /^(.+) — (\S+) anos, (.+)$/.exec(rotulo);
  if (!m) return null;
  return { medida: m[1]!, faixa: m[2]!, resto: m[3]! };
}

/**
 * O mesmo valor em cada faixa etária da PNADC (mesmo sexo e UF): "Com a mesma renda pessoal, a sua
 * posição seria mais alta na faixa de 14 a 17 anos (P96,1) e mais baixa na de 35 a 44 anos (P74,85)
 * (masculino, São Paulo, 2025)." Os extremos são os percentis da API, cada um na distribuição da faixa.
 */
export function resumoCicloDeVida(
  itens: readonly (Item | undefined)[],
): Frase | null {
  const com = itens
    .filter((i): i is Item => !!i && temPosicao(i))
    .map((i) => ({
      i,
      partes: partesRotuloCondicional(i.rotulo),
      p: i.resultado.faixa?.[0] ?? i.resultado.percentil ?? 0,
    }))
    .filter((x) => x.partes !== null)
    .sort((a, b) => b.p - a.p);
  const alta = com[0];
  const baixa = com[com.length - 1];
  if (!alta || !baixa || alta === baixa) return null;
  const { medida, resto } = alta.partes!;
  return {
    tipo: "posicao",
    texto:
      `Com a mesma ${medida}, a sua posição seria mais alta na faixa de ${rotuloFaixa(alta.partes!.faixa)} (${rotuloPosicao(alta.i.resultado)}) ` +
      `e mais baixa na de ${rotuloFaixa(baixa.partes!.faixa)} (${rotuloPosicao(baixa.i.resultado)}) (${resto}, ${alta.i.ano}): ` +
      `cada faixa etária é comparada só com a própria distribuição.`,
    avisos: [],
  };
}

/* ------------------------------------------------------------------------------------------ */
/* Aba EUA                                                                                     */
/* ------------------------------------------------------------------------------------------ */

/** A conversão para dólar que a API aplicou ("convertido em US$ pela PPC … (2,5815 R$ por US$ internacional)"). */
export function conversaoDolar(item: Pick<Item, "conversoes">): string | null {
  return item.conversoes.find((c) => c.startsWith("convertido em US$")) ?? null;
}

/**
 * O equivalente em dólares pelas duas conversões, com o fator e o ano que a API usou em cada uma:
 * "Pela PPC, a sua renda entra como US$ 44.037 por ano (P25,75): convertido em US$ pela PPC de 2025
 * (2,5815 R$ por US$ internacional). Pelo câmbio, como US$ 20.353 (P10,29): …".
 */
export function resumoConversaoEua(
  medida: string,
  periodo: string,
  ppc: Item | undefined,
  cambio: Item | undefined,
): Frase[] {
  const uma = (nome: string, item: Item | undefined): string | null => {
    if (!item || !item.resultado.disponivel || item.valor_usado === null)
      return null;
    const conv = conversaoDolar(item);
    const pos = temPosicao(item) ? ` (${rotuloPosicao(item.resultado)})` : "";
    return `${nome}, ${formatarValor(item.valor_usado, item.moeda)}${periodo ? ` ${periodo}` : ""}${pos}${conv ? ` — ${conv}` : ""}`;
  };
  const a = uma("pela PPC", ppc);
  const b = uma("pelo câmbio", cambio);
  if (!a || !b || !ppc || !cambio) return [];
  const frases: Frase[] = [
    {
      tipo: "posicao",
      texto: `Em dólares, a sua ${medida} vale: ${a}; ${b}.`,
      avisos: [],
    },
  ];
  if (ppc.valor_usado! > cambio.valor_usado!) {
    frases.push({
      tipo: "posicao",
      texto:
        "Pela PPC, os mesmos reais valem mais dólares: ela compara o que o dinheiro compra em cada país, e os preços no Brasil são mais baixos que nos EUA. O câmbio é a cotação de mercado da moeda.",
      avisos: [],
    });
  } else if (ppc.valor_usado! < cambio.valor_usado!) {
    frases.push({
      tipo: "posicao",
      texto:
        "Pelo câmbio, os mesmos reais valem mais dólares: a PPC compara o que o dinheiro compra em cada país, e neste ano os preços no Brasil estavam mais altos que a cotação sugere.",
      avisos: [],
    });
  }
  return frases;
}

/* ------------------------------------------------------------------------------------------ */
/* Aba Mundo                                                                                   */
/* ------------------------------------------------------------------------------------------ */

/**
 * O valor em dólares com que a API posicionou a renda no mundo e os passos que ela aplicou, na ordem:
 * "Em dólares, a sua renda per capita entra como US$ 33,83 (PPC de 2021) por dia por pessoa:
 * renda familiar dividida por 3 pessoas; deflacionado …; convertido em US$ PPC de 2021 por dia: …".
 * A camada mundo_bem_estar é sempre em US$ PPC 2021 por dia por pessoa (como em `resumoMapaMundo`).
 */
export function resumoConversaoMundo(item: Item | undefined): Frase | null {
  if (!item || !item.resultado.disponivel || item.valor_usado === null)
    return null;
  const passos = item.conversoes.length
    ? `: ${item.conversoes.join("; ")}`
    : "";
  return {
    tipo: "posicao",
    texto: `Em dólares, a sua renda per capita entra como ${formatarValor(item.valor_usado, item.moeda)} por dia por pessoa${passos}.`,
    avisos: [],
  };
}

/** Rótulos do Banco Mundial sem o jargão "bin": "média do bin de P99" → "média do P99"; "bin nacional" → "faixa nacional". */
export function semBin(texto: string): string {
  return texto
    .replace(/\bdos bins de /g, "dos ")
    .replace(/\bdo bin de /g, "do ")
    .replace(/\bde bins? nacion(?:al|ais)\b/g, "das faixas nacionais")
    .replace(/\bbins nacionais\b/g, "faixas nacionais")
    .replace(/\bdo bin nacional\b/g, "da faixa nacional")
    .replace(/\bbin nacional\b/g, "faixa nacional");
}

/** O que o resumo usa de `GET /mapa/mundo_bem_estar`. */
export interface MapaPaises {
  rotulo_metrica: string;
  unidade: string;
  ano: number;
  moeda: string;
  itens: {
    codigo: string;
    nome: string | null;
    valor: number | null;
    disponivel: boolean;
  }[];
}

/**
 * "A renda diária equivalente (média do bin nacional que cruza P50) vai de US$ 1,23 (Burundi) a
 * US$ 98,10 (Luxembourg) por dia por pessoa entre os 218 países com dado (2024); no Brasil (Brazil), é
 * US$ 12,34, a 80ª maior." Só ordena valores da API; o nome do país é o que a API entrega.
 */
export function resumoMapaMundo(
  mapa: MapaPaises,
  codigo: string | null,
): Frase[] {
  const itens = mapa.itens
    .filter(
      (i): i is MapaPaises["itens"][number] & { valor: number } =>
        i.disponivel && i.valor !== null,
    )
    .sort((a, b) => b.valor - a.valor);
  const maior = itens[0];
  const menor = itens[itens.length - 1];
  if (!maior || !menor || maior === menor) return [];
  const nome = (i: MapaPaises["itens"][number]) => i.nome ?? i.codigo;
  const frases: Frase[] = [
    {
      tipo: "posicao",
      texto:
        `A renda diária equivalente (${semBin(mapa.rotulo_metrica)}) vai de ${formatarValor(menor.valor, mapa.moeda)} em ${nome(menor)} a ` +
        `${formatarValor(maior.valor, mapa.moeda)} em ${nome(maior)}, por dia por pessoa, entre os ${itens.length} países com dado (${mapa.ano}).`,
      avisos: [],
    },
  ];
  const n = itens.findIndex((i) => i.codigo === codigo);
  const pais = itens[n];
  if (pais) {
    frases.push({
      tipo: "posicao",
      texto: `${nome(pais)}: ${formatarValor(pais.valor, mapa.moeda)} por dia por pessoa, a ${n + 1}ª maior entre os ${itens.length} países (${mapa.ano}).`,
      avisos: [],
    });
  }
  return frases;
}

/** O que o resumo usa de `POST /mapa/mundo_bem_estar`: a faixa do perfil em cada país. */
export interface MapaFaixasPaises {
  universo: string;
  ano: number | null;
  avisos: string[];
  itens: Pick<Item, "resultado">[];
}

/**
 * "Com a mesma renda, você estaria na metade de cima em 134 dos 218 países com resultado; em 61
 * deles, acima da média do bin de P99 (2024)." Conta as faixas que a API devolveu, país a país.
 */
export function resumoFaixasPaises(mapa: MapaFaixasPaises): Frase | null {
  const com = mapa.itens.filter(
    (i) => i.resultado.disponivel && i.resultado.faixa,
  );
  if (!com.length) return null;
  const metadeDeCima = com.filter((i) => i.resultado.faixa![0] >= 50).length;
  const topo = Math.max(...com.map((i) => i.resultado.faixa![0]));
  const noTopo = com.filter((i) => i.resultado.faixa![0] === topo);
  const rotuloTopo = noTopo[0]?.resultado.rotulo;
  const ano = mapa.ano === null ? "" : ` (${mapa.ano})`;
  return {
    tipo: "posicao",
    texto:
      `Com a mesma renda per capita, você estaria na metade de cima em ${metadeDeCima} dos ${com.length} países com resultado` +
      (rotuloTopo ? `; em ${noTopo.length} deles, ${semBin(rotuloTopo)}` : "") +
      `${ano}: cada país é comparado só com a própria distribuição.`,
    avisos: mapa.avisos.map(semBin),
  };
}

/* ------------------------------------------------------------------------------------------ */
/* Comparar cenários                                                                           */
/* ------------------------------------------------------------------------------------------ */

/** Percentil pontual da API (nem faixa, nem cauda, nem valor de referência); senão null. */
function percentilPontual(item: Item | undefined): number | null {
  const r = item?.resultado;
  if (
    !r?.disponivel ||
    r.percentil === null ||
    r.cauda_aberta ||
    r.cauda_inferior
  )
    return null;
  if (r.faixa && r.faixa[0] !== r.faixa[1]) return null;
  return r.percentil;
}

export type MotivoSemDelta = "base" | "outro-universo" | "sem-posicao";

/**
 * Diferença, em pontos de percentil, entre a posição de um cenário e a da base no MESMO universo e
 * ano (mesmo recorte e ano devolvidos pela API). Os dois percentis vêm da API; a conta é só a
 * subtração. Sem diferença exata quando o recorte muda (outra UF, outra faixa etária), quando um dos
 * dois é faixa, cauda aberta, cauda inferior ou está indisponível.
 */
export function deltaPercentil(
  base: Item | undefined,
  outro: Item | undefined,
): { delta: number } | { motivo: MotivoSemDelta } {
  if (!base || !outro) return { motivo: "sem-posicao" };
  if (base.rotulo !== outro.rotulo || base.ano !== outro.ano)
    return { motivo: "outro-universo" };
  const a = percentilPontual(base);
  const b = percentilPontual(outro);
  if (a === null || b === null) return { motivo: "sem-posicao" };
  return { delta: b - a };
}

/** "+4,63 pontos", "−1,2 ponto" (menos de 2: singular), "sem mudança" (abaixo de 0,005 ponto). */
export function formatarDelta(delta: number): string {
  const abs = Math.abs(delta);
  if (abs < 0.005) return "sem mudança";
  const numero = abs.toLocaleString("pt-BR", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });
  const unidade = Math.round(abs * 100) < 200 ? "ponto" : "pontos";
  return `${delta > 0 ? "+" : "−"}${numero}${NBSP}${unidade}`;
}

export interface CenarioComResultados {
  nome: string;
  camadas: readonly CamadaComResultados[];
}

/** As linhas comparáveis: cada item de cada camada que pode ter posição (referências e informativos ficam de fora). */
export function linhasDosCenarios(
  base: CenarioComResultados,
): { camada: CamadaComResultados; indice: number; item: Item }[] {
  return base.camadas
    .filter((c) => c.camada !== "benchmarks")
    .flatMap((camada) =>
      camada.resultados
        .map((item, indice) => ({ camada, indice, item }))
        .filter(({ item }) => {
          const r = item.resultado;
          const referencia =
            r.disponivel &&
            r.percentil === null &&
            !r.cauda_aberta &&
            !r.cauda_inferior;
          // itens informativos (ex.: dívidas no SCF) nunca têm percentil, nem com o campo preenchido
          return (
            !referencia &&
            r.rotulo !== "informativo" &&
            !/\(informativo\b/.test(item.rotulo)
          );
        }),
    );
}

/** O item da mesma camada e da mesma posição na lista (Brasil é o 1º, a UF o 2º…) em outro cenário. */
export function itemCorrespondente(
  cenario: CenarioComResultados,
  camada: string,
  indice: number,
): Item | undefined {
  const c = cenario.camadas.find((x) => x.camada === camada);
  return c?.disponivel ? c.resultados[indice] : undefined;
}

function minuscula(texto: string): string {
  return texto.charAt(0).toLowerCase() + texto.slice(1);
}

/**
 * Resumo da aba Comparar: para cada cenário, em quantas comparações a posição sobe ou cai em relação
 * à base e onde está a maior mudança (com universo e ano); por fim, como ler as diferenças.
 */
export function resumoComparacao(
  base: CenarioComResultados,
  outros: readonly CenarioComResultados[],
): Frase[] {
  if (!outros.length) return [];
  const linhas = linhasDosCenarios(base);
  const frases: Frase[] = outros.map((outro) => {
    const deltas = linhas.flatMap(({ camada, indice, item }) => {
      const d = deltaPercentil(
        item,
        itemCorrespondente(outro, camada.camada, indice),
      );
      return "delta" in d
        ? [
            {
              camada,
              item,
              depois: itemCorrespondente(outro, camada.camada, indice)!,
              delta: d.delta,
            },
          ]
        : [];
    });
    const sobe = deltas.filter((d) => d.delta >= 0.005).length;
    const cai = deltas.filter((d) => d.delta <= -0.005).length;
    if (!deltas.length) {
      return {
        tipo: "indisponivel",
        texto: `No cenário “${outro.nome}”, nenhuma posição pode ser comparada com “${base.nome}” no mesmo universo e ano.`,
        avisos: [],
      };
    }
    const maior = [...deltas].sort(
      (a, b) => Math.abs(b.delta) - Math.abs(a.delta),
    )[0]!;
    const contagem = `a sua posição sobe em ${sobe} e cai em ${cai} de ${deltas.length} comparações com “${base.nome}”`;
    const mudanca =
      Math.abs(maior.delta) < 0.005
        ? " Nenhuma muda."
        : ` A maior mudança é em ${minuscula(maior.camada.titulo)}${parenteses(maior.item.rotulo, maior.item.ano)}: de ${rotuloPosicao(maior.item.resultado)} para ${rotuloPosicao(maior.depois.resultado)} (${formatarDelta(maior.delta)}).`;
    return {
      tipo: "posicao",
      texto: `No cenário “${outro.nome}”, ${contagem}.${mudanca}`,
      avisos: [],
    };
  });
  frases.push({
    tipo: "posicao",
    texto:
      "Cada cenário é um perfil derivado do seu, com a posição calculada sobre os mesmos dados publicados. As diferenças comparam percentis do mesmo universo e do mesmo ano; quando o recorte muda (outra UF), a posição aparece sem diferença.",
    avisos: [],
  });
  return frases;
}

export * from "./lacunas-receita";
