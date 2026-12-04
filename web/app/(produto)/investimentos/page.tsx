import type { Metadata } from "next";
import { Suspense } from "react";

import { AbaInvestimentos } from "@/components/produto/aba-investimentos";
import { CabecalhoAba } from "@/components/produto/cabecalho-aba";
import { EsqueletoAba } from "@/components/produto/esqueleto-aba";

export const metadata: Metadata = { title: "Investimentos" };

/** O cabeçalho vem do servidor, fora do Suspense; o conteúdo, que lê o perfil no cliente, só depois. */
export default function Investimentos() {
  return (
    <div className="grid gap-8">
      <CabecalhoAba titulo="Investimentos">
        Quanto do seu patrimônio é dinheiro de verdade: aplicações e saldo em
        conta, o que dá para usar sem vender a casa. No Brasil, ter isso é raro
        — e medir, mais ainda.
      </CabecalhoAba>
      <Suspense fallback={<EsqueletoAba />}>
        <AbaInvestimentos />
      </Suspense>
    </div>
  );
}
