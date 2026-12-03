"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Paleta } from "@/components/produto/paleta";

import { SeletorTema } from "./seletor-tema";

/**
 * Marca tipográfica: o nome em serifada de display, com um traço curto no acento como assinatura
 * (uma régua de percentil, sem ícone).
 */
function Marca() {
  return (
    <span className="flex items-baseline gap-2">
      <span className="font-display text-xl font-medium tracking-tight text-foreground">
        Calculadora social
      </span>
      <span
        aria-hidden="true"
        className="h-0.5 w-5 translate-y-[-0.2rem] bg-primary"
      />
    </span>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b border-foreground bg-background">
      <div className="flex h-14 items-center justify-between gap-3 px-4 sm:gap-6 sm:px-6">
        <Link
          href="/"
          className="flex min-h-11 items-center rounded-md sm:min-h-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <Marca />
        </Link>
        {/* A /_design tem a sua própria paleta de demonstração (com o mesmo atalho). */}
        <div className="flex items-center gap-2">
          {pathname.startsWith("/_design") ? null : <Paleta />}
          <SeletorTema />
        </div>
      </div>
    </header>
  );
}
