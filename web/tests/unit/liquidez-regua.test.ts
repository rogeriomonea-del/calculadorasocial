import { describe, expect, it } from "vitest";

import type { components } from "@/lib/api/schema";
import {
  centilDoUsuario,
  decadasDaEscala,
  distribuirRotulos,
  fatosDoBrasil,
  linhasEua,
  marcosDaRegua,
  numeroDoItemLiquidez,
  posicaoLog,
  tituloDaLacuna,
} from "@/lib/liquidez/regua";

type S = components["schemas"];

const centil = (codigo: number, media: number): S["CentilRenda"] => ({
  codigo_centil: codigo,
  centil_inf: codigo - 1,
  centil_sup: codigo,
  limite_superior_renda_brl: 1,
  media_aplicacoes_por_declarante_brl: media,
  n_declarantes: 1,
});
const fonte = { id: "X", titulo: "x", url: "https://x", ano_ref: 2024, periodo: "2024" };
const marco = (m: Partial<S["Marco"]> & { codigo: string }): S["Marco"] => ({
  rotulo: "",
  limiar_brl: null,
  pessoas: null,
  fracao_da_populacao_adulta: null,
  aproximado: false,
  universo: "",
  fonte,
  pagina: null,
  trecho: null,
  avisos: [],
  ...m,
});
const BRASIL = {
  marcos: [
    marco({ codigo: "investe", pessoas: 59e6, fracao_da_populacao_adulta: 0.37, aproximado: true }),
    marco({ codigo: "so_poupanca", fracao_da_populacao_adulta: 0.2 }),
    marco({ codigo: "private", limiar_brl: 5e6, pessoas: 212368, fracao_da_populacao_adulta: 0.0013264 }),
  ],
  financeiros_por_centil_de_renda: { fonte, avisos: [], centis: [centil(50, 114000), centil(90, 311000), centil(99, 1.6e6), centil(100, 12e6)], topo: [] },
} as unknown as S["BrasilLiquidez"];

describe("posicaoLog", () => {
  it("0 no mínimo, 1 no máximo, e uma década é um quinto da régua de cinco décadas", () => {
    expect(posicaoLog(1e3)).toBe(0);
    expect(posicaoLog(1e8)).toBe(1);
    expect(posicaoLog(1e4)).toBeCloseTo(0.2, 10);
    expect(posicaoLog(1e6)).toBeCloseTo(0.6, 10);
  });
  it("prende nas pontas o que cai fora e trata não positivo como mínimo", () => {
    expect(posicaoLog(10)).toBe(0);
    expect(posicaoLog(1e12)).toBe(1);
    expect(posicaoLog(0)).toBe(0);
    expect(posicaoLog(-5)).toBe(0);
  });
  it("as décadas do eixo", () => {
    expect(decadasDaEscala()).toEqual([1e3, 1e4, 1e5, 1e6, 1e7, 1e8]);
  });
});

describe("marcos da régua", () => {
  it("cinco marcos sem investimentos, em ordem de valor; com investimentos, o 'Você' entra no lugar certo", () => {
    expect(marcosDaRegua(BRASIL, null).map((m) => m.codigo)).toEqual(["centil_50", "centil_90", "centil_99", "private", "centil_100"]);
    const com = marcosDaRegua(BRASIL, 150000);
    expect(com.map((m) => m.codigo)).toEqual(["centil_50", "voce", "centil_90", "centil_99", "private", "centil_100"]);
    expect(com.find((m) => m.codigo === "voce")?.tipo).toBe("voce");
    expect(marcosDaRegua(BRASIL, 0).some((m) => m.tipo === "voce")).toBe(false);
  });
});

describe("rótulos sem sobreposição", () => {
  const caixa = (a: { esquerda: number; largura: number }) => a;
  it("marcos distantes ficam na fileira 0; marcos colados sobem de fileira", () => {
    const longe = distribuirRotulos(
      [
        { codigo: "a", x: 10, largura: 60 },
        { codigo: "b", x: 300, largura: 60 },
      ],
    );
    expect(longe.every((p) => p.nivel === 0)).toBe(true);
    const perto = distribuirRotulos(
      [
        { codigo: "a", x: 100, largura: 80 },
        { codigo: "b", x: 120, largura: 80 },
        { codigo: "c", x: 140, largura: 80 },
      ],
    );
    expect(new Set(perto.map((p) => p.nivel)).size).toBe(3);
  });
  it("nenhum rótulo se sobrepõe a outro na mesma fileira, nem é atravessado por uma haste, em larguras de celular", () => {
    for (const largura of [300, 342, 700]) {
      const xs = [0.41, 0.436, 0.5, 0.64, 0.74, 0.82].map((f, i) => ({ codigo: `m${i}`, x: 6 + f * (largura - 12), largura: 78 }));
      const postos = distribuirRotulos(xs);
      expect(postos).toHaveLength(xs.length);
      for (const a of postos) {
        for (const b of postos) {
          if (a === b) continue;
          if (a.nivel === b.nivel) {
            expect(a.esquerda + a.largura <= b.esquerda || b.esquerda + b.largura <= a.esquerda).toBe(true);
          } else if (a.nivel > b.nivel) {
            const c = caixa(b);
            expect(a.x < c.esquerda || a.x > c.esquerda + c.largura).toBe(true);
          }
        }
      }
    }
  });
});

describe("fatos do Brasil", () => {
  it("montam as frases com os números da API", () => {
    const f = fatosDoBrasil(BRASIL.marcos);
    expect(f.map((x) => `${x.destaque} ${x.texto}`)).toEqual([
      "37% dos brasileiros de 16 anos ou mais investem em algo (cerca de 59 milhões)",
      "20% só na poupança",
      "212.368 CPFs no segmento Private (0,13% dos adultos)",
    ]);
  });
  it("sem o marco, sem o fato", () => {
    expect(fatosDoBrasil([])).toEqual([]);
  });
});

describe("itens da comparação", () => {
  const item = (i: Partial<S["ItemComparacaoLiquidez"]>): S["ItemComparacaoLiquidez"] => ({
    codigo: "x",
    disponivel: true,
    valor: null,
    unidade: null,
    rotulo: null,
    explicacao: null,
    referencia: null,
    motivo: null,
    avisos: [],
    ...i,
  });
  it("formata cada unidade", () => {
    expect(numeroDoItemLiquidez(item({ valor: 25, unidade: "meses" }))).toBe("25 meses");
    expect(numeroDoItemLiquidez(item({ valor: 18.75, unidade: "%" }))).toBe("18,8%");
    expect(numeroDoItemLiquidez(item({ valor: 1.2120452, unidade: "vezes" }))).toBe("1,21×");
    expect(numeroDoItemLiquidez(item({ valor: 0.0011, unidade: "vezes" }))).toBe("0,1%");
    expect(numeroDoItemLiquidez(item({ valor: 0.0001, unidade: "vezes" }))).toBe("<0,1%");
    expect(numeroDoItemLiquidez(item({ valor: 0.01, unidade: "vezes" }))).toBe("1%");
    expect(numeroDoItemLiquidez(item({ valor: 0.0999, unidade: "vezes" }))).toBe("10%");
    expect(numeroDoItemLiquidez(item({ valor: 0.1, unidade: "vezes" }))).toBe("0,1×");
    expect(numeroDoItemLiquidez(item({ valor: 4850000, unidade: "R$" }))).toMatch(/^R\$.4,9.mi$/);
    expect(numeroDoItemLiquidez(item({ valor: 53.71, unidade: "percentil" }))).toBe("P54");
    expect(numeroDoItemLiquidez(item({ valor: null, unidade: "percentil", rotulo: "acima de P99,9" }))).toBe("Acima de P99,9");
  });
  it("indisponível não tem número", () => {
    expect(numeroDoItemLiquidez(item({ disponivel: false, motivo: "preencha investimentos" }))).toBeNull();
  });
  it("o centil do usuário vem do rótulo do item vs_media_da_sua_renda", () => {
    expect(centilDoUsuario([item({ codigo: "vs_media_da_sua_renda", rotulo: "centil 50" })])).toBe(50);
    expect(centilDoUsuario([item({ codigo: "vs_media_da_sua_renda", disponivel: false })])).toBeNull();
    expect(centilDoUsuario(undefined)).toBeNull();
  });
});

describe("título das lacunas", () => {
  it("conhecido, ou derivado do código", () => {
    expect(tituloDaLacuna("sem_distribuicao_publica")).toBe("Sem distribuição pública");
    expect(tituloDaLacuna("algo_novo_da_api")).toBe("Algo novo da api");
  });
});

describe("linhasEua", () => {
  const dist = (codigo: string, k: number): S["DistribuicaoEUA"] => ({
    codigo,
    rotulo: codigo,
    universo: "",
    unidade: "",
    fonte,
    base_preco: "",
    fracao_de_familias_com_zero: null,
    avisos: [],
    percentis: [10, 25, 50, 75, 90, 95, 99, 99.9].map((p) => ({ percentil: p, valor_usd: p * k, valor_brl: { ppc: p * k * 2, cambio: 1 } })),
  });
  it("traz só os percentis da tabela, com o R$ pela PPC", () => {
    const linhas = linhasEua({ fin: dist("FIN", 1), liq: dist("LIQ", 3), conversoes: [] });
    expect(linhas.map((l) => l.percentil)).toEqual([10, 25, 50, 75, 90, 95, 99]);
    expect(linhas[0]).toEqual({ percentil: 10, fin: { brl: 20, usd: 10 }, liq: { brl: 60, usd: 30 } });
  });
});
