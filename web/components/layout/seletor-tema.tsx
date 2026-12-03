"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import {
  aplicarPreferencia,
  lerPreferencia,
  type Preferencia,
} from "@/lib/tema/preferencia";

const PROXIMA: Record<Preferencia, Preferencia> = {
  sistema: "claro",
  claro: "escuro",
  escuro: "sistema",
};
const NOME: Record<Preferencia, string> = {
  sistema: "sistema",
  claro: "claro",
  escuro: "escuro",
};
const ICONE = { sistema: Monitor, claro: Sun, escuro: Moon } as const;

/**
 * Botão de três estados (sistema → claro → escuro). Alvo de 44 px no celular. O estado inicial é
 * lido de localStorage depois da hidratação; o script do <head> já pintou o tema certo antes disso.
 */
export function SeletorTema() {
  const [preferencia, setPreferencia] = React.useState<Preferencia>("sistema");
  const [pronto, setPronto] = React.useState(false);
  React.useEffect(() => {
    setPreferencia(lerPreferencia());
    setPronto(true);
  }, []);

  const Icone = ICONE[preferencia];
  const proxima = PROXIMA[preferencia];
  return (
    <>
      <Button
        variant="outline"
        size="icon"
        className="shrink-0"
        aria-label={`Tema: ${NOME[preferencia]}. Mudar para ${NOME[proxima]}`}
        data-preferencia={pronto ? preferencia : undefined}
        onClick={() => {
          setPreferencia(proxima);
          aplicarPreferencia(proxima);
        }}
      >
        <Icone aria-hidden="true" />
      </Button>
      <span role="status" className="sr-only">
        {pronto ? `Tema ${NOME[preferencia]}` : ""}
      </span>
    </>
  );
}
