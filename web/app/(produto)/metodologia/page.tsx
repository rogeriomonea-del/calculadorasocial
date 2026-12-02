import type { Metadata } from "next";

import { AbaEmConstrucao } from "@/components/produto/aba-em-construcao";

export const metadata: Metadata = { title: "Metodologia e fontes" };

export default function Metodologia() {
  return <AbaEmConstrucao slug="metodologia" />;
}
