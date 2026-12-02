import type { Metadata } from "next";
import { Suspense } from "react";

import { AbaBrasil } from "@/components/produto/aba-brasil";

export const metadata: Metadata = { title: "Brasil" };

export default function Brasil() {
  return (
    <Suspense>
      <AbaBrasil />
    </Suspense>
  );
}
