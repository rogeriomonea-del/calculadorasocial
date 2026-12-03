import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "@/lib/utils";

import { ANEL_FOCO, type EstadoForcado } from "./estilos";
import { Spinner } from "./spinner";

export const buttonVariants = cva(
  [
    "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium",
    "transition-[color,background-color,border-color,transform] estado-ativo:scale-[0.97]",
    ANEL_FOCO,
    // Desabilitado é um estado, não outra variante: fundo neutro e texto apagado, sem opacidade
    // (a opacidade sobre a marca virava um "indigo escuro" que parecia mais um tipo de botão).
    "disabled:pointer-events-none disabled:border-transparent disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100",
    "aria-busy:cursor-progress",
    "[&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        // Hover escurece; pressionado clareia (bg-primary/75 deixaria o texto abaixo de 4,5:1).
        primary:
          "bg-primary text-primary-foreground estado-hover:bg-primary/90 estado-ativo:bg-primary estado-ativo:brightness-125",
        secondary:
          "border border-border bg-surface-raised text-foreground estado-hover:bg-muted estado-hover:border-input estado-ativo:bg-surface",
        outline:
          "border border-input bg-transparent text-foreground estado-hover:border-muted-foreground estado-hover:bg-muted estado-ativo:bg-muted",
        ghost:
          "text-foreground-soft estado-hover:bg-muted estado-hover:text-foreground estado-ativo:bg-muted disabled:bg-transparent",
        destructive:
          "bg-destructive text-destructive-foreground estado-hover:bg-destructive/90 estado-ativo:bg-destructive/85",
        link: "h-auto px-0 text-primary underline-offset-4 estado-hover:underline disabled:bg-transparent sm:h-auto",
      },
      size: {
        sm: "h-11 rounded-md px-3 text-xs sm:h-8",
        md: "h-11 px-4 sm:h-9",
        lg: "h-12 px-6 text-base sm:h-11",
        icon: "size-11 sm:size-9",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Mostra o spinner, bloqueia novos cliques e anuncia `aria-busy`, sem parecer desabilitado. */
  carregando?: boolean;
  /** Só para a página /_design: força a aparência de um estado. */
  forcar?: EstadoForcado;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      asChild = false,
      type,
      carregando = false,
      forcar,
      onClick,
      children,
      ...props
    },
    ref,
  ) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : (type ?? "button")}
        data-forcar={forcar}
        aria-busy={carregando || undefined}
        aria-disabled={carregando || undefined}
        onClick={
          carregando
            ? (e: React.MouseEvent<HTMLButtonElement>) => e.preventDefault()
            : onClick
        }
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      >
        {asChild ? (
          children
        ) : carregando ? (
          // O spinner fica por cima do texto invisível: a largura não muda e o layout não pula.
          <>
            <span className="absolute inset-0 m-auto flex items-center justify-center">
              <Spinner />
            </span>
            {/* opacity-0, não invisible: o texto continua sendo o nome acessível do botão. */}
            <span className="inline-flex items-center gap-2 opacity-0">
              {children}
            </span>
          </>
        ) : (
          children
        )}
      </Comp>
    );
  },
);
Button.displayName = "Button";
