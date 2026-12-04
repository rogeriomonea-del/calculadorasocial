import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Regra do sistema de design: components/ e app/ só usam tokens semânticos (bg-surface,
 * text-muted-foreground…). Cor crua do Tailwind (bg-slate-800, text-indigo-400, bg-white), hex
 * e rgb() com números ficam proibidos; os valores moram em lib/design/tokens.ts e globals.css.
 */

const PALETA =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const UTILITARIOS =
  "bg|text|border(?:-[trblxyse])?|ring(?:-offset)?|outline|fill|stroke|from|via|to|divide|placeholder|shadow|decoration|accent|caret";

const PADROES: { nome: string; regex: RegExp }[] = [
  { nome: "cor da paleta do Tailwind", regex: new RegExp(`\\b(?:${UTILITARIOS})-(?:${PALETA})-\\d{2,3}\\b`, "g") },
  { nome: "branco/preto do Tailwind", regex: new RegExp(`\\b(?:${UTILITARIOS})-(?:white|black)\\b`, "g") },
  { nome: "hex", regex: /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g },
  { nome: "rgb()/hsl()/oklch()… com números", regex: /\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(\s*\d/g },
  {
    nome: "nome de cor CSS em string",
    regex: /["'`](?:white|black|red|green|blue|gray|grey|silver|yellow|orange|purple|pink|navy|teal)["'`]/g,
  },
];

export function encontrarCoresCruas(texto: string): string[] {
  const achados: string[] = [];
  texto.split("\n").forEach((linha, i) => {
    for (const { nome, regex } of PADROES) {
      for (const m of linha.matchAll(regex)) achados.push(`${i + 1}: ${m[0]} (${nome})`);
    }
  });
  return achados;
}

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return /\.(tsx?|mdx?)$/.test(nome) ? [caminho] : [];
  });
}

const RAIZ = resolve(__dirname, "../..");

describe("detector de cor crua", () => {
  it.each([
    "bg-slate-800",
    "hover:text-indigo-400",
    "border-t-rose-500/50",
    "bg-white",
    "text-black/50",
    'style={{ color: "#4f46e5" }}',
    "bg-[#0f172a]",
    "rgb(15 23 42)",
  ])("acusa %s", (amostra) => {
    expect(encontrarCoresCruas(amostra)).not.toEqual([]);
  });

  it.each(["bg-surface", "text-muted-foreground", "ring-ring/50", "rgb(var(--primary))", 'href="#conteudo"', "bg-chart-3"])(
    "aceita %s",
    (amostra) => {
      expect(encontrarCoresCruas(amostra)).toEqual([]);
    },
  );
});

describe("components/, app/ e lib/charts/ não usam cor crua", () => {
  for (const pasta of ["components", "app", "lib/charts"]) {
    it(pasta, () => {
      const violacoes = arquivos(join(RAIZ, pasta)).flatMap((arquivo) =>
        encontrarCoresCruas(readFileSync(arquivo, "utf8")).map((v) => `${relative(RAIZ, arquivo)}:${v}`),
      );
      expect(violacoes).toEqual([]);
    });
  }
});
