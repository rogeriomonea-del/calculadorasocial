import { Suspense } from "react";

import { AbaResumo } from "@/components/produto/aba-resumo";

export default function Resumo() {
  return (
    <Suspense>
      <AbaResumo />
    </Suspense>
  );
}
