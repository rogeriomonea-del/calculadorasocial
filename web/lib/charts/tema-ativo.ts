/**
 * Tema ativo da página, para o que não herda CSS variables (canvas do ECharts, PNG exportado).
 * Vale `data-tema` no <html> (escolha do seletor de tema); sem ele, vale `prefers-color-scheme`.
 * Quem precisa redesenhar quando o tema muda assina com `assinarTema` (ou `useTemaAtivo`).
 */
import * as React from "react";

import type { Tema } from "@/lib/design/tokens";

const CONSULTA_ESCURO = "(prefers-color-scheme: dark)";

export function temaAtivo(): Tema {
  if (typeof document === "undefined") return "claro";
  const escolha = document.documentElement.dataset.tema;
  if (escolha === "claro" || escolha === "escuro") return escolha;
  return typeof window.matchMedia === "function" && window.matchMedia(CONSULTA_ESCURO).matches ? "escuro" : "claro";
}

/** Chama `aoMudar` quando o atributo `data-tema` do <html> ou a preferência do sistema mudam. */
export function assinarTema(aoMudar: () => void): () => void {
  const observador = new MutationObserver(aoMudar);
  observador.observe(document.documentElement, { attributes: true, attributeFilter: ["data-tema"] });
  const consulta = typeof window.matchMedia === "function" ? window.matchMedia(CONSULTA_ESCURO) : null;
  consulta?.addEventListener("change", aoMudar);
  return () => {
    observador.disconnect();
    consulta?.removeEventListener("change", aoMudar);
  };
}

/** Tema ativo, reativo. No servidor (e na hidratação) é "claro"; o cliente corrige logo em seguida. */
export function useTemaAtivo(): Tema {
  return React.useSyncExternalStore(assinarTema, temaAtivo, () => "claro");
}
