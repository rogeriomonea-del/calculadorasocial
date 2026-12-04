/**
 * "O que este número não mostra": para quem está no topo da distribuição do IRPF, o que a Receita
 * publica em faixas largas e o que isso deixa de dizer. Função pura sobre a resposta de
 * `GET /api/v1/irpf/faixas-topo` (sem dado pessoal na chamada); cada parágrafo só sai quando o dado
 * que o sustenta (um campo da faixa ou uma lacuna declarada pela API) está presente.
 */
import type { components } from "@/lib/api/client";
import {
  formatarBRL,
  formatarInteiro,
  formatarPessoas,
  formatarPorcentagem,
  formatarPosicao,
} from "@/lib/format";

type S = components["schemas"];
export type FaixasTopoIrpf = S["FaixasTopo"];
type FaixaTopo = S["FaixaTopo"];

export interface LinhaFaixaTopo {
  rotulo: string;
  /** Limite inferior em R$/ano. */
  de: number | null;
  /** Limite superior em R$/ano; null na faixa aberta. */
  ate: number | null;
  declarantes: number;
  /** Fração 0–1 do total de declarantes. */
  participacao: number;
  /** Fração 0–1 do total, do topo até esta faixa. */
  acumulado: number;
  aberta: boolean;
  suprimido: boolean;
  /** É a faixa em que a renda do usuário cai. */
  doUsuario: boolean;
}

export interface BlocoLacunasReceita {
  titulo: "O que este número não mostra";
  faixaDoUsuario: {
    rotulo: string;
    de: number;
    ate: number | null;
    declarantes: number;
    aberta: boolean;
  };
  paragrafos: string[];
  tabela: LinhaFaixaTopo[];
}

function limiteInferior(f: FaixaTopo, faixas: FaixasTopoIrpf): number | null {
  if (f.limite_inf_brl_ano !== null) return f.limite_inf_brl_ano;
  const sm = faixas.salario_minimo;
  return sm ? f.limite_inf_sm * sm.valor * 12 : null;
}

/** 0,107% (três casas abaixo de 1%) ou 2,5% (uma casa), sem sugerir precisão que a fonte não tem. */
function porcentagemDaFaixa(fracao: number): string {
  const pontos = fracao * 100;
  return formatarPorcentagem(pontos, pontos < 1 ? 3 : 1);
}

/**
 * `rendaAnual` é a renda pessoal mensal × 12 (R$/ano), passada por quem chama. `null` quando a renda
 * fica abaixo da faixa mais baixa devolvida ou quando o percentil no IRPF é menor que 99.
 */
export function blocoLacunasReceita(entrada: {
  rendaAnual: number;
  faixasTopo: FaixasTopoIrpf;
  percentilIrpf: number | null;
}): BlocoLacunasReceita | null {
  const { rendaAnual, faixasTopo, percentilIrpf } = entrada;
  const faixas = faixasTopo.faixas;
  if (percentilIrpf === null || !(percentilIrpf >= 99) || faixas.length === 0)
    return null;
  const limites = faixas.map((f) => limiteInferior(f, faixasTopo));
  const menor = limites[faixas.length - 1]!;
  if (menor === null || !Number.isFinite(rendaAnual) || rendaAnual < menor)
    return null;
  // da mais alta para a mais baixa: a primeira cujo limite inferior a renda alcança
  const indice = limites.findIndex((l) => l !== null && rendaAnual >= l);
  if (indice < 0) return null;
  const f = faixas[indice]!;
  const de = limites[indice]!;
  const ate = f.limite_sup_brl_ano;

  const tabela: LinhaFaixaTopo[] = faixas.map((x, i) => ({
    rotulo: x.faixa,
    de: limites[i]!,
    ate: x.limite_sup_brl_ano,
    declarantes: x.declarantes,
    participacao: x.participacao,
    acumulado: x.acumulado_desde_o_topo,
    aberta: x.aberta,
    suprimido: x.suprimido,
    doUsuario: i === indice,
  }));

  const lacuna = (codigo: string) =>
    faixasTopo.lacunas.find((l) => l.codigo === codigo);
  const N = f.declarantes;
  const nTexto = formatarInteiro(N);
  const piso = f.suprimido ? "ao menos " : "";
  const paragrafos: string[] = [];

  // 1. quantos declarantes cabem na faixa
  if (f.aberta) {
    paragrafos.push(
      `A Receita publica esta parte da distribuição em faixas largas. A sua, de ${formatarBRL(de)} por ano em diante, sem teto publicado, reúne ${piso}${nTexto} declarantes — de quem ganha ${formatarBRL(de)} a quem ganha cem vezes isso, todos no mesmo bloco.`,
    );
  } else if (ate !== null) {
    paragrafos.push(
      `A Receita publica esta parte da distribuição em faixas largas. A sua, de ${formatarBRL(de)} a ${formatarBRL(ate)} por ano, reúne ${piso}${nTexto} declarantes: são ${piso}${nTexto} pessoas tratadas como um bloco só.`,
    );
  }

  // 2. o peso de cada declarante e a contagem do topo até a faixa
  if (N > 0 && faixasTopo.total_declarantes > 0) {
    const ate1 = Math.round(
      f.acumulado_desde_o_topo * faixasTopo.total_declarantes,
    );
    paragrafos.push(
      `Com ${piso}${nTexto} declarantes na faixa, cada um é ${f.suprimido ? "no máximo " : ""}1/${nTexto} dela. A faixa inteira é ${porcentagemDaFaixa(f.participacao)} dos ${formatarPessoas(faixasTopo.total_declarantes)} de declarantes; do topo até ela, há ${piso}${formatarInteiro(ate1)} declarantes (${porcentagemDaFaixa(f.acumulado_desde_o_topo)} do total).`,
    );
  }

  // 3. posição dentro da faixa: interpolada
  if (lacuna("posicao_na_faixa_nao_observada")) {
    paragrafos.push(
      `A posição dentro da faixa é interpolada, não observada: o percentil exibido (${formatarPosicao(percentilIrpf)}) supõe uma distribuição dentro da faixa que a fonte não publica.`,
    );
  }

  // 4. células suprimidas na faixa do usuário ou acima dela
  const suprimidas = lacuna("celulas_suprimidas");
  if (suprimidas && faixas.slice(0, indice + 1).some((x) => x.suprimido)) {
    paragrafos.push(suprimidas.texto);
  }

  // 5. conversão para reais inferida
  const sm = faixasTopo.salario_minimo;
  if (lacuna("conversao_brl_inferida") && sm) {
    paragrafos.push(
      `Os limites em reais são o salário mínimo de ${sm.ano} (${formatarBRL(sm.valor)}) × 12 × o limite da faixa em salários mínimos: é uma conversão nossa, não confirmada pela publicação da Receita.`,
    );
  }

  // 6. renda declarada não é renda total
  paragrafos.push(
    "O número vem do que foi declarado à Receita naquele ano; o que não passa pela declaração não aparece aqui.",
  );

  return {
    titulo: "O que este número não mostra",
    faixaDoUsuario: {
      rotulo: f.faixa,
      de,
      ate,
      declarantes: N,
      aberta: f.aberta,
    },
    paragrafos,
    tabela,
  };
}
