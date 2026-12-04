import animate from "tailwindcss-animate";
import type { Config } from "tailwindcss";
import { fontFamily } from "tailwindcss/defaultTheme";
import plugin from "tailwindcss/plugin";

import { ESCALA_TIPOGRAFICA, RAIOS, SOMBRAS, TOKENS_COR } from "./lib/design/tokens";

const cor = (nome: string) => `rgb(var(--${nome}) / <alpha-value>)`;

const numerados = (prefixo: string) =>
  Object.fromEntries(
    TOKENS_COR.filter((t) => t.nome.startsWith(`${prefixo}-`)).map((t) => [t.nome.slice(prefixo.length + 1), cor(t.nome)]),
  );

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: { DEFAULT: "1rem", sm: "1.5rem", lg: "2rem" },
      screens: { "2xl": "80rem" },
    },
    fontSize: Object.fromEntries(
      Object.entries(ESCALA_TIPOGRAFICA).map(([nome, [tamanho, linha]]) => [nome, [tamanho, { lineHeight: linha }]]),
    ),
    borderRadius: {
      ...Object.fromEntries(Object.entries(RAIOS).map(([nome, [valor]]) => [nome, valor])),
      DEFAULT: RAIOS.md[0],
    },
    boxShadow: Object.fromEntries(Object.entries(SOMBRAS).map(([nome, [valor]]) => [nome, valor])),
    extend: {
      colors: {
        background: cor("background"),
        surface: { DEFAULT: cor("surface"), raised: cor("surface-raised") },
        border: cor("border"),
        input: cor("input"),
        ring: cor("ring"),
        foreground: { DEFAULT: cor("foreground"), soft: cor("foreground-soft") },
        muted: { DEFAULT: cor("muted"), foreground: cor("muted-foreground") },
        primary: { DEFAULT: cor("primary"), foreground: cor("primary-foreground") },
        secondary: { DEFAULT: cor("secondary"), foreground: cor("secondary-foreground") },
        accent: { DEFAULT: cor("accent"), foreground: cor("accent-foreground") },
        destructive: { DEFAULT: cor("destructive"), foreground: cor("destructive-foreground") },
        success: { DEFAULT: cor("success"), foreground: cor("success-foreground") },
        warning: { DEFAULT: cor("warning"), foreground: cor("warning-foreground") },
        profit: cor("profit"),
        loss: cor("loss"),
        chart: numerados("chart"),
        sequential: numerados("sequential"),
      },
      fontFamily: {
        sans: ["var(--font-texto)", ...fontFamily.sans],
        display: ["var(--font-display)", ...fontFamily.serif],
      },
      ringOffsetColor: { DEFAULT: "rgb(var(--background))" },
      transitionDuration: { DEFAULT: "150ms" },
      transitionTimingFunction: { DEFAULT: "cubic-bezier(0.2, 0, 0, 1)" },
    },
  },
  plugins: [
    animate,
    /*
     * Variantes de estado que também aceitam `data-forcar`: a página /_design mostra hover, foco e
     * pressionado lado a lado, de forma estática, sem depender do ponteiro. Componentes usam estas
     * variantes no lugar de hover:/focus-visible:/active:.
     */
    plugin(({ addVariant }) => {
      addVariant("estado-hover", ["&:hover", '&[data-forcar~="hover"]']);
      addVariant("estado-foco", ["&:focus-visible", '&[data-forcar~="foco"]']);
      addVariant("estado-ativo", ["&:active", '&[data-forcar~="ativo"]']);
    }),
  ],
};

export default config;
