import { CircleAlert } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

export interface PropsDoControle {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}

export interface FieldProps {
  rotulo: React.ReactNode;
  descricao?: React.ReactNode;
  erro?: React.ReactNode;
  /** id do controle; gerado se omitido. */
  id?: string;
  className?: string;
  /** Elemento à direita do rótulo (ex.: valor atual). */
  extra?: React.ReactNode;
  children: (controle: PropsDoControle) => React.ReactNode;
}

/**
 * Rótulo + controle + descrição + erro inline, com os ids ligados (`aria-describedby`,
 * `aria-invalid`). A mensagem de erro fica numa região `aria-live` para ser anunciada ao surgir.
 */
export function Field({
  rotulo,
  descricao,
  erro,
  id,
  className,
  extra,
  children,
}: FieldProps) {
  const gerado = React.useId();
  const idControle = id ?? `campo${gerado}`;
  const idDescricao = descricao ? `${idControle}-descricao` : undefined;
  const idErro = `${idControle}-erro`;
  const descritores =
    [idDescricao, erro ? idErro : undefined].filter(Boolean).join(" ") ||
    undefined;

  return (
    <div className={cn("grid min-w-0 content-start gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label
          id={`${idControle}-rotulo`}
          htmlFor={idControle}
          className="text-sm font-medium text-foreground"
        >
          {rotulo}
        </label>
        {extra}
      </div>
      {children({
        id: idControle,
        "aria-describedby": descritores,
        "aria-invalid": erro ? true : undefined,
      })}
      {descricao ? (
        <p id={idDescricao} className="text-xs text-muted-foreground">
          {descricao}
        </p>
      ) : null}
      <div aria-live="polite">
        {erro ? (
          <p
            id={idErro}
            className="flex items-start gap-1.5 text-xs font-medium text-destructive"
          >
            <CircleAlert
              aria-hidden="true"
              className="mt-px size-3.5 shrink-0"
            />
            <span>{erro}</span>
          </p>
        ) : null}
      </div>
    </div>
  );
}
