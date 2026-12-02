import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function Inicio() {
  return (
    <section className="max-w-2xl">
      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Em construção</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">Calculadora social</h1>
      <p className="mt-4 text-base leading-relaxed">
        Descubra em que ponto da distribuição de renda você está, no Brasil e no mundo, com a fonte de cada
        número à vista. A calculadora chega nas próximas etapas; por ora, esta versão traz só as fundações
        visuais.
      </p>
      <Button asChild variant="outline" className="mt-8">
        <Link href="/_design">Ver as fundações</Link>
      </Button>
    </section>
  );
}
