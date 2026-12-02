import type { Metadata } from "next";
import { Suspense } from "react";

import { AbaEua } from "@/components/produto/aba-eua";
import { CabecalhoAba } from "@/components/produto/cabecalho-aba";
import { EsqueletoAba } from "@/components/produto/esqueleto-aba";

export const metadata: Metadata = { title: "EUA" };

/** O cabeçalho vem do servidor, fora do Suspense; o conteúdo, que lê os filtros da URL, só no cliente. */
export default function Eua() {
  return (
    <div className="grid gap-8">
      <CabecalhoAba titulo="EUA">
        A sua renda familiar entre os domicílios americanos (Census Bureau) e o seu patrimônio líquido entre as famílias
        americanas (Survey of Consumer Finances, Federal Reserve), em dólares pela paridade de poder de compra (PPC) ou pelo
        câmbio.
      </CabecalhoAba>
      <Suspense fallback={<EsqueletoAba />}>
        <AbaEua />
      </Suspense>
    </div>
  );
}
