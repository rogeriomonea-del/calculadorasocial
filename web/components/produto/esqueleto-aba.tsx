import { Skeleton } from "@/components/ui/skeleton";

/**
 * Fallback do Suspense de uma aba, enquanto o conteúdo (que lê os filtros da URL) só existe no
 * cliente. Alturas fixas: o espaço do conteúdo fica reservado desde o HTML do servidor.
 */
export function EsqueletoAba() {
  return (
    <div role="status" className="grid gap-8">
      <span className="sr-only">Carregando a aba</span>
      <Skeleton className="h-28 w-full max-w-3xl" />
      <Skeleton className="h-72 w-full" />
    </div>
  );
}
