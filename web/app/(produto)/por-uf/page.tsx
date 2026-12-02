import type { Metadata } from "next";
import { Suspense } from "react";

import { AbaPorUf } from "@/components/produto/aba-por-uf";

export const metadata: Metadata = { title: "Por UF" };

export default function PorUf() {
  return (
    <Suspense>
      <AbaPorUf />
    </Suspense>
  );
}
