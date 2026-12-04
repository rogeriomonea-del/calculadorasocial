"use client";

import { Command as CommandPrimitive } from "cmdk";
import { Search } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "./overlays";

/**
 * O cmdk 1.1 guarda o id da opção realçada num estado que fica para trás quando a busca muda:
 * o `aria-activedescendant` do campo e da lista aponta para nada, ou para outra opção, enquanto
 * a realçada é outra. Este observador o recalcula a partir de `data-selected` a cada mudança.
 */
function sincronizarAtivo(raiz: HTMLElement): () => void {
  const atualizar = () => {
    const id = raiz.querySelector<HTMLElement>(
      '[cmdk-item][data-selected="true"]',
    )?.id;
    for (const el of raiz.querySelectorAll<HTMLElement>(
      "[cmdk-input], [cmdk-list]",
    )) {
      if (id && el.getAttribute("aria-activedescendant") !== id)
        el.setAttribute("aria-activedescendant", id);
      if (!id && el.hasAttribute("aria-activedescendant"))
        el.removeAttribute("aria-activedescendant");
    }
  };
  const observador = new MutationObserver(atualizar);
  observador.observe(raiz, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["data-selected", "aria-activedescendant"],
  });
  atualizar();
  return () => observador.disconnect();
}

/**
 * Paleta de comandos (cmdk). Inline serve de lista filtrável; em `CommandDialog`, de paleta.
 * O `label` dá nome ao campo de busca (o cmdk liga o campo a ele por `aria-labelledby`).
 */
export const Command = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive>
>(({ className, ...props }, ref) => {
  const raiz = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(
    () => (raiz.current ? sincronizarAtivo(raiz.current) : undefined),
    [],
  );
  return (
    <CommandPrimitive
      ref={(el) => {
        raiz.current = el;
        if (typeof ref === "function") ref(el);
        else if (ref) ref.current = el;
      }}
      className={cn(
        "flex w-full flex-col overflow-hidden text-sm text-foreground-soft",
        className,
      )}
      {...props}
    />
  );
});
Command.displayName = "Command";

export const CommandInput = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Input>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Input>
>(({ className, ...props }, ref) => (
  // O anel fica no contorno da busca (por dentro), já que o campo em si não tem borda.
  <div
    className="flex items-center gap-2 border-b border-border px-3 focus-within:shadow-[inset_0_0_0_2px_rgb(var(--ring))]"
    cmdk-input-wrapper=""
  >
    <Search
      aria-hidden="true"
      className="size-4 shrink-0 text-muted-foreground"
    />
    <CommandPrimitive.Input
      ref={ref}
      className={cn(
        "h-11 w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:opacity-50",
        className,
      )}
      {...props}
    />
  </div>
));
CommandInput.displayName = "CommandInput";

export const CommandList = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.List>
>(({ className, label = "Resultados", ...props }, ref) => (
  <CommandPrimitive.List
    ref={ref}
    label={label}
    className={cn("max-h-72 overflow-y-auto overscroll-contain p-1", className)}
    {...props}
  />
));
CommandList.displayName = "CommandList";

/**
 * Mensagem de lista vazia. Coloque-a ANTES de `CommandList`, fora do listbox: dentro dele, um
 * listbox sem opções mas com texto viola aria-required-children.
 */
export const CommandEmpty = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Empty>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Empty>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.Empty
    ref={ref}
    className={cn(
      "px-3 py-6 text-center text-sm text-muted-foreground",
      className,
    )}
    {...props}
  />
));
CommandEmpty.displayName = "CommandEmpty";

export const CommandGroup = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Group>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Group>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.Group
    ref={ref}
    className={cn(
      "[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2",
      "[&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground",
      className,
    )}
    {...props}
  />
));
CommandGroup.displayName = "CommandGroup";

export const CommandItem = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Item>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.Item
    ref={ref}
    className={cn(
      "relative flex h-11 cursor-default select-none items-center gap-2 rounded-md px-2 text-sm text-foreground-soft outline-none sm:h-9",
      "data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground",
      "data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50",
      "[&_svg]:size-4 [&_svg]:shrink-0",
      className,
    )}
    {...props}
  />
));
CommandItem.displayName = "CommandItem";

export function CommandShortcut({
  className,
  ...props
}: React.HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      className={cn(
        "ml-auto font-sans text-xs tabular-nums text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export const CommandSeparator = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Separator>
>(({ className, ...props }, ref) => (
  // Dentro de um listbox só cabem option/group (axe: aria-required-children); o cmdk força
  // role="separator", então a linha fica fora da árvore de acessibilidade.
  <div aria-hidden="true">
    <CommandPrimitive.Separator
      ref={ref}
      className={cn("-mx-1 my-1 h-px bg-border", className)}
      {...props}
    />
  </div>
));
CommandSeparator.displayName = "CommandSeparator";

/**
 * Paleta em diálogo. Aberta sem gatilho (atalho Ctrl+K, botão controlado), o Radix não sabe a
 * quem devolver o foco: guardamos o elemento focado ao abrir e o restauramos ao fechar.
 */
export function CommandDialog({
  children,
  titulo = "Paleta de comandos",
  descricao = "Busque uma ação ou página.",
  rotuloBusca = "Buscar comando",
  ...props
}: React.ComponentProps<typeof Dialog> & {
  titulo?: string;
  descricao?: string;
  rotuloBusca?: string;
}) {
  const anterior = React.useRef<HTMLElement | null>(null);
  return (
    <Dialog {...props}>
      <DialogContent
        className="max-w-xl gap-0 overflow-hidden p-0 [&_[cmdk-input-wrapper]]:pr-14"
        onOpenAutoFocus={() => {
          anterior.current =
            document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null;
        }}
        onCloseAutoFocus={(e) => {
          if (anterior.current?.isConnected) {
            e.preventDefault();
            anterior.current.focus();
          }
          anterior.current = null;
        }}
      >
        <DialogTitle className="sr-only">{titulo}</DialogTitle>
        <DialogDescription className="sr-only">{descricao}</DialogDescription>
        <Command label={rotuloBusca}>{children}</Command>
      </DialogContent>
    </Dialog>
  );
}
