import type { Metadata } from "next";
import { Suspense } from "react";

import { AbaDeclarantesIr } from "@/components/produto/aba-declarantes-ir";
import { CabecalhoAba } from "@/components/produto/cabecalho-aba";
import { EsqueletoAba } from "@/components/produto/esqueleto-aba";

export const metadata: Metadata = { title: "Declarantes de IR" };

/** O cabeçalho vem do servidor, fora do Suspense; o conteúdo, que lê os filtros da URL, só no cliente. */
export default function DeclarantesIr() {
  return (
    <div className="grid gap-8">
      <CabecalhoAba titulo="Declarantes de IR">
        A sua renda entre quem declarou o Imposto de Renda Pessoa Física em 2025 (ano-calendário 2024), pelos centis publicados
        pela Receita Federal. A Receita ordena os declarantes de 11 jeitos diferentes, um por conceito de renda.
      </CabecalhoAba>
      <Suspense fallback={<EsqueletoAba />}>
        <AbaDeclarantesIr />
      </Suspense>
    </div>
  );
}
