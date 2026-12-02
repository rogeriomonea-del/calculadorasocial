import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { contraste, hexParaCanais, luminancia, PARES_CONTRASTE, tokenCor, TOKENS_COR } from "@/lib/design/tokens";

const raiz = resolve(__dirname, "../..");
const css = readFileSync(resolve(raiz, "app/globals.css"), "utf8");
const doc = readFileSync(resolve(raiz, "../docs/design-tokens-calculadora.md"), "utf8");

function variaveisRoot(): Map<string, string> {
  const bloco = /:root\s*\{([\s\S]*?)\n\s*\}/.exec(css)?.[1] ?? "";
  const mapa = new Map<string, string>();
  for (const m of bloco.matchAll(/--([a-z0-9-]+):\s*(\d+ \d+ \d+);/g)) {
    mapa.set(m[1] ?? "", m[2] ?? "");
  }
  return mapa;
}

describe("contraste WCAG (cálculo)", () => {
  it("bate com valores de referência", () => {
    expect(contraste("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contraste("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    // Referência conhecida: #767676 sobre branco = 4,54:1
    expect(contraste("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
  });
});

describe("pares de contraste declarados", () => {
  it.each(PARES_CONTRASTE.map((p) => [`${p.frente} sobre ${p.fundo} (${p.uso})`, p] as const))(
    "%s",
    (_nome, par) => {
      const razao = contraste(tokenCor(par.frente).hex, tokenCor(par.fundo).hex);
      expect(razao, `${par.frente} sobre ${par.fundo}: ${razao.toFixed(2)}:1 < ${par.minimo}:1`).toBeGreaterThanOrEqual(
        par.minimo,
      );
    },
  );
});

describe("consistência dos tokens", () => {
  const vars = variaveisRoot();

  it.each(TOKENS_COR.map((t) => [t.nome, t] as const))("globals.css declara --%s com o valor do registro", (_n, t) => {
    expect(vars.get(t.nome)).toBe(hexParaCanais(t.hex));
  });

  it("globals.css não declara cor fora do registro", () => {
    const nomes = new Set<string>(TOKENS_COR.map((t) => t.nome));
    expect([...vars.keys()].filter((n) => !nomes.has(n))).toEqual([]);
  });

  it.each(TOKENS_COR.map((t) => [t.nome, t] as const))("o documento traz %s com o mesmo valor", (_n, t) => {
    expect(doc).toContain(`| \`${t.nome}\` | \`${t.hex}\` |`);
  });

  it("a escala sequencial clareia a cada passo", () => {
    const seq = TOKENS_COR.filter((t) => t.grupo === "sequencial").map((t) => luminancia(t.hex));
    expect(seq).toHaveLength(6);
    for (let i = 1; i < seq.length; i++) {
      expect(seq[i]).toBeGreaterThan(seq[i - 1] ?? Infinity);
    }
  });

  it("a ponta baixa da escala sequencial fica a pelo menos 2:1 do cartão (validador --ordinal)", () => {
    const primeira = TOKENS_COR.find((t) => t.nome === "sequential-1");
    expect(contraste(primeira?.hex ?? "#000000", tokenCor("surface").hex)).toBeGreaterThanOrEqual(2);
  });

  it("há 8 cores de gráfico distintas", () => {
    const graf = TOKENS_COR.filter((t) => t.grupo === "gráfico").map((t) => t.hex);
    expect(new Set(graf).size).toBe(8);
  });
});
