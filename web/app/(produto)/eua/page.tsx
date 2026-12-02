import type { Metadata } from "next";

import { AbaEmConstrucao } from "@/components/produto/aba-em-construcao";

export const metadata: Metadata = { title: "EUA" };

export default function Eua() {
  return <AbaEmConstrucao slug="eua" />;
}
