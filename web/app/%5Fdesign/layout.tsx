import type { ReactNode } from "react";

export default function LayoutDesign({ children }: { children: ReactNode }) {
  return (
    <main id="conteudo" className="container py-10 sm:py-12">
      {children}
    </main>
  );
}
