import type { Metadata } from "next";
import { Suspense } from "react";

import { AbaPatrimonio } from "@/components/produto/aba-patrimonio";
import { CabecalhoAba } from "@/components/produto/cabecalho-aba";
import { EsqueletoAba } from "@/components/produto/esqueleto-aba";

export const metadata: Metadata = { title: "Patrimônio" };

/** O cabeçalho vem do servidor, fora do Suspense; o conteúdo, que lê os filtros da URL, só no cliente. */
export default function Patrimonio() {
  return (
    <div className="grid gap-8">
      <CabecalhoAba titulo="Patrimônio">
        Os seus bens entre os bens declarados ao Imposto de Renda (Receita Federal) e, à parte, o seu patrimônio líquido entre as
        famílias americanas (Survey of Consumer Finances, Federal Reserve).
      </CabecalhoAba>
      <Suspense fallback={<EsqueletoAba />}>
        <AbaPatrimonio />
      </Suspense>
    </div>
  );
}
