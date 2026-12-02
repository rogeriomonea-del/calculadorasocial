"use client";

import * as React from "react";

/** Se a media query casa; `null` até montar no cliente (no servidor não há como saber). */
export function useMedia(consulta: string): boolean | null {
  const [casa, setCasa] = React.useState<boolean | null>(null);
  React.useEffect(() => {
    const mql = window.matchMedia(consulta);
    const atualizar = () => setCasa(mql.matches);
    atualizar();
    mql.addEventListener("change", atualizar);
    return () => mql.removeEventListener("change", atualizar);
  }, [consulta]);
  return casa;
}

/** O ponto de quebra do layout de desktop (painel de perfil fixo ao lado), `lg` do Tailwind. */
export const CONSULTA_DESKTOP = "(min-width: 1024px)";
