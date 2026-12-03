"use client";

import { useCommandState } from "cmdk";
import { Check, ChevronsUpDown } from "lucide-react";
import * as React from "react";

import {
  relevanciaUf,
  UFS_POR_NOME,
  ufPorSigla,
  type Uf,
} from "@/lib/data/ufs";
import { cn } from "@/lib/utils";

import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "./command";
import { ALTURA_CONTROLE, CAMPO, type EstadoForcado } from "./estilos";
import { Field } from "./field";
import { Popover, PopoverContent, PopoverTrigger } from "./overlays";

/** Filtro do cmdk: ignora acento e caixa e procura por nome e sigla (ver `relevanciaUf`). */
export function filtroUf(valor: string, busca: string): number {
  const uf = ufPorSigla(valor);
  return uf ? relevanciaUf(uf, busca) : 0;
}

/** Lista filtrável das 27 UFs. Usada dentro do popover e, sozinha, na página /_design. */
export function ListaUfs({
  selecionada,
  onEscolher,
  ufs = UFS_POR_NOME,
  buscaInicial,
  className,
}: {
  selecionada?: string;
  onEscolher: (uf: Uf) => void;
  ufs?: readonly Uf[];
  buscaInicial?: string;
  className?: string;
}) {
  const [busca, setBusca] = React.useState(buscaInicial ?? "");
  return (
    <Command filter={filtroUf} label="Buscar UF" className={className}>
      <CommandInput
        placeholder="Busque por nome ou sigla"
        value={busca}
        onValueChange={setBusca}
      />
      <ContagemUfs busca={busca} />
      <CommandEmpty aria-hidden="true">
        Nenhuma UF encontrada para{" "}
        <span className="text-foreground">“{busca}”</span>.
      </CommandEmpty>
      <CommandList label="UFs">
        {ufs.map((uf) => (
          <CommandItem
            key={uf.sigla}
            value={uf.sigla}
            keywords={[uf.nome]}
            onSelect={() => onEscolher(uf)}
          >
            <Check
              aria-hidden="true"
              className={cn(
                uf.sigla === selecionada ? "opacity-100" : "opacity-0",
              )}
            />
            <span className="flex-1 truncate">
              {uf.nome}
              {uf.sigla === selecionada ? (
                <span className="sr-only"> (selecionada)</span>
              ) : null}
            </span>
            <span className="text-xs font-medium tabular-nums text-muted-foreground">
              {uf.sigla}
            </span>
          </CommandItem>
        ))}
      </CommandList>
    </Command>
  );
}

/**
 * Região de status com o resultado da busca, para o leitor de tela saber que a lista mudou (ou
 * ficou vazia) sem sair do campo. Vazia enquanto não há busca, para não falar à toa.
 */
function ContagemUfs({ busca }: { busca: string }) {
  const total = useCommandState((s) => s.filtered.count);
  const texto =
    busca.trim() === ""
      ? ""
      : total === 0
        ? `Nenhuma UF encontrada para “${busca}”.`
        : total === 1
          ? "1 UF encontrada."
          : `${total} UFs encontradas.`;
  return (
    <p role="status" className="sr-only">
      {texto}
    </p>
  );
}

export interface UfSelectProps {
  rotulo?: React.ReactNode;
  descricao?: React.ReactNode;
  /** Sigla selecionada. */
  valor?: string;
  valorPadrao?: string;
  onValorChange?: (sigla: string) => void;
  placeholder?: string;
  disabled?: boolean;
  erro?: string;
  id?: string;
  className?: string;
  forcar?: EstadoForcado;
}

/**
 * Seletor de UF com busca. O gatilho é um botão que abre um diálogo não modal (popover) com a
 * lista; o combobox é o campo de busca do cmdk lá dentro, que filtra por nome e sigla sem
 * acento, setas navegam e Enter escolhe. O nome do gatilho diz o rótulo e a UF escolhida.
 */
export function UfSelect({
  rotulo = "UF",
  descricao,
  valor,
  valorPadrao,
  onValorChange,
  placeholder = "Selecione a UF",
  disabled,
  erro,
  id,
  className,
  forcar,
}: UfSelectProps) {
  const [aberto, setAberto] = React.useState(false);
  const [interno, setInterno] = React.useState(valorPadrao);
  const sigla = valor ?? interno;
  const uf = sigla ? ufPorSigla(sigla) : undefined;
  const idLista = React.useId();

  return (
    <Field
      rotulo={rotulo}
      descricao={descricao}
      erro={erro}
      id={id}
      className={className}
    >
      {(controle) => (
        <Popover open={aberto} onOpenChange={setAberto}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-expanded={aberto}
              aria-haspopup="dialog"
              aria-controls={aberto ? idLista : undefined}
              disabled={disabled}
              data-forcar={forcar}
              {...controle}
              // Nome = rótulo do Field + o que o botão mostra (UF escolhida ou o placeholder).
              aria-labelledby={`${controle.id}-rotulo ${controle.id}`}
              className={cn(
                CAMPO,
                ALTURA_CONTROLE,
                "flex items-center justify-between gap-2 px-3 text-left estado-hover:border-muted-foreground",
              )}
            >
              {uf ? (
                <span className="flex min-w-0 items-baseline gap-2">
                  <span className="truncate">{uf.nome}</span>
                  <span className="text-xs font-medium text-muted-foreground">
                    {uf.sigla}
                  </span>
                </span>
              ) : (
                <span className="text-muted-foreground">{placeholder}</span>
              )}
              <ChevronsUpDown
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground"
              />
            </button>
          </PopoverTrigger>
          <PopoverContent
            id={idLista}
            aria-label="Escolher UF"
            className="w-[var(--radix-popover-trigger-width)] min-w-64 rounded-xl p-0"
          >
            <ListaUfs
              selecionada={sigla}
              onEscolher={(escolhida) => {
                setInterno(escolhida.sigla);
                onValorChange?.(escolhida.sigla);
                setAberto(false);
              }}
            />
          </PopoverContent>
        </Popover>
      )}
    </Field>
  );
}
