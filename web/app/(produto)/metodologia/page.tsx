import type { Metadata } from "next";

import { AbaMetodologia } from "@/components/produto/aba-metodologia";

export const metadata: Metadata = { title: "Metodologia e fontes" };

export default function Metodologia() {
  return <AbaMetodologia />;
}
