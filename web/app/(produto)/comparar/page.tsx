import type { Metadata } from "next";

import { AbaEmConstrucao } from "@/components/produto/aba-em-construcao";

export const metadata: Metadata = { title: "Comparar" };

export default function Comparar() {
  return <AbaEmConstrucao slug="comparar" />;
}
