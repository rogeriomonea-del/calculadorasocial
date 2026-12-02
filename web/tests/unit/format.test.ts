import { describe, expect, it } from "vitest";

import {
  formatarBRL,
  formatarInteiro,
  formatarInteiroCompacto,
  formatarMoedaCompacta,
  formatarPercentil,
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
    [99.999, "P100"],
  ])("%s → %s", (valor, esperado) => {
    expect(formatarPercentil(valor)).toBe(esperado);
  });

  it.each([-1, 100.5, Number.NaN])("rejeita %s", (valor) => {
    expect(() => formatarPercentil(valor)).toThrow(RangeError);
  });
});

describe("parseMoedaBR", () => {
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
