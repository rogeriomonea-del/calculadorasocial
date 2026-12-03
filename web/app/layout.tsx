import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";

import { SiteHeader } from "@/components/layout/site-header";
import { Toaster } from "@/components/ui/toast";
import { tokenCor } from "@/lib/design/tokens";
import { SCRIPT_TEMA } from "@/lib/tema/preferencia";

import "./globals.css";
import { Providers } from "./providers";

/*
 * Fontes auto-hospedadas (pacotes @fontsource-variable, sem Google Fonts no build), só o subconjunto
 * latino e o eixo de peso. Source Sans 3 é o texto; Fraunces é a serifada de display (títulos e o
 * número-herói). As duas aparecem acima da dobra, por isso ambas têm pré-carga.
 */
const texto = localFont({
  src: "../node_modules/@fontsource-variable/source-sans-3/files/source-sans-3-latin-wght-normal.woff2",
  weight: "200 900",
  display: "swap",
  variable: "--font-texto",
});
const display = localFont({
  src: "../node_modules/@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-display",
});

export const metadata: Metadata = {
  title: { default: "Calculadora social", template: "%s · Calculadora social" },
  description: "Onde sua renda está na distribuição brasileira e mundial, com as fontes de cada número.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: tokenCor("background").claro },
    { media: "(prefers-color-scheme: dark)", color: tokenCor("background").escuro },
  ],
  colorScheme: "light dark",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: o script do <head> põe `data-tema` no <html> antes da hidratação.
    <html lang="pt-BR" className={`${texto.variable} ${display.variable}`} suppressHydrationWarning>
      <head>
        {/* Aplica a escolha salva antes da primeira pintura (sem piscar). */}
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body className="min-h-dvh">
        <a
          href="#conteudo"
          className="sr-only rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50"
        >
          Pular para o conteúdo
        </a>
        <Providers>
          <SiteHeader />
          {children}
          <Toaster />
        </Providers>
      </body>
    </html>
  );
}
