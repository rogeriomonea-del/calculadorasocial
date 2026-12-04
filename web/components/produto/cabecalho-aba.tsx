import type { ReactNode } from "react";

/**
 * Título e introdução de uma aba. Componente de servidor, renderizado fora do Suspense da página: o
 * h1 e o texto chegam no HTML, antes do JavaScript, e são o elemento de LCP.
 */
export function CabecalhoAba({
  titulo,
  children,
}: {
  titulo: string;
  children: ReactNode;
}) {
  return (
    <header className="max-w-3xl">
      <h1
        id="titulo-aba"
        className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
      >
        {titulo}
      </h1>
      <p className="mt-2 max-w-prose text-base leading-relaxed text-foreground-soft">
        {children}
      </p>
    </header>
  );
}
