/**
 * A régua de liquidez: o que é só geometria e texto fica aqui, sem React, para testar sem navegador.
 * Nenhum número de dado mora neste arquivo: os valores vêm todos da API. Só as escolhas de desenho
 * (os limites da escala, quais centis viram marco) são daqui.
 */

import type { components } from "@/lib/api/schema";
import {
  formatarInteiro,
  formatarMoedaCompacta,
  formatarPercentil,
  formatarPessoas,
  formatarPorcentagem,
  NBSP,
} from "@/lib/format";

type S = components["schemas"];

/** Os limites da régua, em R$: de mil reais a cem milhões (escala logarítmica). */
export const ESCALA_MIN = 1e3;
export const ESCALA_MAX = 1e8;

/** As marcas do eixo: uma por década. */
export function decadasDaEscala(min = ESCALA_MIN, max = ESCALA_MAX): number[] {
  const marcas: number[] = [];
  for (let v = min; v <= max * 1.0000001; v *= 10) marcas.push(v);
  return marcas;
}

/** Onde o valor cai na escala logarítmica, de 0 (mínimo) a 1 (máximo); fora dela, preso nas pontas. */
export function posicaoLog(
  valor: number,
  min = ESCALA_MIN,
  max = ESCALA_MAX,
): number {
  if (!(valor > 0)) return 0;
  const p =
    (Math.log10(valor) - Math.log10(min)) / (Math.log10(max) - Math.log10(min));
  return Math.min(1, Math.max(0, p));
}

export interface MarcoDaRegua {
  codigo: string;
  /** Rótulo curto, na régua. */
  rotulo: string;
  /** Rótulo por extenso, para a tabela e o leitor de tela. */
  nome: string;
  valor: number;
  /** "voce" é o marcador do usuário; "referencia", os demais. */
  tipo: "referencia" | "voce";
}

/** Os centis de renda que viram marco na régua (a média de aplicações de quem tem aquela renda). */
export const CENTIS_DA_REGUA = [50, 90, 99, 100] as const;

/** "Centil 100" é o 1% de maior renda. */
function rotuloDoCentil(codigo: number): { rotulo: string; nome: string } {
  if (codigo === 100)
    return {
      rotulo: "1% de maior renda",
      nome: "Média de aplicações do 1% de maior renda (centil 100)",
    };
  return {
    rotulo: `Centil ${codigo}`,
    nome: `Média de aplicações no centil ${codigo} de renda`,
  };
}

/**
 * Os marcos da régua, do menor valor para o maior: a média de aplicações por declarante nos centis 50, 90, 99 e
 * 100 de renda, o piso do Private e, se houver, o usuário.
 */
export function marcosDaRegua(
  brasil: S["BrasilLiquidez"],
  investimentos: number | null,
): MarcoDaRegua[] {
  const marcos: MarcoDaRegua[] = [];
  for (const codigo of CENTIS_DA_REGUA) {
    const c = brasil.financeiros_por_centil_de_renda.centis.find(
      (x) => x.codigo_centil === codigo,
    );
    if (!c) continue;
    marcos.push({
      codigo: `centil_${codigo}`,
      ...rotuloDoCentil(codigo),
      valor: c.media_aplicacoes_por_declarante_brl,
      tipo: "referencia",
    });
  }
  const private_ = brasil.marcos.find((m) => m.codigo === "private");
  if (private_?.limiar_brl != null) {
    marcos.push({
      codigo: "private",
      rotulo: "Piso Private",
      nome: "Piso do segmento Private (capacidade financeira mínima)",
      valor: private_.limiar_brl,
      tipo: "referencia",
    });
  }
  if (investimentos !== null && investimentos > 0) {
    marcos.push({
      codigo: "voce",
      rotulo: "Você",
      nome: "Você (seus investimentos)",
      valor: investimentos,
      tipo: "voce",
    });
  }
  return marcos.sort((a, b) => a.valor - b.valor);
}

export interface RotuloPosto {
  codigo: string;
  /** Posição do marcador (a haste), em px. */
  x: number;
  /** Borda esquerda do rótulo, em px (sempre à direita da haste). */
  esquerda: number;
  largura: number;
  /** Fileira do rótulo: 0 é a mais próxima do eixo; a haste sobe até ela. */
  nivel: number;
}

/** Respiro entre a haste e o rótulo, em px. */
export const RESPIRO = 6;

/**
 * Distribui os rótulos da régua em fileiras, no desenho de bandeiras: cada marco tem uma haste que sobe do eixo até a
 * fileira do seu rótulo, que fica à direita da haste (a régua reserva à direita a largura de um rótulo). Nenhum rótulo
 * se sobrepõe a outro, e nenhuma haste atravessa um rótulo: os marcos entram do maior x para o menor, e o rótulo de um
 * marco nunca cobre a haste de outro que está à sua esquerda.
 */
export function distribuirRotulos(
  itens: readonly { codigo: string; x: number; largura: number }[],
  folga = 8,
): RotuloPosto[] {
  const postos: RotuloPosto[] = [];
  const direita = (p: RotuloPosto) => p.esquerda + p.largura;
  for (const i of [...itens].sort((a, b) => b.x - a.x)) {
    const esquerda = i.x + RESPIRO;
    for (let nivel = 0; ; nivel++) {
      const novo: RotuloPosto = {
        codigo: i.codigo,
        x: i.x,
        esquerda,
        largura: i.largura,
        nivel,
      };
      const conflito = postos.some((p) => {
        if (p.nivel === nivel)
          return (
            novo.esquerda < direita(p) + folga &&
            p.esquerda < direita(novo) + folga
          );
        // a haste do que está mais alto atravessa a faixa do mais baixo: não pode cair no rótulo dele
        const [alto, baixo] = p.nivel > nivel ? [p, novo] : [novo, p];
        return alto.x > baixo.esquerda - 2 && alto.x < direita(baixo) + 2;
      });
      if (!conflito) {
        postos.push(novo);
        break;
      }
    }
  }
  return postos;
}

/** O valor de um marco em reais, curto: "R$ 114 mil", "R$ 12 mi", "R$ 5 mi". */
export function valorDoMarco(valor: number): string {
  return formatarMoedaCompacta(valor, "BRL");
}

/** O texto para leitor de tela: todos os marcos, do menor para o maior valor, com o valor exato. */
export function descricaoDaRegua(marcos: readonly MarcoDaRegua[]): string {
  const lista = marcos
    .map((m) => `${m.nome}: ${valorExato(m.valor)}`)
    .join("; ");
  return `Régua em escala logarítmica de ${valorDoMarco(ESCALA_MIN)} a ${valorDoMarco(ESCALA_MAX)}. Marcos, do menor para o maior valor: ${lista}.`;
}

/** Reais inteiros: 114024.68 → "R$ 114.025". */
export function valorExato(valor: number): string {
  return `R$${NBSP}${formatarInteiro(valor)}`;
}

export interface FatoDoBrasil {
  codigo: string;
  /** O número em destaque ("37%", "212.368"). */
  destaque: string;
  /** O resto da frase. */
  texto: string;
}

/** Os três fatos sobre quem investe no Brasil, montados só com os números dos marcos da API. */
export function fatosDoBrasil(marcos: readonly S["Marco"][]): FatoDoBrasil[] {
  const fatos: FatoDoBrasil[] = [];
  const investe = marcos.find((m) => m.codigo === "investe");
  if (investe?.fracao_da_populacao_adulta != null) {
    const aprox =
      investe.pessoas !== null && investe.aproximado ? "cerca de " : "";
    const pessoas =
      investe.pessoas !== null
        ? ` (${aprox}${formatarPessoas(investe.pessoas)})`
        : "";
    fatos.push({
      codigo: investe.codigo,
      destaque: formatarPorcentagem(
        investe.fracao_da_populacao_adulta * 100,
        0,
      ),
      texto: `dos brasileiros de 16 anos ou mais investem em algo${pessoas}`,
    });
  }
  const poupanca = marcos.find((m) => m.codigo === "so_poupanca");
  if (poupanca?.fracao_da_populacao_adulta != null) {
    fatos.push({
      codigo: poupanca.codigo,
      destaque: formatarPorcentagem(
        poupanca.fracao_da_populacao_adulta * 100,
        0,
      ),
      texto: "só na poupança",
    });
  }
  const privado = marcos.find((m) => m.codigo === "private");
  if (privado?.pessoas != null) {
    const fracao =
      privado.fracao_da_populacao_adulta != null
        ? ` (${formatarPorcentagem(privado.fracao_da_populacao_adulta * 100, 2)} dos adultos)`
        : "";
    fatos.push({
      codigo: privado.codigo,
      destaque: formatarInteiro(privado.pessoas),
      texto: `CPFs no segmento Private${fracao}`,
    });
  }
  return fatos;
}

/** Abaixo disto (em vezes), o número grande vira porcentagem: "1%" diz mais que "0,01×". */
export const LIMITE_VEZES_COMO_PORCENTAGEM = 0.1;

/** "Vezes" para o número grande: de 0,1 em diante "1,21×"; abaixo, a porcentagem equivalente ("1%", "<0,1%"). */
export function textoDeVezes(valor: number): string {
  if (valor > 0 && valor < LIMITE_VEZES_COMO_PORCENTAGEM) {
    const pontos = valor * 100;
    return pontos < 0.1 ? "<0,1%" : formatarPorcentagem(pontos, 1);
  }
  return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(valor).replace(/\s/g, NBSP)}×`;
}

/** O número grande de um item da comparação; `null` se o item não tem número. Só o que a API devolveu. */
export function numeroDoItemLiquidez(
  item: S["ItemComparacaoLiquidez"],
): string | null {
  if (!item.disponivel) return null;
  if (item.unidade === "percentil") {
    if (item.valor !== null)
      return formatarPercentil(item.valor, { maxCasas: 0 });
    return item.rotulo
      ? item.rotulo.charAt(0).toUpperCase() + item.rotulo.slice(1)
      : null;
  }
  if (item.valor === null) return null;
  const decimais = (v: number, max: number) =>
    new Intl.NumberFormat("pt-BR", { maximumFractionDigits: max })
      .format(v)
      .replace(/\s/g, NBSP);
  switch (item.unidade) {
    case "meses":
      return `${decimais(item.valor, 1)} ${item.valor === 1 ? "mês" : "meses"}`;
    case "%":
      return formatarPorcentagem(item.valor, 1);
    case "vezes":
      return textoDeVezes(item.valor);
    case "R$":
      return formatarMoedaCompacta(item.valor, "BRL");
    default:
      return decimais(item.valor, 1);
  }
}

/** O centil de renda do usuário, quando o item "vs_media_da_sua_renda" o traz no rótulo ("centil 50"). */
export function centilDoUsuario(
  itens: readonly S["ItemComparacaoLiquidez"][] | undefined,
): number | null {
  const item = itens?.find(
    (i) => i.codigo === "vs_media_da_sua_renda" && i.disponivel,
  );
  const m = item?.rotulo?.match(/centil\s+(\d+)/i);
  return m ? Number(m[1]) : null;
}

/** Os percentis do SCF que a tabela mostra (a API traz mais). */
export const PERCENTIS_EUA = [10, 25, 50, 75, 90, 95, 99] as const;

/** Os centis de renda que a tabela mostra por padrão; "todos" mostra os 100 e o topo. */
export const CENTIS_DA_TABELA = [10, 25, 50, 75, 90, 95, 99, 100] as const;

export interface LinhaDeCentil {
  chave: string;
  rotulo: string;
  centil: S["CentilRenda"];
  usuario: boolean;
}

/** "Topo 0,1%" a partir do início do intervalo (99,9): vale para o 0,1% e o 0,01%. */
function rotuloDoTopo(c: S["CentilRenda"]): string {
  return `Topo ${formatarPorcentagem(100 - c.centil_inf, 2)}`;
}

/**
 * As linhas da tabela de aplicações por centil de renda: os centis escolhidos (mais o do usuário, se ficar fora), com
 * o topo (0,1% e 0,01%) depois do centil 100; com `todos`, os 100 centis e o topo.
 */
export function linhasDeCentis(
  financeiros: S["FinanceirosPorCentil"],
  todos: boolean,
  centilUsuario: number | null,
): LinhaDeCentil[] {
  const escolhidos = new Set<number>([
    ...CENTIS_DA_TABELA,
    ...(centilUsuario !== null ? [centilUsuario] : []),
  ]);
  const linhas: LinhaDeCentil[] = [];
  for (const c of financeiros.centis) {
    if (!todos && !escolhidos.has(c.codigo_centil)) continue;
    linhas.push({
      chave: `c${c.codigo_centil}`,
      rotulo: `Centil ${c.codigo_centil}`,
      centil: c,
      usuario: c.codigo_centil === centilUsuario,
    });
  }
  for (const c of financeiros.topo) {
    linhas.push({
      chave: `t${c.codigo_centil}`,
      rotulo: rotuloDoTopo(c),
      centil: c,
      usuario: false,
    });
  }
  return linhas;
}

/** Título curto de cada lacuna da API (o código não tem acento nem caixa). */
const TITULOS_DAS_LACUNAS: Record<string, string> = {
  sem_distribuicao_publica: "Sem distribuição pública",
  contas_nao_sao_pessoas: "Contas não são pessoas",
  alta_renda_sem_piso: "Alta renda sem piso",
  private_inclui_pj_no_volume: "O Private inclui empresas no volume",
  receita_ordena_por_renda: "A Receita ordena por renda",
  declarado_ao_custo: "Declarado ao custo",
  fgc_nao_obtido: "FGC fora da régua",
};

/** O título de uma lacuna: o conhecido, ou o código com espaços e a primeira letra maiúscula. */
export function tituloDaLacuna(codigo: string): string {
  const conhecido = TITULOS_DAS_LACUNAS[codigo];
  if (conhecido) return conhecido;
  const texto = codigo.replace(/_/g, " ");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export interface LinhaEua {
  percentil: number;
  fin: { brl: number | null; usd: number };
  liq: { brl: number | null; usd: number };
}

/** Os percentis de FIN e LIQ lado a lado, em R$ pela PPC (como a API devolve) e em US$. */
export function linhasEua(eua: S["EUALiquidez"]): LinhaEua[] {
  const valor = (d: S["DistribuicaoEUA"], p: number) => {
    const x = d.percentis.find((q) => q.percentil === p);
    return x ? { brl: x.valor_brl["ppc"] ?? null, usd: x.valor_usd } : null;
  };
  return PERCENTIS_EUA.flatMap((p) => {
    const fin = valor(eua.fin, p);
    const liq = valor(eua.liq, p);
    return fin && liq ? [{ percentil: p, fin, liq }] : [];
  });
}
