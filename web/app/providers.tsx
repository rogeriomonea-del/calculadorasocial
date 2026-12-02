"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { useState, type ReactNode } from "react";

import { criarQueryClient } from "@/lib/state/query-client";

export function Providers({ children }: { children: ReactNode }) {
  // Um QueryClient por montagem no cliente; no servidor, um por requisição.
  const [queryClient] = useState(criarQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <NuqsAdapter>{children}</NuqsAdapter>
    </QueryClientProvider>
  );
}
