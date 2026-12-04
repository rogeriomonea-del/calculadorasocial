import type { Metadata } from "next";
import { Suspense } from "react";

import { AbaGrandesFortunas } from "@/components/produto/aba-grandes-fortunas";
import { CabecalhoAba } from "@/components/produto/cabecalho-aba";
import { EsqueletoAba } from "@/components/produto/esqueleto-aba";

export const metadata: Metadata = { title: "Grandes fortunas" };

/** O cabeçalho vem do servidor, fora do Suspense; o conteúdo, que lê o perfil no cliente, só depois. */
export default function GrandesFortunas() {
  return (
    <div className="grid gap-8">
      <CabecalhoAba titulo="Grandes fortunas">
        O seu patrimônio e a sua renda diante dos bilionários do Brasil e do mundo, pela lista anual da Forbes: uma comparação direta de valores, sem
        posição nem percentil.
      </CabecalhoAba>
      <Suspense fallback={<EsqueletoAba />}>
        <AbaGrandesFortunas />
      </Suspense>
    </div>
  );
}
