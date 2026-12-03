import { describe, expect, it } from "vitest";

import {
  formatarBilhoesUsd,
  formatarBRL,
  formatarInteiro,
  formatarInteiroCompacto,
  formatarContagem,
  formatarPessoas,
  formatarMoedaCompacta,
  formatarPercentil,
  formatarPorcentagem,
  formatarUSD,
  NBSP,
  parseMoedaBR,
} from "@/lib/format";

/** Troca espaços comuns por NBSP para escrever as expectativas de forma legível. */
const s = (texto: string) => texto.replace(/ /g, NBSP);

describe("formatarBRL", () => {
  it.each([
    [1234.56, "R$ 1.234,56"],
    [0, "R$ 0,00"],
    [0.5, "R$ 0,50"],
    [1_000_000, "R$ 1.000.000,00"],
    [-1234.56, "-R$ 1.234,56"],
    [1234.565, "R$ 1.234,57"],
    [-0, "R$ 0,00"],
  ])("%s → %s", (valor, esperado) => {
    expect(formatarBRL(valor)).toBe(s(esperado));
  });
});

describe("formatarUSD", () => {
  it.each([
    [1234.56, "US$ 1.234,56"],
    [12, "US$ 12,00"],
  ])("%s → %s", (valor, esperado) => {
    expect(formatarUSD(valor)).toBe(s(esperado));
  });
});

describe("formatarMoedaCompacta", () => {
  it.each([
    [999, "BRL", "R$ 999"],
    [1_234, "BRL", "R$ 1,2 mil"],
    [1_234_567, "BRL", "R$ 1,2 mi"],
    [1_200_000_000, "BRL", "R$ 1,2 bi"],
    [3_400_000_000_000, "BRL", "R$ 3,4 tri"],
    [1_234_567, "USD", "US$ 1,2 mi"],
  ] as const)("%s %s → %s", (valor, moeda, esperado) => {
    expect(formatarMoedaCompacta(valor, moeda)).toBe(s(esperado));
  });
});

describe("formatarBilhoesUsd", () => {
  it.each([
    [35_900_000_000, "US$ 35,9 bi"],
    [1_000_000_000, "US$ 1,0 bi"],
    [839_000_000_000, "US$ 839,0 bi"],
    [1_234_000_000_000, "US$ 1,2 tri"],
    [20_050_300_000_000, "US$ 20,1 tri"],
    [500_000_000, "US$ 0,5 bi"],
  ])("%s → %s", (valor, esperado) => {
    expect(formatarBilhoesUsd(valor)).toBe(s(esperado));
  });

  it("sem símbolo devolve só o número em bilhões, mesmo acima de 1 trilhão", () => {
    expect(formatarBilhoesUsd(35_900_000_000, { semSimbolo: true })).toBe("35,9");
    expect(formatarBilhoesUsd(1_000_000_000, { semSimbolo: true })).toBe("1,0");
    expect(formatarBilhoesUsd(2_000_000_000_000, { semSimbolo: true })).toBe("2.000,0");
  });
});

describe("formatarInteiro", () => {
  it.each([
    [0, "0"],
    [999, "999"],
    [1234, "1.234"],
    [1_234_567, "1.234.567"],
    [1234.6, "1.235"],
    [-45_000, "-45.000"],
  ])("%s → %s", (valor, esperado) => {
    expect(formatarInteiro(valor)).toBe(esperado);
  });

  it("compacto", () => {
    expect(formatarInteiroCompacto(1_234_567)).toBe(s("1,2 mi"));
    expect(formatarInteiroCompacto(215_000_000)).toBe(s("215 mi"));
  });
});

describe("formatarPercentil", () => {
  it.each([
    [99.99, "P99,99"],
    [99.9, "P99,9"],
    [50, "P50"],
    [0, "P0"],
    [100, "P100"],
    // Abaixo de 100 nunca arredonda para P100, que sugeriria o máximo.
    [99.999, "P99,99"],
    [99.9999, "P99,99"],
  ])("%s → %s", (valor, esperado) => {
    expect(formatarPercentil(valor)).toBe(esperado);
  });

  it.each([
    [35, "P35,0"],
    [33.44, "P33,4"],
    [99.96, "P99,9"],
    [100, "P100,0"],
  ])("com uma casa fixa: %s → %s", (valor, esperado) => {
    expect(formatarPercentil(valor, { casas: 1 })).toBe(esperado);
  });

  it.each([-1, 100.5, Number.NaN])("rejeita %s", (valor) => {
    expect(() => formatarPercentil(valor)).toThrow(RangeError);
  });
});

describe("formatarPorcentagem", () => {
  it.each([
    [14.2, 1, "14,2%"],
    [87, 1, "87%"],
    [6, 0, "6%"],
    [0.25, 2, "0,25%"],
  ])("%s (%s casas) → %s", (valor, casas, esperado) => {
    expect(formatarPorcentagem(valor, casas)).toBe(esperado);
  });
});

describe("parseMoedaBR", () => {
  it("-0 vira 0, não -0", () => {
    expect(Object.is(parseMoedaBR("-0"), 0)).toBe(true);
  });

  it.each([
    ["1.234,56", 1234.56],
    ["1234,56", 1234.56],
    ["1234", 1234],
    ["1.234", 1234],
    ["1.234.567,8", 1234567.8],
    ["0,5", 0.5],
    ["0", 0],
    ["R$ 1.234,56", 1234.56],
    ["R$1.234,56", 1234.56],
    [`R$${NBSP}10,00`, 10],
    ["  42  ", 42],
    ["-10,00", -10],
  ])("%j → %s", (entrada, esperado) => {
    expect(parseMoedaBR(entrada)).toBe(esperado);
  });

  it.each([
    "",
    "   ",
    "abc",
    "12a",
    "1,2,3",
    "1.23,45",
    "12.34",
    "1,234.56",
    "1.234.56",
    "1,234",
    ",5",
    "1,",
    "R$",
    "US$ 10",
    "1e3",
    "--1",
    "Infinity",
  ])("rejeita %j", (entrada) => {
    expect(parseMoedaBR(entrada)).toBeNull();
  });
});

describe("formatarPessoas", () => {
  it.each([
    [416765, "416.765"],
    [1_000_000, "1 milhão"],
    [1_940_000, "1,9 milhão"],
    [185_612_345, "185,6 milhões"],
    [41_676_499, "41,7 milhões"],
    [8_141_808_945, "8,1 bilhões"],
  ])("%d → %s", (valor, esperado) => {
    expect(formatarPessoas(valor)).toBe(esperado);
  });
});

describe("formatarContagem", () => {
  it("põe o \"de\" depois de milhões e bilhões", () => {
    expect(formatarContagem(416765, "declarantes")).toBe("416.765 declarantes");
    expect(formatarContagem(185_612_345, "pessoas")).toBe("185,6 milhões de pessoas");
    expect(formatarContagem(1_200_000, "famílias")).toBe("1,2 milhão de famílias");
  });
});
