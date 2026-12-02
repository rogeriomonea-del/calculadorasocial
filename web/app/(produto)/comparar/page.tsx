import type { Metadata } from "next";
import { Suspense } from "react";

import { AbaComparar } from "@/components/produto/aba-comparar";
import { CabecalhoAba } from "@/components/produto/cabecalho-aba";
import { EsqueletoAba } from "@/components/produto/esqueleto-aba";

export const metadata: Metadata = { title: "Comparar" };

/** O cabeçalho vem do servidor, fora do Suspense; o conteúdo, que lê os filtros da URL, só no cliente. */
export default function Comparar() {
  return (
    <div className="grid gap-8">
      <CabecalhoAba titulo="Comparar">
        Até três cenários lado a lado — o seu perfil de hoje e dois derivados dele — com a posição de cada um calculada pela calculadora e
        a diferença de percentil em cada camada.
      </CabecalhoAba>
      <Suspense fallback={<EsqueletoAba />}>
        <AbaComparar />
      </Suspense>
    </div>
  );
}
