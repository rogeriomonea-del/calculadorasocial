import type { Metadata } from "next";
import { Suspense } from "react";

import { AbaBrasil } from "@/components/produto/aba-brasil";
import { CabecalhoAba } from "@/components/produto/cabecalho-aba";
import { EsqueletoAba } from "@/components/produto/esqueleto-aba";

export const metadata: Metadata = { title: "Brasil" };

/** O cabeçalho vem do servidor, fora do Suspense; o conteúdo, que lê os filtros da URL, só no cliente. */
export default function Brasil() {
  return (
    <div className="grid gap-8">
      <CabecalhoAba titulo="Brasil">
        A sua renda entre os residentes do Brasil (PNAD Contínua, IBGE): per capita, dividindo a renda da família pelas pessoas, e
        pessoal, entre quem tem 14 anos ou mais.
      </CabecalhoAba>
      <Suspense fallback={<EsqueletoAba />}>
        <AbaBrasil />
      </Suspense>
    </div>
  );
}
