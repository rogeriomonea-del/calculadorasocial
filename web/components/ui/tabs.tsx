"use client";

import * as TabsPrimitive from "@radix-ui/react-tabs";
import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import * as React from "react";

import { cn } from "@/lib/utils";

import { ANEL_FOCO, type EstadoForcado } from "./estilos";

const ContextoAbas = React.createContext<{ valor?: string }>({});

/**
 * Abas com indicador que desliza entre os rótulos (framer-motion, `layoutId`). O indicador é
 * absoluto e não muda a altura da barra; no celular a barra rola na horizontal e a aba ativa é
 * trazida para a vista.
 */
export const Tabs = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Root>
>(({ value, defaultValue, onValueChange, ...props }, ref) => {
  const id = React.useId();
  const [interno, setInterno] = React.useState(defaultValue);
  const valor = value ?? interno;
  return (
    <ContextoAbas.Provider value={{ valor }}>
      <LayoutGroup id={id}>
        <TabsPrimitive.Root
          ref={ref}
          value={valor}
          onValueChange={(v) => {
            setInterno(v);
            onValueChange?.(v);
          }}
          {...props}
        />
      </LayoutGroup>
    </ContextoAbas.Provider>
  );
});
Tabs.displayName = "Tabs";

export const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(
      "flex w-full items-stretch gap-1 overflow-x-auto border-b border-border",
      "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
      className,
    )}
    {...props}
  />
));
TabsList.displayName = "TabsList";

export interface TabsTriggerProps extends React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger> {
  forcar?: EstadoForcado;
}

export const TabsTrigger = React.forwardRef<React.ElementRef<typeof TabsPrimitive.Trigger>, TabsTriggerProps>(
  ({ className, children, value, forcar, ...props }, ref) => {
    const { valor } = React.useContext(ContextoAbas);
    const reduzir = useReducedMotion();
    const ativa = valor === value;
    const local = React.useRef<HTMLButtonElement | null>(null);

    // Traz a aba ativa para a vista rolando só a barra (scrollIntoView rolaria a página também).
    React.useEffect(() => {
      const el = local.current;
      const lista = el?.parentElement;
      if (!ativa || !el || !lista) return;
      const r = el.getBoundingClientRect();
      const l = lista.getBoundingClientRect();
      if (r.left < l.left) lista.scrollLeft -= l.left - r.left + 16;
      else if (r.right > l.right) lista.scrollLeft += r.right - l.right + 16;
    }, [ativa]);

    return (
      <TabsPrimitive.Trigger
        ref={(el) => {
          local.current = el;
          if (typeof ref === "function") ref(el);
          else if (ref) ref.current = el;
        }}
        value={value}
        data-forcar={forcar}
        className={cn(
          "relative inline-flex h-11 shrink-0 items-center whitespace-nowrap rounded-t-md px-3 text-sm font-medium",
          "text-muted-foreground transition-colors estado-hover:text-foreground",
          "data-[state=active]:text-foreground disabled:pointer-events-none disabled:opacity-50",
          ANEL_FOCO,
          "estado-foco:ring-offset-0 estado-foco:ring-inset",
          className,
        )}
        {...props}
      >
        {children}
        {ativa ? (
          <motion.span
            layoutId="indicador"
            aria-hidden="true"
            className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-primary"
            transition={reduzir ? { duration: 0 } : { type: "spring", bounce: 0.1, duration: 0.35 }}
          />
        ) : null}
      </TabsPrimitive.Trigger>
    );
  },
);
TabsTrigger.displayName = "TabsTrigger";

export const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content ref={ref} className={cn("pt-4 text-sm", ANEL_FOCO, "rounded-md", className)} {...props} />
));
TabsContent.displayName = "TabsContent";
