/**
 * Resumos em texto: templates determinísticos sobre os números da API (sem LLM, sem número inventado).
 * Toda frase cita o universo e o ano; cauda aberta, cauda inferior, faixa (platô), valor de referência
 * e indisponível têm frases próprias, e os avisos da API seguem junto de cada frase.
 *
 * Os três modos de exibição:
 * - "percentil": "acima de 81,5% dos residentes (Brasil, 2025)";
 * - "cem": "se os residentes fossem 100, você estaria à frente de 81 deles" — a parte inteira do
 *   percentil, nunca arredondada para cima;
 * - "acima" (acima de N pessoas): exige o tamanho da população, que a API não informa; a frase diz isso.
 */

import type { components } from "@/lib/api/client";
import { formatarPercentil, formatarPorcentagem, NBSP } from "@/lib/format";
import type { ModoExibicao } from "@/lib/state/filtros";

type S = components["schemas"];
export type CamadaResultado = Pick<S["ResultadoCamada"], "camada" | "titulo" | "universo" | "disponivel" | "motivo" | "avisos">;
export type Item = S["ItemResultado"];
export type SerieDistribuicao = Pick<S["Serie"], "rotulo" | "moeda" | "base_preco" | "ano" | "pontos" | "ultimo_percentil">;

export type TipoFrase = "posicao" | "faixa" | "cauda-aberta" | "cauda-inferior" | "referencia" | "indisponivel";

export interface Frase {
  tipo: TipoFrase;
  texto: string;
  /** Ressalvas da camada e do resultado, para mostrar junto da frase. */
  avisos: string[];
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

const RENDA_PC = { sujeito: "Sua renda domiciliar per capita", plural: false, medida: "renda domiciliar per capita" };

function descrever(camada: string, item: Item): Descricao | null {
  const rotulo = item.rotulo;
  switch (camada) {
    case "br_populacao_pc":
      return { ...RENDA_PC, grupo: "os residentes", recorte: rotulo, periodo: "por mês por pessoa" };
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
      return {
        sujeito: "Sua renda",
        plural: false,
        medida: "renda",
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
      return { sujeito: "Seus bens e direitos", plural: true, medida: "bens e direitos", grupo, recorte: "Brasil", periodo: "" };
    }
    case "eua_renda":
      return {
        sujeito: "Sua renda, convertida em dólares,",
        plural: false,
        medida: "renda",
        grupo: "os domicílios americanos",
        recorte: null,
        periodo: "por ano",
      };
    case "eua_patrimonio": {
      if (!rotulo.includes("famílias")) return null;
      const grupo = rotulo === "todas as famílias" ? "as famílias americanas" : `as ${rotulo.replace("famílias", "famílias americanas")}`;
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
        sujeito: "Sua renda per capita",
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
  const partes = [recorte, ano === null ? null : String(ano)].filter((p): p is string => !!p);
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
  const numero = valor.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
  return `${m.antes}${m.antes ? NBSP : ""}${numero}${m.depois}`;
}

function avisosDe(camada: CamadaResultado, item?: Item): string[] {
  return [...camada.avisos, ...(item?.resultado.avisos ?? [])];
}

function indisponivel(camada: CamadaResultado, motivo: string | null, item?: Item): Frase {
  const onde = item ? `${camada.titulo} (${item.rotulo})` : camada.titulo;
  return {
    tipo: "indisponivel",
    texto: `Indisponível — ${onde}: ${motivo ?? "a API não informou o motivo"}.`,
    avisos: avisosDe(camada, item),
  };
}

/** Frase da posição de um item de uma camada, no modo de exibição pedido. */
export function frasePosicao(camada: CamadaResultado, item: Item, modo: ModoExibicao): Frase {
  if (!camada.disponivel) return indisponivel(camada, camada.motivo);
  const r = item.resultado;
  if (!r.disponivel) return indisponivel(camada, r.motivo, item);

  const avisos = avisosDe(camada, item);
  const valorSemPercentil = r.percentil === null && !r.cauda_aberta && !r.cauda_inferior;
  if (valorSemPercentil) {
    // benchmarks ("referência") e itens informativos: o valor é da fonte, não uma posição do perfil
    const tipo = r.rotulo === "informativo" ? "Informativo, sem percentil" : "Valor de referência, não é percentil";
    const valor = item.valor_usado === null ? "" : `: ${formatarValor(item.valor_usado, item.moeda)}`;
    return { tipo: "referencia", texto: `${tipo} — ${item.rotulo}${parenteses(null, item.ano)}${valor}.`, avisos };
  }

  const d = descrever(camada.camada, item);
  const onde = parenteses(d ? d.recorte : item.rotulo, item.ano);
  if (!d) {
    // camada nova ainda sem template: universo e rótulo como a API os escreve
    const pos = r.rotulo ?? (r.percentil === null ? "" : `acima de ${formatarPorcentagem(r.percentil)}`);
    return { tipo: "posicao", texto: `${camada.titulo}: ${pos} — ${camada.universo}${onde}.`, avisos };
  }
  const verbo = d.plural ? "estão" : "está";
  const dele = pronome(d.grupo);
  const grupoDe = comDe(d.grupo);

  if (modo === "acima") {
    return {
      tipo: "indisponivel",
      texto: `Acima de quantas pessoas: indisponível para ${d.grupo}${onde}, porque a API não informa o tamanho da população de cada universo.`,
      avisos,
    };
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
        : `${d.sujeito} ${verbo} acima de ${formatarPorcentagem(p)} ${grupoDe}${onde}.`,
    avisos,
  };
}

/** Uma frase por item da camada; camada indisponível dá uma frase só, com o motivo. */
export function frasesDaCamada(camada: CamadaResultado & { resultados: Item[] }, modo: ModoExibicao): Frase[] {
  if (!camada.disponivel || camada.resultados.length === 0) return [indisponivel(camada, camada.motivo)];
  return camada.resultados.map((item) => frasePosicao(camada, item, modo));
}

/**
 * "Para chegar ao P90 dos residentes (Brasil, 2025) faltam R$ X por mês por pessoa." O limiar é o
 * ponto publicado da distribuição (nunca interpolado); a diferença só é feita quando item e série
 * estão no mesmo recorte, ano, moeda e base de preço.
 */
export function fraseFalta(camada: CamadaResultado, item: Item, serie: SerieDistribuicao, alvo: number): Frase {
  if (!camada.disponivel) return indisponivel(camada, camada.motivo);
  if (!item.resultado.disponivel) return indisponivel(camada, item.resultado.motivo, item);
  const avisos = avisosDe(camada, item);
  const d = descrever(camada.camada, item);
  const p = formatarPercentil(alvo);
  if (!d || item.valor_usado === null) {
    return indisponivel(camada, `não há valor do perfil comparável ao ${p}`, item);
  }
  const onde = parenteses(d.recorte, item.ano);
  const mesmaBase =
    serie.rotulo === item.rotulo && serie.ano === item.ano && serie.moeda === item.moeda && serie.base_preco === item.base_preco;
  if (!mesmaBase) {
    return indisponivel(camada, `a distribuição recebida não é a do mesmo recorte, ano e base de preço do seu resultado`, item);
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
    return indisponivel(camada, `o ${p} não está entre os pontos publicados da distribuição`, item);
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
  return {
    tipo: "posicao",
    texto: `Para chegar ao ${p} ${comDe(d.grupo)}${onde}, faltam ${formatarValor(falta, item.moeda)}${periodo}.`,
    avisos,
  };
}
