import type { Metadata } from "next";
import { Suspense } from "react";

import { AbaMundo } from "@/components/produto/aba-mundo";
import { CabecalhoAba } from "@/components/produto/cabecalho-aba";
import { EsqueletoAba } from "@/components/produto/esqueleto-aba";

export const metadata: Metadata = { title: "Mundo" };

/** O cabeçalho vem do servidor, fora do Suspense; o conteúdo, que lê os filtros da URL, só no cliente. */
export default function Mundo() {
  return (
    <div className="grid gap-8">
      <CabecalhoAba titulo="Mundo">
        A sua renda per capita, em dólares por dia pela paridade de poder de compra de 2021, entre as pessoas do mundo e de cada
        país (Banco Mundial, Plataforma de Pobreza e Desigualdade).
      </CabecalhoAba>
      <Suspense fallback={<EsqueletoAba />}>
        <AbaMundo />
      </Suspense>
    </div>
  );
}
