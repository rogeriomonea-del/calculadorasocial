"use client";

import { Check, CircleDashed } from "lucide-react";

import { InlineNotice } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/skeleton";
import type { IdCamada } from "@/lib/abas";
import { useMetadados } from "@/lib/api/hooks";
import { usePosicaoDoPerfil } from "@/lib/state/perfil-contexto";
import { cn } from "@/lib/utils";

/** Motivo da API ("preencha X para ver isto") como frase: inicial maiúscula e ponto final. */
function frase(texto: string): string {
  const t = texto.charAt(0).toUpperCase() + texto.slice(1);
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

/** "7 de 9 camadas com resultado", com o que falta para ligar as outras (texto da API). */
export function ResumoCamadas({ className }: { className?: string }) {
  const posicao = usePosicaoDoPerfil();
  if (posicao.vazio) {
    return <p className={cn("text-sm text-muted-foreground", className)}>Preencha qualquer campo para ver em quais camadas você aparece.</p>;
  }
  if (!posicao.data) {
    if (posicao.error && !posicao.error.apiFora) {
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

/** As camadas de uma aba, cada uma com o universo e se há resultado para o perfil (ou o que falta). */
export function ListaCamadas({ camadas }: { camadas: readonly IdCamada[] }) {
  const posicao = usePosicaoDoPerfil();
  const meta = useMetadados("camadas");
  if (camadas.length === 0) return null;
  if (!posicao.vazio && !posicao.data) {
    return (
      <div role="status" className="grid gap-3" aria-busy="true" aria-label="Carregando as camadas">
        {camadas.map((c) => (
          <Skeleton key={c} className="h-11 w-full max-w-xl" />
        ))}
      </div>
    );
  }
  const porId = new Map((posicao.vazio ? [] : (posicao.data?.camadas ?? [])).map((c) => [c.camada, c]));
  const titulos = new Map((meta.data ?? []).map((c) => [c.id, c.titulo]));
  return (
    <ul className="grid max-w-2xl gap-4">
      {camadas.map((id) => {
        const c = porId.get(id);
        const com = !!c?.disponivel;
        return (
          <li key={id} className="flex items-start gap-3">
            {com ? (
              <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
            ) : (
              <CircleDashed aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">{c?.titulo ?? titulos.get(id) ?? id}</p>
              <p className="text-sm text-muted-foreground">
                {c ? (com ? `Com resultado — ${c.universo}.` : frase(c.motivo ?? "indisponível")) : "Preencha o perfil para ver isto."}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
