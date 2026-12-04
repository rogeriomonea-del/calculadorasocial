import { QueryClient } from "@tanstack/react-query";

export function criarQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Os dados vêm de um release estático: não há por que refazer a busca ao focar a janela.
        staleTime: 5 * 60 * 1000,
        refetchOnWindowFocus: false,
        retry: 1,
      },
    },
  });
}
