import type { Metadata } from "next";
import { Suspense } from "react";

import { AbaPorUf } from "@/components/produto/aba-por-uf";
import { CabecalhoAba } from "@/components/produto/cabecalho-aba";
import { EsqueletoAba } from "@/components/produto/esqueleto-aba";

export const metadata: Metadata = { title: "Por UF" };

/** O cabeçalho vem do servidor, fora do Suspense; o conteúdo, que lê os filtros da URL, só no cliente. */
export default function PorUf() {
  return (
    <div className="grid gap-8">
      <CabecalhoAba titulo="Por UF">
        As 27 UFs lado a lado: o P50 de cada uma e, com o seu perfil, a posição que a mesma renda teria entre os residentes de
        cada UF (PNAD Contínua, IBGE). Cada UF é comparada só com a própria distribuição.
      </CabecalhoAba>
      <Suspense fallback={<EsqueletoAba />}>
        <AbaPorUf />
      </Suspense>
    </div>
  );
}
