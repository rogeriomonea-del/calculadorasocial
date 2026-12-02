import type { Metadata } from "next";

import { AbaEmConstrucao } from "@/components/produto/aba-em-construcao";

export const metadata: Metadata = { title: "Por UF" };

export default function PorUf() {
  return <AbaEmConstrucao slug="por-uf" />;
}
