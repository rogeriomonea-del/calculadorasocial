"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const ITENS = [
  { href: "/", rotulo: "Início" },
  { href: "/_design", rotulo: "Fundações" },
] as const;

function ativo(href: string, pathname: string): boolean {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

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
      <div className="container flex h-14 items-center gap-6">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-md text-sm font-semibold tracking-tight text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <Marca />
          Calculadora social
        </Link>
        <nav aria-label="Principal" className="flex items-center gap-1">
          {ITENS.map((item) => {
            const atual = ativo(item.href, pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={atual ? "page" : undefined}
                className={cn(
                  "whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  atual
                    ? "bg-secondary text-secondary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {item.rotulo}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
