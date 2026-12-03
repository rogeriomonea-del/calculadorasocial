import type { Metadata } from "next";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  contraste,
  ESCALA_TIPOGRAFICA,
  ESPACOS,
  PARES_CONTRASTE,
  RAIOS,
  SOMBRAS,
  tokenCor,
  TOKENS_COR,
  type GrupoCor,
  type NomeTokenCor,
} from "@/lib/design/tokens";
import {
  formatarBRL,
  formatarInteiro,
  formatarMoedaCompacta,
  formatarPercentil,
  formatarUSD,
} from "@/lib/format";
import { cn } from "@/lib/utils";

import { SecoesComponentes } from "./componentes";
import { SecaoGraficos } from "./graficos";
import { SECOES_COMPONENTES, SECOES_FUNDACAO, SECOES_GRAFICOS, type ItemIndice } from "./indice";
import { Secao } from "./vitrine";

export const metadata: Metadata = {
  title: "Fundações",
  robots: { index: false, follow: false },
};

const ANEL_FORCADO = "ring-2 ring-ring ring-offset-2 ring-offset-background";

const GRUPOS: { grupo: GrupoCor; titulo: string }[] = [
  { grupo: "superfície", titulo: "Superfícies e linhas" },
  { grupo: "texto", titulo: "Texto" },
  { grupo: "marca", titulo: "Marca" },
  { grupo: "estado", titulo: "Estados" },
  { grupo: "gráfico", titulo: "Gráficos (categórica)" },
];

function Amostra({ nome, claro, escuro, uso }: { nome: string; claro: string; escuro: string; uso: string }) {
  return (
    <li className="min-w-0">
      <div
        className="h-14 rounded-lg border border-foreground/10"
        style={{ backgroundColor: `rgb(var(--${nome}))` }}
        aria-hidden="true"
      />
      <p className="mt-2 truncate text-xs font-medium text-foreground">{nome}</p>
      <p className="text-xs uppercase tabular-nums text-muted-foreground">{claro} · {escuro}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{uso}</p>
    </li>
  );
}

function Paleta() {
  const sequencial = TOKENS_COR.filter((t) => t.grupo === "sequencial");
  return (
    <div className="space-y-8">
      {GRUPOS.map(({ grupo, titulo }) => (
        <div key={grupo}>
          <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{titulo}</h3>
          <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
            {TOKENS_COR.filter((t) => t.grupo === grupo).map((t) => (
              <Amostra key={t.nome} {...t} />
            ))}
          </ul>
        </div>
      ))}
      <div>
        <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Sequencial (mapas) — valor maior, cor mais clara
        </h3>
        <div className="mt-3 grid grid-cols-6 overflow-hidden rounded-lg border border-border" aria-hidden="true">
          {sequencial.map((t) => (
            <div key={t.nome} className="h-10" style={{ backgroundColor: `rgb(var(--${t.nome}))` }} />
          ))}
        </div>
        {/* No celular a legenda quebra em 4 colunas; a partir de sm alinha sob cada faixa. */}
        <ol className="mt-2 grid grid-cols-3 gap-x-4 gap-y-2 sm:grid-cols-6 sm:gap-x-2">
          {sequencial.map((t) => (
            <li key={t.nome} className="min-w-0">
              <p className="text-2xs font-medium text-foreground">{t.nome}</p>
              <p className="text-2xs uppercase tabular-nums text-muted-foreground">{t.claro} · {t.escuro}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

const FRENTES: NomeTokenCor[] = [
  "foreground",
  "foreground-soft",
  "muted-foreground",
  "primary",
  "profit",
  "loss",
  "warning",
];
const FUNDOS: NomeTokenCor[] = ["background", "surface", "surface-raised"];

function razao(frente: NomeTokenCor, fundo: NomeTokenCor): string {
  // Claro e escuro, nessa ordem: o painel mostra as duas razões medidas.
  return (["claro", "escuro"] as const)
    .map((tema) =>
      contraste(tokenCor(frente)[tema], tokenCor(fundo)[tema]).toLocaleString("pt-BR", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }),
    )
    .join(" · ");
}

const AMOSTRA_VALOR = formatarBRL(1_234.56);

function declarado(frente: NomeTokenCor, fundo: NomeTokenCor): boolean {
  return PARES_CONTRASTE.some((p) => p.frente === frente && p.fundo === fundo && p.minimo === 4.5);
}

function Contraste() {
  return (
    // Rola na horizontal no celular: focável e rotulada para quem navega por teclado.
    <div tabIndex={0} role="region" aria-label="Tabela de contraste" className="overflow-x-auto rounded-xl border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <table className="w-full min-w-[36rem] border-collapse text-sm">
        <caption className="sr-only">Razão de contraste WCAG de cada cor de texto sobre cada superfície</caption>
        <thead>
          <tr className="border-b border-border bg-surface">
            <th scope="col" className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">
              Texto \ fundo
            </th>
            {FUNDOS.map((fundo) => (
              <th key={fundo} scope="col" className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">
                {fundo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {FRENTES.map((frente) => (
            <tr key={frente} className="border-b border-border last:border-b-0">
              <th scope="row" className="whitespace-nowrap bg-surface px-4 py-2 text-left text-xs font-medium text-foreground-soft">
                {frente}
              </th>
              {FUNDOS.map((fundo) => (
                <td key={fundo} className="whitespace-nowrap px-4 py-2" style={{ backgroundColor: `rgb(var(--${fundo}))` }}>
                  <span className="flex items-baseline justify-between gap-3">
                    {declarado(frente, fundo) ? (
                      <span className="font-medium tabular-nums" style={{ color: `rgb(var(--${frente}))` }}>
                        {AMOSTRA_VALOR}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">não usar</span>
                    )}
                    <span className="text-xs tabular-nums text-muted-foreground">{razao(frente, fundo)}:1</span>
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const AMOSTRA_TIPO: Record<keyof typeof ESCALA_TIPOGRAFICA, string> = {
  "2xs": "P10 · P50 · P90 · P99",
  xs: "RENDA DOMICILIAR PER CAPITA",
  sm: "Sua renda está acima de 87% da população.",
  base: "A distribuição usa a PNAD Contínua e o World Inequality Database.",
  lg: "Posição no Brasil",
  xl: formatarBRL(4_872.35),
  "2xl": "Onde você está",
  "3xl": formatarPercentil(87.42),
  "4xl": formatarMoedaCompacta(1_234_567),
};

function Tipografia() {
  return (
    <div className="space-y-8">
      <dl className="divide-y divide-border rounded-xl border border-border">
        {(Object.keys(ESCALA_TIPOGRAFICA) as (keyof typeof ESCALA_TIPOGRAFICA)[]).map((nome) => {
          const [tamanho, linha, papel] = ESCALA_TIPOGRAFICA[nome];
          const titulo = ["2xl", "3xl", "4xl"].includes(nome);
          return (
            <div key={nome} className="grid gap-1.5 px-4 py-3 sm:grid-cols-[13rem_minmax(0,1fr)] sm:items-center sm:gap-6">
              <dt className="text-xs text-muted-foreground">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-medium text-foreground-soft">text-{nome}</span>
                  <span className="tabular-nums">
                    {tamanho} / {linha}
                  </span>
                </span>
                <span className="block">{papel}</span>
              </dt>
              <dd
                className={cn("break-words tabular-nums text-foreground", titulo ? "font-semibold tracking-tight" : "")}
                style={{ fontSize: tamanho, lineHeight: linha }}
              >
                {AMOSTRA_TIPO[nome]}
              </dd>
            </div>
          );
        })}
      </dl>
      <div className="grid gap-4 sm:grid-cols-3">
        {(
          [
            ["400", "font-normal", "Corpo"],
            ["500", "font-medium", "Interface e rótulos"],
            ["600", "font-semibold", "Títulos e valores"],
          ] as const
        ).map(([peso, classe, papel]) => (
          <div key={peso} className="rounded-xl border border-border px-4 py-3">
            <p className={cn("text-2xl tracking-tight text-foreground", classe)}>Ag 0123</p>
            <p className="mt-1 text-xs text-muted-foreground">
              <span className="tabular-nums">{peso}</span> · {papel}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

const LINHAS_NUMERICAS = [
  { rotulo: "Renda mensal", valor: formatarBRL(1_234.56) },
  { rotulo: "Renda anual", valor: formatarBRL(14_814.72) },
  { rotulo: "Em dólar PPC", valor: formatarUSD(711.11) },
  { rotulo: "Pessoas abaixo", valor: formatarInteiro(186_442_013) },
  { rotulo: "Massa de renda", valor: formatarMoedaCompacta(1_234_567_890) },
  { rotulo: "Posição", valor: formatarPercentil(99.99) },
];

function Numeros() {
  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="text-base">Números tabulares</CardTitle>
        <CardDescription>
          Todo valor usa <code className="text-foreground-soft">tabular-nums</code> e alinha à direita: os dígitos
          ficam na mesma coluna.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <table className="w-full text-sm">
          <caption className="sr-only">Exemplos de formatação numérica em pt-BR</caption>
          <tbody>
            {LINHAS_NUMERICAS.map((linha) => (
              <tr key={linha.rotulo} className="border-t border-border">
                <th scope="row" className="py-2 pr-4 text-left font-normal text-muted-foreground">
                  {linha.rotulo}
                </th>
                <td className="py-2 text-right font-medium tabular-nums text-foreground">{linha.valor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

function Raios() {
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-7">
      {(Object.keys(RAIOS) as (keyof typeof RAIOS)[]).map((nome) => {
        const [valor, papel] = RAIOS[nome];
        return (
          <li key={nome}>
            <div
              className="h-16 border border-border bg-surface"
              style={{ borderRadius: valor }}
              aria-hidden="true"
            />
            <p className="mt-2 text-xs font-medium text-foreground">rounded-{nome}</p>
            <p className="text-xs tabular-nums text-muted-foreground">{valor}</p>
            <p className="text-xs text-muted-foreground">{papel}</p>
          </li>
        );
      })}
    </ul>
  );
}

function Espacos() {
  return (
    <ul className="space-y-2">
      {ESPACOS.map(([passo, valor]) => (
        <li key={passo} className="grid grid-cols-[3rem_4.5rem_minmax(0,1fr)] items-center gap-3 text-xs">
          <span className="font-medium tabular-nums text-foreground">{passo}</span>
          <span className="tabular-nums text-muted-foreground">{valor}</span>
          <span className="block h-2 rounded-none bg-muted-foreground/60" style={{ width: valor }} aria-hidden="true" />
        </li>
      ))}
    </ul>
  );
}

function Sombras() {
  return (
    <ul className="grid gap-6 sm:grid-cols-3">
      {(Object.keys(SOMBRAS) as (keyof typeof SOMBRAS)[]).map((nome) => {
        const [valor, papel] = SOMBRAS[nome];
        return (
          <li key={nome}>
            <div
              className={cn("h-20 rounded-xl", nome === "overlay" ? "bg-surface-raised" : "border border-border bg-surface")}
              style={{ boxShadow: valor }}
              aria-hidden="true"
            />
            <p className="mt-2 text-xs font-medium text-foreground">shadow-{nome}</p>
            <p className="text-xs text-muted-foreground">{papel}</p>
          </li>
        );
      })}
    </ul>
  );
}

function Foco() {
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Interativo — use Tab</h3>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button>Calcular posição</Button>
          <Button variant="secondary">Secundário</Button>
          <Button variant="outline">Contorno</Button>
          <Button variant="ghost">Discreto</Button>
          <Button variant="destructive">Remover</Button>
          <Button variant="link">Ver fontes</Button>
          <Button disabled>Indisponível</Button>
        </div>
        <label className="mt-4 block max-w-xs text-sm font-medium text-foreground" htmlFor="design-renda">
          Renda mensal (R$)
          <Input id="design-renda" inputMode="decimal" placeholder="1.234,56" className="mt-1.5" />
        </label>
      </div>
      <div>
        <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Estado de foco (forçado para referência)
        </h3>
        <div className="mt-3 flex flex-wrap items-center gap-3" aria-hidden="true">
          <span className={cn("inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground", ANEL_FORCADO)}>
            Calcular posição
          </span>
          <span className={cn("inline-flex h-9 items-center rounded-lg border border-input px-4 text-sm font-medium text-foreground", ANEL_FORCADO)}>
            Contorno
          </span>
          <span className="inline-flex h-9 w-48 items-center rounded-md border border-ring bg-background px-3 text-sm tabular-nums text-foreground ring-1 ring-ring">
            1.234,56
          </span>
          <span className={cn("rounded-full bg-secondary px-3 py-1.5 text-sm font-medium text-secondary-foreground", ANEL_FORCADO)}>
            Pill ativa
          </span>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Anel de 2 px em <span className="text-foreground-soft">ring</span> com recuo de 2 px na cor do fundo;
          campos usam borda e anel de 1 px.
        </p>
      </div>
    </div>
  );
}

function GrupoIndice({ titulo, itens }: { titulo: string; itens: readonly ItemIndice[] }) {
  return (
    <div>
      <p className="px-2 text-2xs font-medium uppercase tracking-wider text-muted-foreground">{titulo}</p>
      <ul className="mt-2 grid grid-cols-2 gap-x-2 sm:grid-cols-3 lg:grid-cols-1">
        {itens.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              className="flex min-h-11 items-center rounded-md px-2 text-sm text-foreground-soft transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:min-h-8"
            >
              {item.titulo}
            </a>
            {item.itens ? (
              <ul className="hidden lg:block">
                {item.itens.map(([id, titulo]) => (
                  <li key={id}>
                    <a
                      href={`#${id}`}
                      className="flex min-h-7 items-center rounded-md py-0.5 pl-5 pr-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {titulo}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Índice: no celular fica no topo, em grade; a partir de lg vira coluna lateral fixa. */
function Indice() {
  return (
    <nav
      aria-label="Índice da página"
      className="mb-10 grid gap-6 rounded-xl border border-border p-3 lg:sticky lg:top-20 lg:mb-0 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:border-0 lg:p-0"
    >
      <GrupoIndice titulo="Fundações" itens={SECOES_FUNDACAO} />
      <GrupoIndice titulo="Componentes" itens={SECOES_COMPONENTES} />
      <GrupoIndice titulo="Dados" itens={SECOES_GRAFICOS} />
    </nav>
  );
}

export default function PaginaDesign() {
  return (
    <div>
      <header className="max-w-2xl pb-10">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Sistema de design</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Fundações</h1>
        <p className="mt-3 text-base leading-relaxed">
          Tema escuro derivado do Celest.ia: neutros slate, marca indigo clareada para o fundo escuro, cartões
          planos com borda de 1 px e números tabulares em todo valor. Cada cor abaixo é uma CSS variable; a
          origem de cada uma está em <code className="whitespace-nowrap text-sm text-foreground">docs/design-tokens-calculadora.md</code>.
          Os componentes vêm depois, com cada estado lado a lado.
        </p>
      </header>

      <div className="lg:grid lg:grid-cols-[11rem_minmax(0,1fr)] lg:items-start lg:gap-12">
        <Indice />
        <div className="min-w-0">
          <Secao id="cores" numero="01" titulo="Cores" descricao="Tokens semânticos. A elevação vem da luminosidade da superfície, não de sombra.">
            <Paleta />
          </Secao>
          <Secao
            id="contraste"
            numero="02"
            titulo="Contraste"
            descricao="Razão WCAG de cada texto sobre cada superfície. Só pares declarados podem ser usados, e um teste falha se algum ficar abaixo de 4,5:1."
          >
            <Contraste />
          </Secao>
          <Secao id="tipografia" numero="03" titulo="Tipografia" descricao="Source Sans 3 no texto e Fraunces nos títulos; algarismos tabulares em todo número. Escala de nove passos.">
            <Tipografia />
          </Secao>
          <Secao id="numeros" numero="04" titulo="Números" descricao="Formatação pt-BR de lib/format: moeda, compactos, inteiros e percentis.">
            <div className="max-w-md">
              <Numeros />
            </div>
          </Secao>
          <Secao id="raios" numero="05" titulo="Raios" descricao="Cartões em xl; controles em md e lg; pills em full. Tabelas sem raio.">
            <Raios />
          </Secao>
          <Secao id="espacos" numero="06" titulo="Espaçamento" descricao="Escala de 4 px do Tailwind. Ritmo de página em 6 e 10; grade com gap 4 e 6.">
            <Espacos />
          </Secao>
          <Secao id="sombras" numero="07" titulo="Sombras" descricao="Só três. Cartões não têm sombra; a sombra fica para o que flutua.">
            <Sombras />
          </Secao>
          <Secao id="foco" numero="08" titulo="Foco e estados" descricao="Todo elemento focável mostra o anel ao navegar por teclado.">
            <Foco />
          </Secao>
          <SecoesComponentes inicio={9} />
          <SecaoGraficos numero={String(9 + SECOES_COMPONENTES.length).padStart(2, "0")} />
        </div>
      </div>
    </div>
  );
}
