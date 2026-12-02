import type { Metadata } from "next";
import { Suspense } from "react";

import { AbaDeclarantesIr } from "@/components/produto/aba-declarantes-ir";

export const metadata: Metadata = { title: "Declarantes de IR" };

export default function DeclarantesIr() {
  return (
    <Suspense>
      <AbaDeclarantesIr />
    </Suspense>
  );
}
