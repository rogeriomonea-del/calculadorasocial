"use client";

/**
 * Tooltip, Popover, Dialog e Sheet (inferior) sobre Radix. Cada um exporta também as classes do
 * painel (`*_PAINEL`), que a página /_design usa para mostrar o estado aberto de forma estática.
 */

import * as DialogPrimitive from "@radix-ui/react-dialog";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { X } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

import { buttonVariants } from "./button";
import { PAINEL_FLUTUANTE } from "./estilos";

const ENTRADA =
  "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0";

/* ------------------------------------------------------------------ Tooltip */

export const TooltipProvider = TooltipPrimitive.Provider;
export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

export const TOOLTIP_PAINEL =
  "z-50 max-w-64 rounded-md bg-surface-raised px-2.5 py-1.5 text-xs text-foreground shadow-overlay";

export const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 6, ...props }, ref) => (
  <TooltipPrimitive.Portal>
    <TooltipPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      className={cn(
        TOOLTIP_PAINEL,
        ENTRADA,
        "data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0",
        className,
      )}
      {...props}
    />
  </TooltipPrimitive.Portal>
));
TooltipContent.displayName = "TooltipContent";

/* ------------------------------------------------------------------ Popover */

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverAnchor = PopoverPrimitive.Anchor;

export const POPOVER_PAINEL = cn(
  "z-50 w-72 rounded-2xl p-4 text-sm",
  PAINEL_FLUTUANTE,
);

export const PopoverContent = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>
>(({ className, align = "start", sideOffset = 6, ...props }, ref) => (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content
      ref={ref}
      align={align}
      sideOffset={sideOffset}
      collisionPadding={12}
      className={cn(
        POPOVER_PAINEL,
        ENTRADA,
        "data-[state=open]:zoom-in-95",
        className,
      )}
      {...props}
    />
  </PopoverPrimitive.Portal>
));
PopoverContent.displayName = "PopoverContent";

/* ------------------------------------------------------------- Dialog/Sheet */

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;
export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

/** Véu opaco, sem desfoque (glassmorphism é proibido no sistema). */
const VEU = cn("fixed inset-0 z-50 bg-background/80", ENTRADA);

export const DIALOGO_PAINEL =
  "grid w-full max-w-lg gap-4 rounded-2xl border border-border bg-surface p-6 shadow-overlay";
export const SHEET_PAINEL =
  "grid w-full gap-4 rounded-t-2xl border-t border-border bg-surface px-4 pb-6 pt-3 shadow-overlay sm:px-6";

function BotaoFechar() {
  return (
    <DialogPrimitive.Close
      className={cn(
        buttonVariants({ variant: "ghost", size: "icon" }),
        "absolute right-3 top-3 sm:size-8",
      )}
      aria-label="Fechar"
    >
      <X />
    </DialogPrimitive.Close>
  );
}

export const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, ...props }, ref) => (
  <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className={VEU} />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        DIALOGO_PAINEL,
        "fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto",
        ENTRADA,
        "data-[state=open]:zoom-in-95",
        className,
      )}
      {...props}
    >
      {children}
      <BotaoFechar />
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
));
DialogContent.displayName = "DialogContent";

/** Alça visual do sheet inferior. */
export function AlcaSheet() {
  return (
    <div
      aria-hidden="true"
      className="mx-auto h-1 w-10 rounded-full bg-border"
    />
  );
}

export const SheetContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, ...props }, ref) => (
  <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className={VEU} />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        SHEET_PAINEL,
        "fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto",
        "data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom",
        className,
      )}
      {...props}
    >
      <AlcaSheet />
      {children}
      <BotaoFechar />
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
));
SheetContent.displayName = "SheetContent";

export function DialogHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("grid gap-1.5 pr-10", className)} {...props} />;
}

export function DialogFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}

export const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      "text-lg font-semibold tracking-tight text-foreground",
      className,
    )}
    {...props}
  />
));
DialogTitle.displayName = "DialogTitle";

export const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
));
DialogDescription.displayName = "DialogDescription";
