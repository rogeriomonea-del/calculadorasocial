import type { Metadata } from "next";

import { AbaEmConstrucao } from "@/components/produto/aba-em-construcao";

export const metadata: Metadata = { title: "Declarantes de IR" };

export default function DeclarantesIr() {
  return <AbaEmConstrucao slug="declarantes-ir" />;
}
