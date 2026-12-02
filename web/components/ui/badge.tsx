import * as SeparatorPrimitive from "@radix-ui/react-separator";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "@/lib/utils";

/** Rótulo curto de estado ou categoria. Tons de estado usam tinta a 10% + texto na cor do estado. */
export const badgeVariants = cva(
  "inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-md border px-2 text-xs font-medium tabular-nums [&_svg]:size-3",
  {
    variants: {
      tom: {
        neutro: "border-border bg-muted text-foreground-soft",
        marca: "border-primary/30 bg-secondary text-secondary-foreground",
        sucesso: "border-success/30 bg-success/10 text-success",
        aviso: "border-warning/30 bg-warning/10 text-warning",
        erro: "border-destructive/30 bg-destructive/10 text-destructive",
        contorno: "border-input bg-transparent text-foreground-soft",
      },
    },
    defaultVariants: { tom: "neutro" },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, tom, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tom }), className)} {...props} />;
}

export const Separator = React.forwardRef<
  React.ElementRef<typeof SeparatorPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SeparatorPrimitive.Root>
>(({ className, orientation = "horizontal", decorative = true, ...props }, ref) => (
  <SeparatorPrimitive.Root
    ref={ref}
    decorative={decorative}
    orientation={orientation}
    className={cn("shrink-0 bg-border", orientation === "horizontal" ? "h-px w-full" : "h-full w-px", className)}
    {...props}
  />
));
Separator.displayName = "Separator";
