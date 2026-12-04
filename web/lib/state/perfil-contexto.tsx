"use client";

import * as React from "react";

import { notificar } from "@/components/ui/toast";
import { usePosicao, type FiltrosPosicao } from "@/lib/api/hooks";

import { carregarCenarios, CENARIOS_PADRAO, salvarCenarios, type Cenario } from "./cenarios";
import { lerValoresDoFragmento } from "./compartilhar";
import { carregarPerfil, PERFIL_VAZIO, perfilParaApi, salvarPerfil, type CampoPerfil, type Perfil } from "./perfil";

interface ValorContexto {
  perfil: Perfil;
  /** false até ler o sessionStorage (no servidor e no primeiro render do cliente). */
  hidratado: boolean;
  definir: <C extends CampoPerfil>(campo: C, valor: Perfil[C]) => void;
  /** Apaga o perfil e volta os cenários ao padrão. */
  limpar: () => void;
  /** Muda a cada `limpar`: use como `key` dos campos não controlados para recomeçá-los. */
  geracao: number;
  /** Cenários da aba Comparar (perfis derivados), também só no sessionStorage. */
  cenarios: readonly Cenario[];
  definirCenarios: (cenarios: readonly Cenario[]) => void;
}

const Contexto = React.createContext<ValorContexto | null>(null);

function storageDaSessao(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.sessionStorage;
  } catch {
    return undefined;
  }
}

/**
 * Valores vindos de um link compartilhado "com os meus valores" (`#valores=…`): lidos uma vez, ao
 * abrir a página, e logo apagados da barra de endereço (ficam só no sessionStorage, como os digitados).
 */
function valoresDoLink() {
  if (typeof window === "undefined") return null;
  const valores = lerValoresDoFragmento(window.location.hash);
  if (window.location.hash.startsWith("#valores=")) {
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  }
  // grava já: uma segunda leitura (efeito repetido em desenvolvimento) acha os valores no storage
  if (valores) {
    salvarPerfil(storageDaSessao(), valores.perfil);
    if (valores.cenarios) salvarCenarios(storageDaSessao(), valores.cenarios);
  }
  return valores;
}

/** Perfil e cenários em memória, espelhados no sessionStorage. Valem para todas as abas do produto. */
export function PerfilProvider({ children }: { children: React.ReactNode }) {
  const [perfil, setPerfil] = React.useState<Perfil>(PERFIL_VAZIO);
  const [cenarios, setCenarios] = React.useState<readonly Cenario[]>(CENARIOS_PADRAO);
  const [hidratado, setHidratado] = React.useState(false);
  const [geracao, setGeracao] = React.useState(0);

  React.useEffect(() => {
    const doLink = valoresDoLink();
    setPerfil(doLink?.perfil ?? carregarPerfil(storageDaSessao()));
    setCenarios(doLink?.cenarios ?? carregarCenarios(storageDaSessao()));
    setHidratado(true);
    if (doLink) {
      notificar({
        titulo: "Perfil aberto a partir do link",
        descricao: "Os valores do link estão no perfil e ficam só nesta aba do navegador.",
      });
    }
  }, []);

  React.useEffect(() => {
    if (hidratado) salvarPerfil(storageDaSessao(), perfil);
  }, [perfil, hidratado]);

  React.useEffect(() => {
    if (hidratado) salvarCenarios(storageDaSessao(), cenarios);
  }, [cenarios, hidratado]);

  const definir = React.useCallback(<C extends CampoPerfil>(campo: C, valor: Perfil[C]) => {
    setPerfil((p) => (p[campo] === valor ? p : { ...p, [campo]: valor }));
  }, []);

  const limpar = React.useCallback(() => {
    setPerfil(PERFIL_VAZIO);
    setCenarios(CENARIOS_PADRAO);
    setGeracao((g) => g + 1);
  }, []);

  const valor = React.useMemo(
    () => ({ perfil, hidratado, definir, limpar, geracao, cenarios, definirCenarios: setCenarios }),
    [perfil, hidratado, definir, limpar, geracao, cenarios],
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
