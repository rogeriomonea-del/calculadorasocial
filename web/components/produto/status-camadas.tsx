"use client";

import { InlineNotice } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/skeleton";
import { usePosicaoDoPerfil } from "@/lib/state/perfil-contexto";
import { cn } from "@/lib/utils";

/** Motivo da API ("preencha X para ver isto") como frase: inicial maiúscula e ponto final. */
function frase(texto: string): string {
  const t = texto.charAt(0).toUpperCase() + texto.slice(1);
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

/** Quantas camadas têm resultado com o perfil (a mesma métrica do painel); null enquanto não há resposta. */
export function useContagemCamadas(): { com: number; total: number } | null {
  const posicao = usePosicaoDoPerfil();
  if (posicao.vazio) return { com: 0, total: 0 };
  if (!posicao.data) return null;
  return { com: posicao.data.camadas.filter((c) => c.disponivel).length, total: posicao.data.camadas.length };
}

/** "7 de 9 camadas com resultado", com o que falta para ligar as outras (texto da API). */
export function ResumoCamadas({ className }: { className?: string }) {
  const posicao = usePosicaoDoPerfil();
  if (posicao.vazio) {
    return <p className={cn("text-sm text-muted-foreground", className)}>Preencha qualquer campo para ver em quais camadas você aparece.</p>;
  }
  if (!posicao.data) {
    if (posicao.error?.apiFora) {
      return <p className={cn("text-sm text-muted-foreground", className)}>Sem conexão com os dados agora: as camadas aparecem quando a calculadora voltar.</p>;
    }
    if (posicao.error) {
      return (
        <InlineNotice motivo="parcial" className={className}>
          Não foi possível calcular a posição: {posicao.error.message}.
        </InlineNotice>
      );
    }
    return <Skeleton className={cn("h-10 w-full", className)} />;
  }
  const camadas = posicao.data.camadas;
  const com = camadas.filter((c) => c.disponivel).length;
  return (
    <div className={cn("grid gap-2", className)} aria-live="polite">
      <p className="text-sm text-foreground">
        <span className="font-semibold tabular-nums">
          {com} de {camadas.length}
        </span>{" "}
        camadas com resultado
      </p>
      {com < camadas.length ? (
        <ul className="grid gap-1.5 text-xs text-muted-foreground">
          {camadas
            .filter((c) => !c.disponivel)
            .map((c) => (
              <li key={c.camada}>
                <span className="text-foreground-soft">{c.titulo}:</span> {c.motivo}
              </li>
            ))}
        </ul>
      ) : null}
    </div>
  );
}
