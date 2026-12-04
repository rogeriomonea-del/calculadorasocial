import type { ReactNode } from "react";

import { Casca } from "@/components/produto/casca";

export default function LayoutProduto({ children }: { children: ReactNode }) {
  return <Casca>{children}</Casca>;
}
