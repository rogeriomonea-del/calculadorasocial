import type { Metadata } from "next";
import { Suspense } from "react";

import { AbaMundo } from "@/components/produto/aba-mundo";

export const metadata: Metadata = { title: "Mundo" };

export default function Mundo() {
  return (
    <Suspense>
      <AbaMundo />
    </Suspense>
  );
}
