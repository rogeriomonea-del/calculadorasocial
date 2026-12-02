import type { Metadata } from "next";

import { AbaEmConstrucao } from "@/components/produto/aba-em-construcao";

export const metadata: Metadata = { title: "Patrimônio" };

export default function Patrimonio() {
  return <AbaEmConstrucao slug="patrimonio" />;
}
