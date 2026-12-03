"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import * as React from "react";

import { ABAS, abaDoCaminho } from "@/lib/abas";
import { cn } from "@/lib/utils";

/**
 * As 10 abas, como links (uma rota por aba): Tab percorre, Enter abre. Os filtros da URL vão junto
 * para a aba seguinte. No celular a barra rola na horizontal e mantém a aba atual à vista.
 */
export function NavAbas({ className }: { className?: string }) {
  const atual = abaDoCaminho(usePathname());
  const busca = useSearchParams().toString();
  const lista = React.useRef<HTMLUListElement>(null);

  React.useEffect(() => {
    lista.current
      ?.querySelector<HTMLElement>('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [atual.slug]);

  return (
    <nav aria-label="Abas" className={cn("border-b border-border", className)}>
      <ul
        ref={lista}
        className="-mb-px flex gap-1 overflow-x-auto px-1 [scrollbar-width:none]"
      >
        {ABAS.map((aba) => {
          const ativa = aba.slug === atual.slug;
          return (
            <li key={aba.slug} className="shrink-0">
              <Link
                href={busca ? `${aba.caminho}?${busca}` : aba.caminho}
                aria-current={ativa ? "page" : undefined}
                className={cn(
                  "relative inline-flex h-11 items-center whitespace-nowrap px-2.5 text-xs font-semibold uppercase tracking-[0.08em] transition-colors",
                  "border-b-2 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  ativa
                    ? "border-foreground text-foreground"
                    : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
                )}
              >
                {aba.titulo}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
