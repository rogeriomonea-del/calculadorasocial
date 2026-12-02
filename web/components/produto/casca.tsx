"use client";

import { useQueryClient } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import * as React from "react";

import { ErrorState } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/skeleton";
import { abaDoCaminho } from "@/lib/abas";
import { useMetadados } from "@/lib/api/hooks";
import { PerfilProvider, usePosicaoDoPerfil } from "@/lib/state/perfil-contexto";
import { CONSULTA_DESKTOP, useMedia } from "@/lib/use-media";

import { BarraAcoes } from "./barra-acoes";
import { BarraFiltros } from "./barra-filtros";
import { NavAbas } from "./nav-abas";
import { PainelPerfilLateral, PainelPerfilMovel } from "./painel-perfil";
import { AnuncioPosicao } from "./status-camadas";

/**
 * API fora: a consulta de metadados ou a de posição falhou sem resposta da API (rede, 5xx). O erro
 * fica no lugar do conteúdo; o perfil continua no painel, com tudo o que foi digitado.
 */
function useApiFora() {
  const cliente = useQueryClient();
  const meta = useMetadados("camadas");
  const posicao = usePosicaoDoPerfil();
  const fora = !!meta.error?.apiFora || (!posicao.vazio && !!posicao.error?.apiFora);
  const tentando = meta.isFetching || posicao.isFetching;
  const tentarDeNovo = React.useCallback(() => {
    void cliente.refetchQueries({ predicate: (q) => q.state.status === "error" });
  }, [cliente]);
  return { fora, tentando, tentarDeNovo };
}

/**
 * O foco por teclado e as âncoras param abaixo do header e da barra fixa (WCAG 2.4.11): o
 * `scroll-padding-top` do html acompanha a altura real da barra, que muda com a aba, a largura e o
 * tamanho da fonte. Sem a barra montada, vale o do CSS (só o header).
 */
function useFolgaDaBarra(barra: React.RefObject<HTMLElement>) {
  React.useEffect(() => {
    const el = barra.current;
    if (!el) return;
    const html = document.documentElement;
    const atualizar = () => {
      const topo = parseFloat(getComputedStyle(el).top) || 0;
      html.style.scrollPaddingTop = `${Math.ceil(topo + el.offsetHeight) + 16}px`;
    };
    atualizar();
    const observador = new ResizeObserver(atualizar);
    observador.observe(el);
    return () => {
      observador.disconnect();
      html.style.removeProperty("scroll-padding-top");
    };
  }, [barra]);
}

function Conteudo({ children }: { children: React.ReactNode }) {
  const aba = abaDoCaminho(usePathname());
  const { fora, tentando, tentarDeNovo } = useApiFora();
  const barra = React.useRef<HTMLDivElement>(null);
  useFolgaDaBarra(barra);
  return (
    <div className="min-w-0 flex-1">
      <div ref={barra} className="sticky top-14 z-20 border-b border-border bg-background px-4 sm:px-6 lg:px-8">
        <React.Suspense fallback={<Skeleton className="my-1.5 h-8 w-full" />}>
          <NavAbas className="-mx-4 border-b-0 sm:-mx-6 lg:-mx-8 lg:px-4" />
          <div className="flex items-center gap-3 lg:items-end">
            <div className="min-w-0 flex-1">
              <BarraFiltros aba={aba} />
            </div>
            <BarraAcoes />
          </div>
        </React.Suspense>
      </div>
      <main id="conteudo" tabIndex={-1} className="px-4 pb-28 pt-8 outline-none sm:px-6 lg:px-8 lg:pb-16">
        <AnuncioPosicao />
        {fora ? (
          <div role="alert">
            <ErrorState
              titulo="A calculadora está sem conexão com os dados"
              descricao="O servidor de dados não respondeu. Tente de novo em instantes; o que você preencheu no perfil continua aqui."
              onTentarDeNovo={tentarDeNovo}
              tentando={tentando}
            />
          </div>
        ) : (
          children
        )}
      </main>
    </div>
  );
}

function Paineis({ children }: { children: React.ReactNode }) {
  const desktop = useMedia(CONSULTA_DESKTOP);
  return (
    <>
      <div className="flex">
        {desktop ? <PainelPerfilLateral /> : null}
        <Conteudo>{children}</Conteudo>
      </div>
      {desktop === false ? <PainelPerfilMovel /> : null}
    </>
  );
}

/** Casca do produto: perfil (painel ou sheet), abas, barra de filtros e o estado de API fora. */
export function Casca({ children }: { children: React.ReactNode }) {
  return (
    <PerfilProvider>
      <Paineis>{children}</Paineis>
    </PerfilProvider>
  );
}
