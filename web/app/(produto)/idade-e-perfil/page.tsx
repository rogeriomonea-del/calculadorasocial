import type { Metadata } from "next";
import { Suspense } from "react";

import { AbaIdadePerfil } from "@/components/produto/aba-idade-perfil";
import { CabecalhoAba } from "@/components/produto/cabecalho-aba";
import { EsqueletoAba } from "@/components/produto/esqueleto-aba";

export const metadata: Metadata = { title: "Idade e perfil" };

/** O cabeçalho vem do servidor, fora do Suspense; o conteúdo, que lê os filtros da URL, só no cliente. */
export default function IdadeEPerfil() {
  return (
    <div className="grid gap-8">
      <CabecalhoAba titulo="Idade e perfil">
        A sua renda entre pessoas da mesma faixa etária, sexo e UF (microdados da PNAD Contínua, IBGE) e, à parte, as médias que a
        Receita Federal publica por idade e sexo, que são referências e não posições.
      </CabecalhoAba>
      <Suspense fallback={<EsqueletoAba />}>
        <AbaIdadePerfil />
      </Suspense>
    </div>
  );
}
