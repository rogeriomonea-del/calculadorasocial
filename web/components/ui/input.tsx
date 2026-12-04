import * as React from "react";

import { cn } from "@/lib/utils";

import { ALTURA_CONTROLE, CAMPO, type EstadoForcado } from "./estilos";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  forcar?: EstadoForcado;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", forcar, ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      data-forcar={forcar}
      className={cn(CAMPO, ALTURA_CONTROLE, "px-3", className)}
      {...props}
    />
  ),
);
Input.displayName = "Input";
