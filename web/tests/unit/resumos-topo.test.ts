/**
 * Contagens (quantos ficam acima e abaixo) e textos do topo. Os perfis usam números reais da API
 * (release 2026-12-01): renda pessoal de R$ 300 mil por mês dá br_irpf Brasil P99,8076 entre
 * 41.676.499 declarantes; renda familiar de R$ 150 mil para 2 pessoas fica acima do P99 da população.
 * Cada número esperado é refeito aqui a partir desses dados, não copiado da saída.
 */
import { describe, expect, it } from "vitest";

import type { components } from "@/lib/api/client";
import posicao from "@/lib/fixtures/posicao-perfil.json";
import {
  analogiasDoTopo,
  fraseContagem,
  frasePosicao,
  passoDaContagem,
  type CamadaResultado,
  type Item,
} from "@/lib/resumos";

type ResultadoCamada = components["schemas"]["ResultadoCamada"];
type Populacao = components["schemas"]["Populacao"];

function camada(id: string): ResultadoCamada {
  const c = (posicao.camadas as ResultadoCamada[]).find((x) => x.camada === id);
  if (!c) throw new Error(id);
  return c;
}

const FONTE = camada("br_irpf").resultados[0]!.fonte!;

/** Item real da fixture com posição e população trocadas pelos números da API. */
function perfil(
  id: string,
  rotulo: string,
  ano: number,
  posicaoApi:
    | { percentil: number }
    | { cauda: [number, number] }
    | { faixa: [number, number] },
  total: number,
  unidade = "pessoas",
): { c: CamadaResultado; item: Item } {
  const c = camada(id);
  const base = c.resultados[0]!;
  const resultado: Item["resultado"] =
    "percentil" in posicaoApi
      ? {
          ...base.resultado,
          percentil: posicaoApi.percentil,
          faixa: [posicaoApi.percentil, posicaoApi.percentil],
          cauda_aberta: false,
        }
      : "cauda" in posicaoApi
        ? {
            ...base.resultado,
            percentil: null,
            faixa: posicaoApi.cauda,
            cauda_aberta: true,
            rotulo: "acima de P99",
          }
        : {
            ...base.resultado,
            percentil: posicaoApi.faixa[1],
            faixa: posicaoApi.faixa,
            cauda_aberta: false,
          };
  const abaixo =
    "percentil" in posicaoApi ? (total * posicaoApi.percentil) / 100 : null;
  const populacao: Populacao = {
    total,
    unidade,
    fonte: FONTE,
    n_amostra: null,
    nota: null,
    abaixo,
  };
  return { c, item: { ...base, rotulo, ano, resultado, populacao } };
}

/** "41,6 milhões" a partir do número: uma casa de milhão, vírgula decimal. */
function milhoes(n: number): string {
  return `${(n / 1e6).toFixed(1).replace(".", ",")} milhões`;
}

const TOTAL_IRPF = 41_676_499;
const P_IRPF = 99.8076415425781;
const TOTAL_PC = 212_624_284.8006443;

describe("passoDaContagem — a precisão que o percentil mostrado sustenta", () => {
  it("2 casas a partir de P99, 1 abaixo, na potência de 10 logo abaixo", () => {
    // 41.676.499 × 0,01 / 100 = 4.167,6 → 1.000
    expect(passoDaContagem(TOTAL_IRPF, P_IRPF)).toBe(1000);
    // 212.624.284 × 0,1 / 100 = 212.624 → 100.000
    expect(passoDaContagem(TOTAL_PC, 50)).toBe(100_000);
    expect(passoDaContagem(5000, 99.5)).toBe(1);
  });
});

describe("fraseContagem — quantas pessoas ficam acima e abaixo", () => {
  it("IRPF P99,81 (renda pessoal de R$ 300 mil por mês): contagens arredondadas ao milhar, com universo e ano", () => {
    const { c, item } = perfil(
      "br_irpf",
      "Brasil",
      2024,
      { percentil: P_IRPF },
      TOTAL_IRPF,
      "declarantes",
    );
    const acima = (TOTAL_IRPF * (100 - P_IRPF)) / 100; // 80.168,3
    const abaixo = (TOTAL_IRPF * P_IRPF) / 100; // 41.596.330,7
    const acimaTexto = (Math.round(acima / 1000) * 1000).toLocaleString(
      "pt-BR",
    );
    expect(acimaTexto).toBe("80.000");
    expect(fraseContagem(c, item)).toBe(
      `Cerca de ${acimaTexto} dos ${milhoes(TOTAL_IRPF)} de declarantes de IRPF (Brasil, 2024) têm renda pessoal anual maior que a sua; ` +
        `cerca de ${milhoes(Math.round(abaixo / 1e5) * 1e5)} têm menor.`,
    );
  });

  it("perfil mediano: as duas metades, em milhões", () => {
    const { c, item } = perfil(
      "br_populacao_pc",
      "Brasil",
      2025,
      { percentil: 50.04 },
      TOTAL_PC,
    );
    const acima = (TOTAL_PC * (100 - 50.04)) / 100;
    const abaixo = (TOTAL_PC * 50.04) / 100;
    expect(fraseContagem(c, item)).toBe(
      `Cerca de ${milhoes(Math.round(acima / 1e5) * 1e5)} dos ${milhoes(TOTAL_PC)} de residentes (Brasil, 2025) têm renda domiciliar per capita maior que a sua; ` +
        `cerca de ${milhoes(Math.round(abaixo / 1e5) * 1e5)} têm menor.`,
    );
  });

  it("universo pequeno: o inteiro, sem 'milhões'", () => {
    const { c, item } = perfil(
      "br_irpf",
      "Roraima",
      2024,
      { percentil: 99.5 },
      61_234,
      "declarantes",
    );
    // passo: 61.234 × 0,0001 = 6,1 → 1; acima: 306,17 → 306; abaixo: 60.927,8 → 60.928
    expect(fraseContagem(c, item)).toBe(
      "Cerca de 306 dos 61.234 declarantes de IRPF (Roraima, 2024) têm renda pessoal anual maior que a sua; cerca de 60.928 têm menor.",
    );
  });

  it("cauda aberta (acima do P99): no máximo a fatia acima do último limiar, nunca um número pontual", () => {
    const { c, item } = perfil(
      "br_populacao_pc",
      "Brasil",
      2025,
      { cauda: [99, 100] },
      TOTAL_PC,
    );
    const fatia = (TOTAL_PC * 1) / 100; // 2.126.242,8 → para cima, ao 0,1 milhão: 2,2 milhões
    const resto = (TOTAL_PC * 99) / 100; // 210.498.041,9 → para baixo: 210,4 milhões
    const texto = fraseContagem(c, item)!;
    expect(texto).toBe(
      `No máximo ${milhoes(Math.ceil(fatia / 1e5) * 1e5)} dos ${milhoes(TOTAL_PC)} de residentes (Brasil, 2025) têm renda domiciliar per capita maior que a sua: ` +
        "é a fatia acima do P99, o último limiar publicado, e a fonte não diz quantos dela ficam à sua frente. " +
        `Pelo menos ${milhoes(Math.floor(resto / 1e5) * 1e5)} têm menor.`,
    );
    expect(texto).toContain("No máximo 2,2 milhões");
    expect(texto).toContain("Pelo menos 210,4 milhões");
  });

  it("mundo, cauda acima do P99,9: bilhões no universo, a fatia de 0,1%", () => {
    const total = 8_141_808_944.994524;
    const { c, item } = perfil(
      "mundo_bem_estar",
      "mundo",
      2024,
      { cauda: [99.9, 100] },
      total,
    );
    expect(fraseContagem(c, item)).toContain(
      `No máximo ${milhoes(Math.ceil((total * 0.1) / 100 / 1e5) * 1e5)} dos 8,1 bilhões de pessoas do mundo (2024) têm renda per capita maior que a sua`,
    );
  });

  it("sem o tamanho do universo, nada é contado; frasePosicao leva a contagem e as analogias do topo em detalhes", () => {
    const { c, item } = perfil(
      "br_irpf",
      "Brasil",
      2024,
      { percentil: P_IRPF },
      TOTAL_IRPF,
      "declarantes",
    );
    expect(fraseContagem(c, { ...item, populacao: null })).toBeNull();
    expect(
      frasePosicao(c, { ...item, populacao: null }, "percentil").detalhes,
    ).toEqual(analogiasDoTopo(c, item));
    const frase = frasePosicao(c, item, "percentil");
    expect(frase.texto).toBe(
      "Sua renda pessoal anual está acima de 99,81% dos declarantes de IRPF (Brasil, 2024).",
    );
    expect(frase.detalhes).toEqual([
      fraseContagem(c, item),
      ...analogiasDoTopo(c, item),
    ]);
  });
});
