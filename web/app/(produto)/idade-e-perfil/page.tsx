import type { Metadata } from "next";
import { Suspense } from "react";

import { AbaIdadePerfil } from "@/components/produto/aba-idade-perfil";

export const metadata: Metadata = { title: "Idade e perfil" };

export default function IdadeEPerfil() {
  return (
    <Suspense>
      <AbaIdadePerfil />
    </Suspense>
  );
}
