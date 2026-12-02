import type { Metadata } from "next";

import { AbaEmConstrucao } from "@/components/produto/aba-em-construcao";

export const metadata: Metadata = { title: "Mundo" };

export default function Mundo() {
  return <AbaEmConstrucao slug="mundo" />;
}
