"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Paleta } from "@/components/produto/paleta";

import { SeletorTema } from "./seletor-tema";

/** Marca: três barras crescentes (a distribuição de renda), cor sólida, sem gradiente. */
function Marca() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5 text-primary">
      <rect x="2" y="11" width="4" height="7" rx="1" fill="currentColor" opacity="0.45" />
      <rect x="8" y="7" width="4" height="11" rx="1" fill="currentColor" opacity="0.7" />
      <rect x="14" y="2" width="4" height="16" rx="1" fill="currentColor" />
    </svg>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background">
      <div className="flex h-14 items-center justify-between gap-3 px-4 sm:gap-6 sm:px-6">
        <Link
          href="/"
          className="flex min-h-11 items-center gap-2 rounded-md text-sm font-semibold sm:min-h-0 tracking-tight text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <Marca />
          Calculadora social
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
