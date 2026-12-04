"use client";

import { RotateCcw, X } from "lucide-react";
import * as React from "react";

import { AgeSlider } from "@/components/ui/age-slider";
import { Button } from "@/components/ui/button";
import { ALTURA_CONTROLE, CAMPO } from "@/components/ui/estilos";
import { Field } from "@/components/ui/field";
import { MoneyInput } from "@/components/ui/money-input";
import { NumberStepper } from "@/components/ui/number-stepper";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { UfSelect } from "@/components/ui/uf-select";
import { LIMITES, validarPerfil, type Sexo } from "@/lib/state/perfil";
import { usePerfil } from "@/lib/state/perfil-contexto";
import { cn } from "@/lib/utils";

/** Valor inicial ao passar a informar um campo opcional sem estado "em branco" no controle. */
const IDADE_INICIAL = 35;
const PESSOAS_INICIAL = 1;

/**
 * Campos de texto e de seleção sem caixa: só a borda inferior, como linha de formulário impresso.
 * (Aplicado aqui, e não em CAMPO, para não mudar os campos de fora do painel.)
 */
const CAMPOS_SOBRIOS =
  "[&_input:not([type=range])]:rounded-none [&_input:not([type=range])]:border-x-0 [&_input:not([type=range])]:border-t-0 [&_input:not([type=range])]:bg-transparent [&_select]:rounded-none [&_select]:border-x-0 [&_select]:border-t-0 [&_select]:bg-transparent";

function Secao({
  titulo,
  children,
}: {
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="grid gap-5">
      <legend className="mb-4 w-full border-b border-foreground pb-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
        {titulo}
      </legend>
      {children}
    </fieldset>
  );
}

/** "Remover" ao lado do rótulo de um campo opcional já informado. */
function Remover({
  campo,
  onRemover,
}: {
  campo: string;
  onRemover: () => void;
}) {
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={onRemover}
      className="-my-2 h-11 gap-1 px-2 text-xs sm:-my-1 sm:h-7"
    >
      <X aria-hidden="true" />
      Remover <span className="sr-only">{campo}</span>
    </Button>
  );
}

/** Campo opcional que ainda não foi informado: botão que passa a informá-lo e leva o foco a ele. */
function Informar({
  rotulo,
  descricao,
  onInformar,
}: {
  rotulo: string;
  descricao: string;
  onInformar: () => void;
}) {
  return (
    <div className="grid gap-1.5">
      <p className="text-sm font-medium text-foreground">{rotulo}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button variant="outline" size="sm" onClick={onInformar}>
          Informar {rotulo.toLowerCase()}
        </Button>
        <span className="text-xs text-muted-foreground">{descricao}</span>
      </div>
    </div>
  );
}

/**
 * O perfil: renda, família, idade, sexo, UF, bens e dívidas (escolaridade fica de fora até uma camada usá-la). Todos os campos são
 * opcionais; em branco, desligam as camadas que dependem deles. Os valores ficam só neste navegador.
 */
export function FormularioPerfil({ className }: { className?: string }) {
  const { perfil, definir, limpar, geracao } = usePerfil();
  const erros = validarPerfil(perfil);
  const [focarEm, setFocarEm] = React.useState<"idade" | "pessoas" | null>(
    null,
  );
  const raiz = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!focarEm) return;
    // o campo numérico (idade em anos, pessoas): dá para digitar o valor exato direto
    raiz.current
      ?.querySelector<HTMLElement>(
        `[data-campo="${focarEm}"] input[inputmode="numeric"]`,
      )
      ?.focus();
    setFocarEm(null);
  }, [focarEm]);

  return (
    <div
      ref={raiz}
      key={geracao}
      className={cn("grid gap-10", CAMPOS_SOBRIOS, className)}
    >
      <Secao titulo="Renda">
        <MoneyInput
          rotulo="Renda familiar mensal"
          descricao="Soma do que todos da casa recebem por mês, antes dos descontos."
          name="renda_familiar_mensal"
          valorPadrao={perfil.renda_familiar_mensal}
          max={LIMITES.renda_familiar_mensal.max}
          erro={erros.renda_familiar_mensal}
          onValueChange={(v) => definir("renda_familiar_mensal", v)}
        />
        <MoneyInput
          rotulo="Sua renda pessoal mensal"
          descricao="Só o que você recebe, de todas as fontes."
          name="renda_pessoal_mensal"
          valorPadrao={perfil.renda_pessoal_mensal}
          max={LIMITES.renda_pessoal_mensal.max}
          erro={erros.renda_pessoal_mensal}
          onValueChange={(v) => definir("renda_pessoal_mensal", v)}
        />
        {perfil.pessoas_na_familia === null ? (
          <Informar
            rotulo="Pessoas na família"
            descricao="Para a renda per capita."
            onInformar={() => {
              definir("pessoas_na_familia", PESSOAS_INICIAL);
              setFocarEm("pessoas");
            }}
          />
        ) : (
          <div data-campo="pessoas">
            <NumberStepper
              rotulo="Pessoas na família"
              descricao="Quantas pessoas vivem da renda familiar, contando você."
              valor={perfil.pessoas_na_familia}
              min={LIMITES.pessoas_na_familia.min}
              max={LIMITES.pessoas_na_familia.max}
              textoValor={(n) => (n === 1 ? "1 pessoa" : `${n} pessoas`)}
              erro={erros.pessoas_na_familia}
              onValorChange={(v) => definir("pessoas_na_familia", v)}
            />
            <div className="mt-1">
              <Remover
                campo="pessoas na família"
                onRemover={() => definir("pessoas_na_familia", null)}
              />
            </div>
          </div>
        )}
      </Secao>

      <Secao titulo="Você">
        {perfil.idade === null ? (
          <Informar
            rotulo="Idade"
            descricao="Para comparar com a sua faixa etária."
            onInformar={() => {
              definir("idade", IDADE_INICIAL);
              setFocarEm("idade");
            }}
          />
        ) : (
          <div data-campo="idade">
            <AgeSlider
              rotulo="Idade"
              valor={perfil.idade}
              erro={erros.idade}
              onValorChange={(v) => definir("idade", v)}
            />
            <Remover campo="idade" onRemover={() => definir("idade", null)} />
          </div>
        )}
        <div className="grid gap-1.5">
          <p aria-hidden="true" className="text-sm font-medium text-foreground">
            Sexo
          </p>
          <SegmentedControl
            rotulo="Sexo"
            valor={perfil.sexo ?? "nao-informado"}
            onValorChange={(v) =>
              definir("sexo", v === "nao-informado" ? null : (v as Sexo))
            }
            opcoes={[
              { valor: "nao-informado", rotulo: "Não informar" },
              { valor: "feminino", rotulo: "Feminino" },
              { valor: "masculino", rotulo: "Masculino" },
            ]}
          />
        </div>
        <UfSelect
          rotulo="UF onde mora"
          valor={perfil.uf ?? undefined}
          erro={erros.uf}
          onValorChange={(sigla) => definir("uf", sigla)}
        />
      </Secao>

      <Secao titulo="Patrimônio">
        <MoneyInput
          rotulo="Bens e direitos"
          descricao="Imóveis, veículos, aplicações e saldos, pelo valor total, sem descontar dívidas."
          name="bens"
          valorPadrao={perfil.bens}
          max={LIMITES.bens.max}
          erro={erros.bens}
          onValueChange={(v) => definir("bens", v)}
        />
        <MoneyInput
          rotulo="Investimentos"
          descricao="Aplicações financeiras e saldo em conta: poupança, CDB, Tesouro, fundos, ações, previdência. Sem imóveis, veículos nem empresa."
          name="investimentos"
          valorPadrao={perfil.investimentos}
          max={LIMITES.investimentos.max}
          erro={erros.investimentos}
          onValueChange={(v) => definir("investimentos", v)}
        />
        <MoneyInput
          rotulo="Dívidas"
          descricao="Financiamentos, empréstimos e outras dívidas em aberto."
          name="dividas"
          valorPadrao={perfil.dividas}
          max={LIMITES.dividas.max}
          erro={erros.dividas}
          onValueChange={(v) => definir("dividas", v)}
        />
      </Secao>

      <div>
        <Button variant="ghost" size="sm" onClick={limpar} className="-ml-3">
          <RotateCcw aria-hidden="true" />
          Limpar o perfil
        </Button>
      </div>
    </div>
  );
}
