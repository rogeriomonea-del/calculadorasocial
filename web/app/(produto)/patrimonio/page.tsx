import type { Metadata } from "next";
import { Suspense } from "react";

import { AbaPatrimonio } from "@/components/produto/aba-patrimonio";

export const metadata: Metadata = { title: "Patrimônio" };

export default function Patrimonio() {
  return (
    <Suspense>
      <AbaPatrimonio />
    </Suspense>
  );
}
