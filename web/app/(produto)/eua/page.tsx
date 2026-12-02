import type { Metadata } from "next";
import { Suspense } from "react";

import { AbaEua } from "@/components/produto/aba-eua";

export const metadata: Metadata = { title: "EUA" };

export default function Eua() {
  return (
    <Suspense>
      <AbaEua />
    </Suspense>
  );
}
