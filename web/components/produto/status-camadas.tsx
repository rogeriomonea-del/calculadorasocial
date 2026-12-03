"use client";

import * as React from "react";

import { InlineNotice } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/skeleton";
import type { components } from "@/lib/api/client";
import { formatarPercentil, formatarPosicao } from "@/lib/format";
import type { CamadaComResultados } from "@/lib/resumos";
import { usePosicaoDoPerfil } from "@/lib/state/perfil-contexto";
import { cn } from "@/lib/utils";

import { estadoDoItem } from "./resultados";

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
  return {
    com: posicao.data.camadas.filter((c) => c.disponivel).length,
    total: posicao.data.camadas.length,
  };
}

/** "7 de 9 camadas com resultado", com o que falta para ligar as outras (texto da API). */
export function ResumoCamadas({ className }: { className?: string }) {
  const posicao = usePosicaoDoPerfil();
  if (posicao.vazio) {
    return (
      <p className={cn("text-sm text-muted-foreground", className)}>
        Preencha qualquer campo para ver em quais camadas você aparece.
      </p>
    );
  }
  if (!posicao.data) {
    if (posicao.error?.apiFora) {
      return (
        <p className={cn("text-sm text-muted-foreground", className)}>
          Sem conexão com os dados agora: as camadas aparecem quando a
          calculadora voltar.
        </p>
      );
    }
    if (posicao.error) {
      return (
        <div role="alert" className={className}>
          <InlineNotice motivo="parcial">
            Não foi possível calcular a posição: {posicao.error.message}.
          </InlineNotice>
        </div>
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
                <span className="text-foreground-soft">{c.titulo}:</span>{" "}
                {c.motivo}
              </li>
            ))}
        </ul>
      ) : null}
    </div>
  );
}

/**
 * Frase curta da posição principal para o leitor de tela: "Posição principal: P93,9 entre residentes
 * no Brasil (2025)." Só a posição e o ano, nunca os valores digitados.
 */
export function fraseAnuncioPosicao(
  dados: components["schemas"]["RespostaPosicao"],
): string {
  const camadas = dados.camadas as CamadaComResultados[];
  const com = camadas.filter((c) => c.disponivel).length;
  const contagem = `Camadas com resultado: ${com} de ${camadas.length}.`;
  const pc = camadas.find((c) => c.camada === "br_populacao_pc");
  const item = pc?.resultados[0];
  const estado = pc ? estadoDoItem(pc, item) : null;
  let posicao: string | null = null;
  if (estado?.tipo === "normal") posicao = formatarPosicao(estado.percentil);
  else if (estado?.tipo === "cauda")
    posicao = `acima de ${formatarPercentil(estado.acimaDe)}`;
  else if (estado?.tipo === "faixa")
    posicao = `entre ${formatarPercentil(estado.de)} e ${formatarPercentil(estado.ate)}`;
  if (!posicao) return `Sem posição principal. ${contagem}`;
  return `Posição principal: ${posicao} entre residentes no Brasil${item?.ano ? ` (${item.ano})` : ""}. ${contagem}`;
}

/**
 * Região viva sempre montada que anuncia o resultado quando chega uma resposta nova da API. Enquanto
 * o pedido novo não volta (dado anterior como placeholder), o texto não muda: nada é anunciado.
 */
export function AnuncioPosicao() {
  const posicao = usePosicaoDoPerfil();
  const nova = posicao.data && !posicao.isPlaceholderData ? posicao.data : null;
  const [texto, setTexto] = React.useState("");
  React.useEffect(() => {
    if (nova) setTexto(fraseAnuncioPosicao(nova));
  }, [nova]);
  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="sr-only"
      data-anuncio-posicao=""
    >
      {texto}
    </div>
  );
}
