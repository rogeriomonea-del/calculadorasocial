import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  contraste,
  hexDoTema,
  hexParaCanais,
  luminancia,
  PARES_CONTRASTE,
  TEMAS,
  TOKENS_COR,
  type Tema,
} from "@/lib/design/tokens";

const raiz = resolve(__dirname, "../..");
const css = readFileSync(resolve(raiz, "app/globals.css"), "utf8");
const doc = readFileSync(resolve(raiz, "../docs/design-tokens-calculadora.md"), "utf8");

function variaveis(bloco: string): Map<string, string> {
  const mapa = new Map<string, string>();
  for (const m of bloco.matchAll(/--([a-z0-9-]+):\s*(\d+ \d+ \d+);/g)) {
    mapa.set(m[1] ?? "", m[2] ?? "");
  }
  return mapa;
}

/** Corpo do bloco CSS que começa em `seletor` (primeira `{` até a `}` que fecha, sem aninhamento). */
function corpo(seletor: string): string {
  const ini = css.indexOf(seletor);
  if (ini < 0) throw new Error(`Seletor ausente no globals.css: ${seletor}`);
  const abre = css.indexOf("{", ini);
  const fecha = css.indexOf("}", abre);
  return css.slice(abre + 1, fecha);
}

/** Os três blocos que declaram cor: claro, escuro por escolha e escuro pelo sistema. */
const BLOCOS: Record<string, { tema: Tema; vars: Map<string, string> }> = {
  ":root, [data-tema=claro]": { tema: "claro", vars: variaveis(corpo(':root,\n  [data-tema="claro"]')) },
  '[data-tema="escuro"]': { tema: "escuro", vars: variaveis(corpo('[data-tema="escuro"]')) },
  "@media (prefers-color-scheme: dark) :root:not([data-tema])": {
    tema: "escuro",
    vars: variaveis(corpo(":root:not([data-tema])")),
  },
};

describe("contraste WCAG (cálculo)", () => {
  it("bate com valores de referência", () => {
    expect(contraste("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contraste("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    // Referência conhecida: #767676 sobre branco = 4,54:1
    expect(contraste("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
  });
});

describe.each(TEMAS)("pares de contraste declarados, tema %s", (tema) => {
  it.each(PARES_CONTRASTE.map((p) => [`${p.frente} sobre ${p.fundo} (${p.uso})`, p] as const))("%s", (_nome, par) => {
    const razao = contraste(hexDoTema(par.frente, tema), hexDoTema(par.fundo, tema));
    expect(
      razao,
      `[${tema}] ${par.frente} sobre ${par.fundo}: ${razao.toFixed(2)}:1 < ${par.minimo}:1`,
    ).toBeGreaterThanOrEqual(par.minimo);
  });
});

describe("consistência dos tokens", () => {
  describe.each(Object.entries(BLOCOS))("bloco %s", (_nome, { tema, vars }) => {
    it.each(TOKENS_COR.map((t) => [t.nome, t] as const))("declara --%s com o valor do registro", (_n, t) => {
      expect(vars.get(t.nome)).toBe(hexParaCanais(t[tema]));
    });

    it("não declara cor fora do registro", () => {
      const nomes = new Set<string>(TOKENS_COR.map((t) => t.nome));
      expect([...vars.keys()].filter((n) => !nomes.has(n))).toEqual([]);
    });
  });

  it.each(TOKENS_COR.map((t) => [t.nome, t] as const))("o documento traz %s com os dois valores", (_n, t) => {
    expect(doc).toContain(`| \`${t.nome}\` | \`${t.claro}\` | \`${t.escuro}\` |`);
  });

  it("os temas são de fato diferentes e o claro é claro", () => {
    expect(luminancia(hexDoTema("background", "claro"))).toBeGreaterThan(0.5);
    expect(luminancia(hexDoTema("background", "escuro"))).toBeLessThan(0.05);
  });

  it("o fundo claro é papel quente: nem branco puro nem cinza-azulado", () => {
    const [r = 0, g = 0, b = 0] = hexParaCanais(hexDoTema("background", "claro")).split(" ").map(Number);
    expect(r).toBeLessThan(255);
    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(b + 10);
  });

  it("a escala sequencial é monotônica: mais escura no claro, mais clara no escuro", () => {
    for (const tema of TEMAS) {
      const seq = TOKENS_COR.filter((t) => t.grupo === "sequencial").map((t) => luminancia(t[tema]));
      expect(seq).toHaveLength(6);
      for (let i = 1; i < seq.length; i++) {
        const passo = (seq[i] ?? 0) - (seq[i - 1] ?? 0);
        expect(tema === "claro" ? -passo : passo, `${tema}, passo ${i}`).toBeGreaterThan(0);
      }
    }
  });

  it("a ponta baixa da escala sequencial fica a pelo menos 2:1 do cartão nos dois temas", () => {
    for (const tema of TEMAS) {
      expect(contraste(hexDoTema("sequential-1", tema), hexDoTema("surface", tema)), tema).toBeGreaterThanOrEqual(2);
    }
  });

  it("há 8 cores de gráfico distintas em cada tema", () => {
    for (const tema of TEMAS) {
      const graf = TOKENS_COR.filter((t) => t.grupo === "gráfico").map((t) => t[tema]);
      expect(new Set(graf).size, tema).toBe(8);
    }
  });

  it("o acento (primary) não é matiz de nenhuma série de gráfico", () => {
    const matiz = (hex: string) => {
      const [r = 0, g = 0, b = 0] = hexParaCanais(hex).split(" ").map((v) => Number(v) / 255);
      const max = Math.max(r, g, b);
      const d = max - Math.min(r, g, b);
      if (d === 0) return 0;
      const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return (h * 60 + 360) % 360;
    };
    for (const tema of TEMAS) {
      const acento = matiz(hexDoTema("primary", tema));
      for (const t of TOKENS_COR.filter((x) => x.grupo === "gráfico")) {
        expect(Math.abs(matiz(t[tema]) - acento), `${tema} ${t.nome}`).toBeGreaterThan(25);
      }
    }
  });
});
