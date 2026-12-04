import { Suspense } from "react";

import { AbaResumo } from "@/components/produto/aba-resumo";
import { CabecalhoAba } from "@/components/produto/cabecalho-aba";
import { EsqueletoAba } from "@/components/produto/esqueleto-aba";

/** O cabeçalho vem do servidor, fora do Suspense; o conteúdo, que lê os filtros da URL, só no cliente. */
export default function Resumo() {
  return (
    <div className="grid gap-8">
      <CabecalhoAba titulo="Resumo">
        A sua posição em cada distribuição oficial. Cada número compara você com um grupo diferente — residentes, declarantes de
        IR, famílias americanas, o mundo —, com o universo e o ano ao lado.
      </CabecalhoAba>
      <Suspense fallback={<EsqueletoAba />}>
        <AbaResumo />
      </Suspense>
    </div>
  );
}
