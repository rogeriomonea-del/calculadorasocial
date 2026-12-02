import type { Metadata } from "next";

import { AbaEmConstrucao } from "@/components/produto/aba-em-construcao";

export const metadata: Metadata = { title: "Brasil" };

export default function Brasil() {
  return <AbaEmConstrucao slug="brasil" />;
}
