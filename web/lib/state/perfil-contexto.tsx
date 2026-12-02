"use client";

import * as React from "react";

import { usePosicao, type FiltrosPosicao } from "@/lib/api/hooks";

import { carregarPerfil, PERFIL_VAZIO, perfilParaApi, salvarPerfil, type CampoPerfil, type Perfil } from "./perfil";

interface ValorContexto {
  perfil: Perfil;
  /** false até ler o sessionStorage (no servidor e no primeiro render do cliente). */
  hidratado: boolean;
  definir: <C extends CampoPerfil>(campo: C, valor: Perfil[C]) => void;
  limpar: () => void;
  /** Muda a cada `limpar`: use como `key` dos campos não controlados para recomeçá-los. */
  geracao: number;
}

const Contexto = React.createContext<ValorContexto | null>(null);

function storageDaSessao(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.sessionStorage;
  } catch {
    return undefined;
  }
}

/** Perfil em memória, espelhado no sessionStorage. Vale para todas as abas do produto. */
export function PerfilProvider({ children }: { children: React.ReactNode }) {
  const [perfil, setPerfil] = React.useState<Perfil>(PERFIL_VAZIO);
  const [hidratado, setHidratado] = React.useState(false);
  const [geracao, setGeracao] = React.useState(0);

  React.useEffect(() => {
    setPerfil(carregarPerfil(storageDaSessao()));
    setHidratado(true);
  }, []);

  React.useEffect(() => {
    if (hidratado) salvarPerfil(storageDaSessao(), perfil);
  }, [perfil, hidratado]);

  const definir = React.useCallback(<C extends CampoPerfil>(campo: C, valor: Perfil[C]) => {
    setPerfil((p) => (p[campo] === valor ? p : { ...p, [campo]: valor }));
  }, []);

  const limpar = React.useCallback(() => {
    setPerfil(PERFIL_VAZIO);
    setGeracao((g) => g + 1);
  }, []);

  const valor = React.useMemo(
    () => ({ perfil, hidratado, definir, limpar, geracao }),
    [perfil, hidratado, definir, limpar, geracao],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function usePerfil(): ValorContexto {
  const v = React.useContext(Contexto);
  if (!v) throw new Error("usePerfil fora de <PerfilProvider>");
  return v;
}

/** O valor depois de `atraso` ms sem mudar: evita uma requisição por tecla. */
export function useDebounced<T>(valor: T, atraso: number): T {
  const [atual, setAtual] = React.useState(valor);
  React.useEffect(() => {
    const t = setTimeout(() => setAtual(valor), atraso);
    return () => clearTimeout(t);
  }, [valor, atraso]);
  return atual;
}

/**
 * Posição do perfil atual em todas as camadas, 400 ms depois da última mudança. O corpo leva só os
 * campos preenchidos e válidos; a chave de cache, só um hash dele.
 */
export function usePosicaoDoPerfil(filtros: FiltrosPosicao = {}) {
  const { perfil, hidratado } = usePerfil();
  const corpo = React.useMemo(() => perfilParaApi(perfil), [perfil]);
  const estavel = useDebounced(corpo, 400);
  return { ...usePosicao(hidratado ? estavel : {}, filtros), vazio: Object.keys(corpo).length === 0 };
}
