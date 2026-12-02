import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";

import { SiteHeader } from "@/components/layout/site-header";
import { Toaster } from "@/components/ui/toast";
import { tokenCor } from "@/lib/design/tokens";

import "./globals.css";
import { Providers } from "./providers";

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: "Calculadora social", template: "%s · Calculadora social" },
  description: "Onde sua renda está na distribuição brasileira e mundial, com as fontes de cada número.",
};

export const viewport: Viewport = {
  themeColor: tokenCor("background").hex,
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={inter.variable}>
      <body className="min-h-dvh">
        <a
          href="#conteudo"
          className="sr-only rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50"
        >
          Pular para o conteúdo
        </a>
        <Providers>
          <SiteHeader />
          <main id="conteudo" className="container py-10 sm:py-12">
            {children}
          </main>
          <Toaster />
        </Providers>
      </body>
    </html>
  );
}
