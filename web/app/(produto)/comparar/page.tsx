import type { Metadata } from "next";
import { Suspense } from "react";

import { AbaComparar } from "@/components/produto/aba-comparar";

export const metadata: Metadata = { title: "Comparar" };

export default function Comparar() {
  return (
    <Suspense>
      <AbaComparar />
    </Suspense>
  );
}
