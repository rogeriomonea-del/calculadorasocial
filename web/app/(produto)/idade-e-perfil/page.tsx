import type { Metadata } from "next";

import { AbaEmConstrucao } from "@/components/produto/aba-em-construcao";

export const metadata: Metadata = { title: "Idade e perfil" };

export default function IdadeEPerfil() {
  return <AbaEmConstrucao slug="idade-e-perfil" />;
}
