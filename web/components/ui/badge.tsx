import * as SeparatorPrimitive from "@radix-ui/react-separator";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Rótulo curto de ESTADO (atualizado, indisponível, estimativa, seu resultado). Metadado (fonte,
 * ano) não é badge: vai como texto `text-xs text-muted-foreground` separado por "·" (ver
 * `Metadados`). Tons de estado usam tinta a 12% + texto na cor do estado; sem borda.
 */
export const badgeVariants = cva(
  "inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-sm px-1.5 text-xs font-medium tabular-nums [&_svg]:size-3",
  {
    variants: {
      tom: {
        neutro: "bg-muted text-foreground-soft",
        marca: "bg-primary/15 text-primary",
        sucesso: "bg-success/10 text-success",
        aviso: "bg-warning/10 text-warning",
        erro: "bg-destructive/10 text-destructive",
        contorno:
          "text-foreground-soft shadow-[inset_0_0_0_1px_rgb(var(--input))]",
      },
    },
    defaultVariants: { tom: "neutro" },
  },
);

export interface BadgeProps
  extends
    React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, tom, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tom }), className)} {...props} />;
}

/** Metadados em linha (fonte, ano, universo): texto discreto separado por "·", sem caixa. */
export function Metadados({
  itens,
  className,
}: {
  itens: React.ReactNode[];
  className?: string;
}) {
  return (
    <p
      className={cn(
        "flex flex-wrap items-baseline gap-x-1.5 text-xs tabular-nums text-muted-foreground",
        className,
      )}
    >
      {itens.map((item, i) => (
        <React.Fragment key={i}>
          {i > 0 ? <span aria-hidden="true">·</span> : null}
          <span>{item}</span>
        </React.Fragment>
      ))}
    </p>
  );
}

export const Separator = React.forwardRef<
  React.ElementRef<typeof SeparatorPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SeparatorPrimitive.Root>
>(
  (
    { className, orientation = "horizontal", decorative = true, ...props },
    ref,
  ) => (
    <SeparatorPrimitive.Root
      ref={ref}
      decorative={decorative}
      orientation={orientation}
      className={cn(
        "shrink-0 bg-border",
        orientation === "horizontal" ? "h-px w-full" : "h-full w-px",
        className,
      )}
      {...props}
    />
  ),
);
Separator.displayName = "Separator";
