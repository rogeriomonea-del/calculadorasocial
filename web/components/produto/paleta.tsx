"use client";

import { BookOpen, FileText, LayoutGrid, MapPin, Search } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import * as React from "react";

import { Button } from "@/components/ui/button";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import { ABAS } from "@/lib/abas";
import { useMetadados } from "@/lib/api/hooks";
import { CONCEITOS_IR_INFO } from "@/lib/data/conceitos-ir";
import { UFS_POR_NOME } from "@/lib/data/ufs";
import { CONCEITOS_IR, FILTROS_PADRAO } from "@/lib/state/filtros";

/**
 * Caminho com os filtros da página atual e os dados por cima (os iguais ao padrão saem da URL).
 * Os filtros vêm da query string, que nunca tem valores do perfil.
 */
function destino(
  caminho: string,
  extra: Record<string, string> = {},
  fragmento = "",
): string {
  const params = new URLSearchParams(window.location.search);
  for (const [chave, valor] of Object.entries(extra)) {
    if (valor === String(FILTROS_PADRAO[chave as keyof typeof FILTROS_PADRAO]))
      params.delete(chave);
    else params.set(chave, valor);
  }
  const busca = params.toString();
  return `${caminho}${busca ? `?${busca}` : ""}${fragmento}`;
}

/** As fontes do catálogo (carregadas só com a paleta aberta). */
function ItensFontes({ ir }: { ir: (href: string) => void }) {
  const fontes = useMetadados("fontes");
  // dentro do listbox só cabem opções e grupos: sem catálogo (carregando ou com erro), o grupo some
  if (!fontes.data) return null;
  return (
    <CommandGroup heading="Fontes">
      {fontes.data.map((f) => {
        const doc = f.documentos[0];
        return (
          <CommandItem
            key={f.dataset_id}
            value={`fonte ${f.dataset_id}`}
            keywords={[
              doc?.orgao ?? "",
              doc?.documento ?? "",
              f.universo ?? "",
            ]}
            onSelect={() => ir(`fonte:${f.dataset_id}`)}
          >
            <BookOpen aria-hidden="true" />
            <span className="min-w-0 truncate">
              {doc?.orgao ? `${doc.orgao} · ` : ""}
              <span className="font-mono text-2xs">{f.dataset_id}</span>
            </span>
          </CommandItem>
        );
      })}
    </CommandGroup>
  );
}

/**
 * Paleta de comandos (⌘K / Ctrl+K, ou o botão "Buscar"): pula para uma aba, uma UF, um conceito de IR
 * ou uma fonte, mantendo os filtros da página. Só teclado basta (setas e Enter); ao fechar, o foco
 * volta para onde estava.
 */
export function Paleta() {
  const [aberta, setAberta] = React.useState(false);
  const [mac, setMac] = React.useState(false);
  const router = useRouter();
  const pathname = usePathname();

  React.useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform));
    function atalho(e: KeyboardEvent) {
      if (
        e.key.toLowerCase() === "k" &&
        (e.metaKey || e.ctrlKey) &&
        !e.altKey &&
        !e.shiftKey
      ) {
        e.preventDefault();
        setAberta((v) => !v);
      }
    }
    window.addEventListener("keydown", atalho);
    return () => window.removeEventListener("keydown", atalho);
  }, []);

  const ir = React.useCallback(
    (alvo: string) => {
      setAberta(false);
      if (alvo.startsWith("fonte:")) {
        const fragmento = `#fonte-${alvo.slice("fonte:".length)}`;
        // na própria Metodologia, trocar o fragmento basta (dispara hashchange)
        if (pathname === "/metodologia") window.location.hash = fragmento;
        else router.push(destino("/metodologia", {}, fragmento));
        return;
      }
      router.push(alvo);
    },
    [pathname, router],
  );

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="ml-auto shrink-0 max-sm:size-11 max-sm:px-0"
        aria-keyshortcuts="Control+K Meta+K"
        aria-haspopup="dialog"
        onClick={() => setAberta(true)}
      >
        <Search />
        {/* o nome é sempre "Buscar" (no celular, só para leitores de tela); o atalho vai em aria-keyshortcuts */}
        <span className="sr-only sm:not-sr-only">Buscar</span>
        <kbd
          aria-hidden="true"
          className="hidden font-sans text-2xs text-muted-foreground sm:inline"
        >
          {mac ? "⌘K" : "Ctrl K"}
        </kbd>
      </Button>
      <CommandDialog
        open={aberta}
        onOpenChange={setAberta}
        titulo="Buscar na calculadora"
        descricao="Pule para uma aba, uma UF, um conceito de renda do IR ou uma fonte. Use as setas e Enter."
        rotuloBusca="Buscar aba, UF, conceito ou fonte"
      >
        <CommandInput placeholder="Aba, UF, conceito de IR ou fonte…" />
        <CommandEmpty>Nada encontrado.</CommandEmpty>
        <CommandList label="Resultados da busca">
          <CommandGroup heading="Abas">
            {ABAS.map((aba) => (
              <CommandItem
                key={aba.slug}
                value={`aba ${aba.titulo}`}
                keywords={[aba.resumo]}
                onSelect={() => ir(destino(aba.caminho))}
              >
                <LayoutGrid aria-hidden="true" />
                {aba.titulo}
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Conceitos de renda do IR">
            {CONCEITOS_IR.map((c) => (
              <CommandItem
                key={c}
                value={`conceito ${c}`}
                keywords={[CONCEITOS_IR_INFO[c].nome]}
                onSelect={() => ir(destino("/declarantes-ir", { conceito: c }))}
              >
                <FileText aria-hidden="true" />
                <span className="min-w-0 truncate">
                  {c} · {CONCEITOS_IR_INFO[c].nome}
                </span>
                {c === "RB4" ? <CommandShortcut>padrão</CommandShortcut> : null}
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="UFs">
            {UFS_POR_NOME.map((u) => (
              <CommandItem
                key={u.sigla}
                value={`uf ${u.nome} ${u.sigla}`}
                onSelect={() =>
                  ir(destino("/por-uf", { recorte: "uf", uf: u.sigla }))
                }
              >
                <MapPin aria-hidden="true" />
                {u.nome}
                <CommandShortcut>{u.sigla}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
          <ItensFontes ir={ir} />
        </CommandList>
      </CommandDialog>
    </>
  );
}
