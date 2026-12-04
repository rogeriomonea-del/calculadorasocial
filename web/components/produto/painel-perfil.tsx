"use client";

import { PanelLeftClose, PanelLeftOpen, UserRound } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import {
  DialogDescription,
  DialogTitle,
  Sheet,
  SheetContent,
  SheetTrigger,
} from "@/components/ui/overlays";
import { Skeleton } from "@/components/ui/skeleton";
import { CAMPOS_PERFIL } from "@/lib/state/perfil";
import { usePerfil } from "@/lib/state/perfil-contexto";
import { cn } from "@/lib/utils";

import { FormularioPerfil } from "./formulario-perfil";
import { ResumoCamadas, useContagemCamadas } from "./status-camadas";

const PRIVACIDADE =
  "Fica só neste navegador e some ao fechar a aba. Não vai para o endereço da página.";

function useCamposPreenchidos(): number {
  const { perfil } = usePerfil();
  return CAMPOS_PERFIL.filter((c) => perfil[c] !== null).length;
}

function EsqueletoFormulario() {
  return (
    <div
      role="status"
      className="grid gap-6"
      aria-busy="true"
      aria-label="Carregando o perfil"
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="grid gap-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-11 w-full sm:h-9" />
        </div>
      ))}
    </div>
  );
}

/** "9 de 9 camadas", a mesma métrica do painel; perfil vazio: "perfil vazio". */
function textoContagem(
  c: { com: number; total: number } | null,
  curto = false,
): string {
  if (!c) return "";
  if (c.total === 0) return curto ? "" : "perfil vazio";
  return curto ? `${c.com}/${c.total}` : `${c.com} de ${c.total} camadas`;
}

/** Painel fixo à esquerda (desktop), recolhível a uma faixa estreita com o botão de reabrir. */
export function PainelPerfilLateral() {
  const { hidratado } = usePerfil();
  const [aberto, setAberto] = React.useState(true);
  const contagem = useContagemCamadas();
  const idPainel = React.useId();
  const botao = React.useRef<HTMLButtonElement>(null);
  const alternou = React.useRef(false);

  // O botão de recolher e o de mostrar trocam de lugar: o foco vai junto, em vez de cair no body.
  React.useEffect(() => {
    if (alternou.current) botao.current?.focus();
  }, [aberto]);

  function alternar(valor: boolean) {
    alternou.current = true;
    setAberto(valor);
  }

  if (!aberto) {
    return (
      <aside
        aria-label="Seu perfil (recolhido)"
        className="sticky top-14 h-[calc(100dvh-3.5rem)] w-14 border-r border-border py-4"
      >
        <div className="flex flex-col items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            aria-expanded={false}
            aria-label="Mostrar o perfil"
            ref={botao}
            onClick={() => alternar(true)}
          >
            <PanelLeftOpen />
          </Button>
          <span
            className="text-2xs font-semibold tabular-nums text-muted-foreground"
            aria-hidden="true"
          >
            {textoContagem(contagem, true)}
          </span>
        </div>
      </aside>
    );
  }

  return (
    <aside
      id={idPainel}
      aria-labelledby={`${idPainel}-titulo`}
      className="sticky top-14 h-[calc(100dvh-3.5rem)] w-80 overflow-y-auto border-r border-border xl:w-[22rem]"
    >
      <div className="px-6 pb-10 pt-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id={`${idPainel}-titulo`}
              className="font-display text-2xl font-medium tracking-tight text-foreground"
            >
              Seu perfil
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {PRIVACIDADE}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-expanded
            aria-controls={idPainel}
            aria-label="Recolher o perfil"
            ref={botao}
            onClick={() => alternar(false)}
            className="-mr-2 -mt-1 shrink-0"
          >
            <PanelLeftClose />
          </Button>
        </div>
        <ResumoCamadas className="mt-5 border-y border-border py-3" />
        <div className="mt-6">
          {hidratado ? <FormularioPerfil /> : <EsqueletoFormulario />}
        </div>
      </div>
    </aside>
  );
}

/** Celular: barra fixa no rodapé com o resumo do perfil; "Editar" abre o formulário num sheet inferior. */
export function PainelPerfilMovel() {
  const { hidratado } = usePerfil();
  const preenchidos = useCamposPreenchidos();
  const contagem = useContagemCamadas();
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
      <Sheet>
        <div className="flex items-center justify-between gap-3">
          <p className="flex min-w-0 items-center gap-2 text-sm">
            <UserRound
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
            <span className="font-medium text-foreground">Seu perfil</span>
            <span className="truncate tabular-nums text-muted-foreground">
              {hidratado ? textoContagem(contagem) : ""}
            </span>
          </p>
          <SheetTrigger asChild>
            <Button variant="secondary" size="sm" className="shrink-0">
              {preenchidos === 0 ? "Preencher" : "Editar"}
            </Button>
          </SheetTrigger>
        </div>
        <SheetContent className="max-h-[90dvh]">
          <div className="pr-10">
            <DialogTitle className="font-display text-2xl font-medium tracking-tight">
              Seu perfil
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs text-muted-foreground">
              {PRIVACIDADE}
            </DialogDescription>
          </div>
          <ResumoCamadas className={cn("border-y border-border py-3")} />
          {hidratado ? (
            <FormularioPerfil className="pb-4" />
          ) : (
            <EsqueletoFormulario />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
