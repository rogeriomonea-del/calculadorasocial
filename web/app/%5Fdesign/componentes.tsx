"use client";

import { ArrowRight, Calculator, FileText, Link2, MapPin, Plus, Settings2, Users, X } from "lucide-react";
import * as React from "react";

import { HeroCard, ResultCard } from "@/components/cards/result-card";
import { AgeSlider } from "@/components/ui/age-slider";
import { Badge, Metadados, Separator } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { EmptyState, ErrorState, InlineNotice } from "@/components/ui/feedback";
import { FilterChip, RemovableChip } from "@/components/ui/filter-chip";
import { MoneyInput } from "@/components/ui/money-input";
import { NumberStepper } from "@/components/ui/number-stepper";
import {
  AlcaSheet,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DIALOGO_PAINEL,
  Popover,
  PopoverContent,
  PopoverTrigger,
  POPOVER_PAINEL,
  SHEET_PAINEL,
  Sheet,
  SheetContent,
  SheetTrigger,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  TOOLTIP_PAINEL,
} from "@/components/ui/overlays";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SkeletonGrafico } from "@/components/ui/skeleton";
import { DetalhesFonte, SourcePopover, type Fonte } from "@/components/ui/source-popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { notificar, ToastCard } from "@/components/ui/toast";
import { ListaUfs, UfSelect } from "@/components/ui/uf-select";
import { PROVENIENCIA_UFS } from "@/lib/data/ufs";
import { formatarBRL } from "@/lib/format";
import { cn } from "@/lib/utils";

import { SECOES_COMPONENTES } from "./indice";
import { Aberto, Bloco, Estado, GRADE, GradeEstados, Secao, SPAN_CAMPO, SPAN_LARGO } from "./vitrine";

const FONTE_UFS: Fonte = {
  fonte: "IBGE",
  documento: { orgao: "IBGE", documento: "API de localidades — estados" },
  ano_ref: PROVENIENCIA_UFS.anoRef,
  localizacao: "ibge_localidades_estados.json, itens 0–26",
  url: PROVENIENCIA_UFS.url,
  dataset_id: PROVENIENCIA_UFS.datasetId,
};

/** Fonte ilustrativa para os cartões de resultado desta página (não é um número publicado). */
const FONTE_EXEMPLO: Fonte = {
  fonte: "IBGE",
  documento: { orgao: "IBGE", documento: "PNAD Contínua 2025, 1ª visita — microdados" },
  ano_ref: 2025,
  localizacao: "arquivo de microdados, rendimento domiciliar per capita",
  url: "https://ftp.ibge.gov.br/Trabalho_e_Rendimento/Pesquisa_Nacional_por_Amostra_de_Domicilios_continua/Anual/Microdados/Visita/Visita_1/Dados/",
  dataset_id: "exemplo_pnadc_2025_v1",
};

/* ------------------------------------------------------------------ Ações */

const VARIANTES = [
  ["primary", "Primário", "Calcular"],
  ["secondary", "Secundário", "Comparar"],
  ["outline", "Contorno", "Exportar"],
  ["ghost", "Fantasma", "Detalhes"],
  ["destructive", "Destrutivo", "Limpar"],
] as const;

function Acoes() {
  const [escala, setEscala] = React.useState<"linear" | "log">("linear");
  return (
    <>
      <Bloco id="botao" titulo="Button" nota="Estados forçados com data-forcar; os botões funcionam.">
        <div className="space-y-8">
          {VARIANTES.map(([variante, nome, texto]) => (
            <div key={variante}>
              <p className="mb-3 text-sm font-medium text-foreground-soft">{nome}</p>
              <GradeEstados>
                <Estado rotulo="Padrão">
                  <Button variant={variante}>{texto}</Button>
                </Estado>
                <Estado rotulo="Hover">
                  <Button variant={variante} forcar="hover">
                    {texto}
                  </Button>
                </Estado>
                <Estado rotulo="Foco">
                  <Button variant={variante} forcar="foco">
                    {texto}
                  </Button>
                </Estado>
                <Estado rotulo="Pressionado">
                  <Button variant={variante} forcar="ativo">
                    {texto}
                  </Button>
                </Estado>
                <Estado rotulo="Desabilitado">
                  <Button variant={variante} disabled>
                    {texto}
                  </Button>
                </Estado>
                <Estado rotulo="Carregando">
                  <Button variant={variante} carregando>
                    {texto}
                  </Button>
                </Estado>
              </GradeEstados>
            </div>
          ))}
          <div className={GRADE}>
            <Estado rotulo="Tamanhos sm · md · lg" className={SPAN_LARGO}>
              <Button size="sm">Pequeno</Button>
              <Button>Médio</Button>
              <Button size="lg">
                Calcular posição <ArrowRight aria-hidden="true" />
              </Button>
            </Estado>
            <Estado rotulo="Ícone (padrão · hover · foco · desabilitado)" className={SPAN_LARGO}>
              <Button variant="ghost" size="icon" aria-label="Configurações">
                <Settings2 />
              </Button>
              <Button variant="ghost" size="icon" aria-label="Configurações (hover)" forcar="hover">
                <Settings2 />
              </Button>
              <Button variant="outline" size="icon" aria-label="Adicionar (foco)" forcar="foco">
                <Plus />
              </Button>
              <Button variant="outline" size="icon" aria-label="Adicionar (desabilitado)" disabled>
                <Plus />
              </Button>
            </Estado>
          </div>
        </div>
      </Bloco>

      <Bloco id="segmentado" titulo="SegmentedControl" nota="Radiogroup: Tab entra, setas trocam. O realce desliza.">
        <GradeEstados className="xl:grid-cols-4">
          <Estado rotulo="Interativo">
            <SegmentedControl
              rotulo="Escala do eixo"
              valor={escala}
              onValorChange={setEscala}
              opcoes={[
                { valor: "linear", rotulo: "Linear" },
                { valor: "log", rotulo: "Log" },
              ]}
            />
          </Estado>
          <Estado rotulo="Hover e foco">
            <SegmentedControl
              rotulo="Conversão de moeda (estados)"
              valorPadrao="ppc"
              opcoes={[
                { valor: "ppc", rotulo: "PPC", forcar: "foco" },
                { valor: "cambio", rotulo: "Câmbio", forcar: "hover" },
              ]}
            />
          </Estado>
          <Estado rotulo="Pequeno, três opções">
            <SegmentedControl
              rotulo="Período"
              tamanho="sm"
              valorPadrao="mes"
              opcoes={[
                { valor: "mes", rotulo: "Mês" },
                { valor: "ano", rotulo: "Ano" },
                { valor: "dia", rotulo: "Dia", desabilitada: true },
              ]}
            />
          </Estado>
          <Estado rotulo="Desabilitado">
            <SegmentedControl
              rotulo="Conversão de moeda (desabilitado)"
              desabilitado
              opcoes={[
                { valor: "ppc", rotulo: "PPC" },
                { valor: "cambio", rotulo: "Câmbio" },
              ]}
            />
          </Estado>
        </GradeEstados>
      </Bloco>
    </>
  );
}

/* --------------------------------------------------------------- Entradas */

function Entradas() {
  const [renda, setRenda] = React.useState<number | null>(4872.35);
  return (
    <>
      <Bloco id="dinheiro" titulo="MoneyInput" nota="Máscara pt-BR, teclado decimal no celular, valor numérico em onValueChange.">
        <div className={GRADE}>
          <div className={cn(SPAN_CAMPO, "grid gap-2")}>
            <MoneyInput rotulo="Renda mensal" valorPadrao={4872.35} max={10_000_000} onValueChange={setRenda} />
            <p className="text-xs text-muted-foreground">
              onValueChange →{" "}
              <span className="font-medium tabular-nums text-foreground-soft">{renda === null ? "null" : formatarBRL(renda)}</span>
            </p>
          </div>
          <MoneyInput className={SPAN_CAMPO} rotulo="Vazio" descricao="Renda bruta, antes de impostos." />
          <MoneyInput className={SPAN_CAMPO} rotulo="Foco" valorPadrao={1500} forcar="foco" />
          <MoneyInput className={SPAN_CAMPO} rotulo="Em dólar" moeda="USD" valorPadrao={711.11} />
          <MoneyInput className={SPAN_CAMPO} rotulo="Com erro" valorPadrao={0} erro="Informe uma renda maior que zero." />
          <MoneyInput className={SPAN_CAMPO} rotulo="Desabilitado" valorPadrao={2500} disabled />
        </div>
      </Bloco>

      <Bloco id="idade" titulo="AgeSlider" nota="0 a 100+; campo numérico sincronizado; setas ajustam de 1 em 1.">
        <div className={GRADE}>
          <AgeSlider className={SPAN_LARGO} rotulo="Idade" valorPadrao={35} />
          <AgeSlider className={SPAN_LARGO} rotulo="Idade (foco no polegar)" valorPadrao={100} forcar="foco" />
          <AgeSlider className={SPAN_LARGO} rotulo="Idade (com erro)" valorPadrao={12} erro="A calculadora considera pessoas a partir de 14 anos." />
          <AgeSlider className={SPAN_LARGO} rotulo="Idade (desabilitado)" valorPadrao={60} disabled />
        </div>
      </Bloco>

      <Bloco id="contador" titulo="NumberStepper" nota="Spinbutton: ↑/↓, Home/End, digitação direta.">
        <div className={GRADE}>
          <NumberStepper className={SPAN_CAMPO} rotulo="Pessoas na família" valorPadrao={3} textoValor={(n) => (n === 1 ? "1 pessoa" : `${n} pessoas`)} />
          <NumberStepper className={SPAN_CAMPO} rotulo="No mínimo" valorPadrao={1} descricao="O botão − para no limite." />
          <NumberStepper className={SPAN_CAMPO} rotulo="Foco" valorPadrao={4} forcar="foco" />
          <NumberStepper className={SPAN_CAMPO} rotulo="Desabilitado" valorPadrao={2} disabled />
        </div>
      </Bloco>

      <Bloco id="uf" titulo="UfSelect" nota="Combobox com busca sem acento por nome e sigla; 27 UFs do release ativo.">
        <div className={GRADE}>
          <UfSelect className={SPAN_CAMPO} rotulo="UF (vazio)" />
          <UfSelect className={SPAN_CAMPO} rotulo="UF (selecionada)" valorPadrao="SP" />
          <UfSelect className={SPAN_CAMPO} rotulo="UF (foco)" valorPadrao="PI" forcar="foco" />
          <UfSelect className={SPAN_CAMPO} rotulo="UF (com erro)" erro="Escolha a UF para ver a posição no estado." />
          <UfSelect className={SPAN_CAMPO} rotulo="UF (desabilitado)" valorPadrao="DF" disabled />
        </div>
        <div className={cn(GRADE, "mt-8")}>
          <Estado rotulo='Aberto, busca "sao"' className={cn(SPAN_CAMPO, "[&>div]:block")}>
            <div className="w-full rounded-xl shadow-overlay">
              <ListaUfs buscaInicial="sao" selecionada="SP" onEscolher={() => undefined} className="rounded-xl bg-surface-raised" />
            </div>
          </Estado>
          <Estado rotulo='Sem resultado, busca "xyz"' className={cn(SPAN_CAMPO, "[&>div]:block")}>
            <div className="w-full rounded-xl shadow-overlay">
              <ListaUfs buscaInicial="xyz" onEscolher={() => undefined} className="rounded-xl bg-surface-raised" />
            </div>
          </Estado>
        </div>
      </Bloco>
    </>
  );
}

/* ---------------------------------------------------- Seleção e navegação */

const REGIOES = ["Norte", "Nordeste", "Centro-Oeste", "Sudeste", "Sul"] as const;

function Selecao() {
  const [marcadas, setMarcadas] = React.useState<string[]>(["Sudeste"]);
  const [aplicados, setAplicados] = React.useState(["Mulheres", "25 a 34 anos", "Ensino superior"]);
  return (
    <>
      <Bloco id="chips" titulo="FilterChip" nota="Selecionável (aria-pressed) e removível (botão próprio).">
        <div className="space-y-6">
          <Estado rotulo="Interativo">
            {REGIOES.map((r) => (
              <FilterChip
                key={r}
                selecionado={marcadas.includes(r)}
                onSelecionadoChange={(sel) => setMarcadas((m) => (sel ? [...m, r] : m.filter((x) => x !== r)))}
              >
                {r}
              </FilterChip>
            ))}
          </Estado>
          <GradeEstados>
            <Estado rotulo="Padrão">
              <FilterChip>Urbano</FilterChip>
            </Estado>
            <Estado rotulo="Hover">
              <FilterChip forcar="hover">Urbano</FilterChip>
            </Estado>
            <Estado rotulo="Foco">
              <FilterChip forcar="foco">Urbano</FilterChip>
            </Estado>
            <Estado rotulo="Selecionado">
              <FilterChip selecionado>Rural</FilterChip>
            </Estado>
            <Estado rotulo="Selecionado + hover">
              <FilterChip selecionado forcar="hover">
                Rural
              </FilterChip>
            </Estado>
            <Estado rotulo="Desabilitado">
              <FilterChip disabled>Indígena</FilterChip>
            </Estado>
          </GradeEstados>
          <Estado rotulo="Removível">
            <div data-grupo-chips="" role="group" aria-label="Filtros aplicados" className="flex flex-wrap items-center gap-2">
              {aplicados.length === 0 ? (
                <Button variant="link" onClick={() => setAplicados(["Mulheres", "25 a 34 anos", "Ensino superior"])}>
                  Restaurar filtros
                </Button>
              ) : (
                aplicados.map((f) => (
                  <RemovableChip key={f} rotuloRemover={`Remover filtro ${f}`} onRemover={() => setAplicados((a) => a.filter((x) => x !== f))}>
                    {f}
                  </RemovableChip>
                ))
              )}
              <RemovableChip rotuloRemover="Remover filtro Sul (foco)" onRemover={() => undefined} forcar="foco">
                Sul
              </RemovableChip>
            </div>
          </Estado>
        </div>
      </Bloco>

      <Bloco id="abas" titulo="Tabs" nota="O indicador desliza; no celular a barra rola na horizontal.">
        <div className="space-y-8">
          <Tabs defaultValue="brasil">
            <TabsList aria-label="Recorte do resultado">
              <TabsTrigger value="brasil">Brasil</TabsTrigger>
              <TabsTrigger value="mundo">Mundo</TabsTrigger>
              <TabsTrigger value="uf">Por UF</TabsTrigger>
              <TabsTrigger value="idade">Por idade</TabsTrigger>
              <TabsTrigger value="familia">Por tamanho da família</TabsTrigger>
              <TabsTrigger value="concentracao">Concentração de renda</TabsTrigger>
            </TabsList>
            {["brasil", "mundo", "uf", "idade", "familia", "concentracao"].map((v) => (
              <TabsContent key={v} value={v} className="text-foreground-soft">
                Conteúdo da aba <span className="font-medium text-foreground">{v}</span>. Use ← → para trocar de aba.
              </TabsContent>
            ))}
          </Tabs>
          <Estado rotulo="Estados: ativa · hover · foco · desabilitada" className="[&>div]:block">
            <Tabs defaultValue="a">
              <TabsList aria-label="Estados das abas">
                <TabsTrigger value="a">Ativa</TabsTrigger>
                <TabsTrigger value="b" forcar="hover">
                  Hover
                </TabsTrigger>
                <TabsTrigger value="c" forcar="foco">
                  Foco
                </TabsTrigger>
                <TabsTrigger value="d" disabled>
                  Desabilitada
                </TabsTrigger>
              </TabsList>
              {["a", "b", "c", "d"].map((v) => (
                // tabIndex -1: painéis só de demonstração, ocultos; não devem ser parada de Tab.
                <TabsContent key={v} value={v} forceMount tabIndex={-1} className="sr-only">
                  Painel {v}
                </TabsContent>
              ))}
            </Tabs>
          </Estado>
        </div>
      </Bloco>
    </>
  );
}

/* ---------------------------------------------------------- Sobreposições */

function Sobreposicoes() {
  const [paleta, setPaleta] = React.useState(false);

  React.useEffect(() => {
    function atalho(e: KeyboardEvent) {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setPaleta((p) => !p);
      }
    }
    window.addEventListener("keydown", atalho);
    return () => window.removeEventListener("keydown", atalho);
  }, []);

  const itensPaleta = (
    <>
      <CommandInput placeholder="Buscar ação ou página…" />
      <CommandEmpty>Nada encontrado.</CommandEmpty>
      <CommandList>
        <CommandGroup heading="Ações">
          <CommandItem>
            <Calculator aria-hidden="true" /> Calcular minha posição
            <CommandShortcut>Enter</CommandShortcut>
          </CommandItem>
          <CommandItem>
            <MapPin aria-hidden="true" /> Trocar UF
          </CommandItem>
          <CommandItem>
            <Users aria-hidden="true" /> Mudar tamanho da família
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Páginas">
          <CommandItem>
            <FileText aria-hidden="true" /> Fontes e metodologia
          </CommandItem>
          <CommandItem disabled>
            <FileText aria-hidden="true" /> Comparar países (em breve)
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </>
  );

  return (
    <TooltipProvider delayDuration={300}>
      <Bloco
        id="tooltip"
        titulo="Tooltip e toggletip"
        nota="Tooltip só complementa um rótulo (hover ou foco). Definições abrem num toggletip: clique ou Enter, e ficam até Esc."
      >
        <div className="grid gap-6 sm:grid-cols-2">
          <Estado rotulo="Interativo">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Copiar link">
                  <Link2 aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Copiar link</TooltipContent>
            </Tooltip>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline">O que é PPC?</Button>
              </PopoverTrigger>
              <PopoverContent aria-label="O que é PPC?" className="w-64 rounded-md p-3 text-xs text-foreground">
                Paridade do poder de compra: converte moedas pelo custo de vida, não pelo câmbio.
              </PopoverContent>
            </Popover>
          </Estado>
          <Aberto className="[&>div]:min-h-0 [&>div]:items-center">
            <div className="flex flex-col items-center gap-1.5">
              <div className={TOOLTIP_PAINEL}>Paridade do poder de compra: converte moedas pelo custo de vida.</div>
              <Button variant="outline" size="sm">
                O que é PPC?
              </Button>
            </div>
          </Aberto>
        </div>
      </Bloco>

      <Bloco id="popover" titulo="Popover e SourcePopover" nota='O botão "Fonte" mostra órgão, documento, ano, localização, link e dataset_id.'>
        <div className="grid gap-6 sm:grid-cols-2">
          <Estado rotulo="Interativo (padrão · hover · foco)">
            <SourcePopover fonte={FONTE_UFS} />
            <SourcePopover fonte={FONTE_UFS} forcar="hover" />
            <SourcePopover fonte={FONTE_UFS} forcar="foco" />
          </Estado>
          <Aberto className="[&>div]:items-center">
            <div className={cn(POPOVER_PAINEL, "w-full max-w-80")}>
              <DetalhesFonte fonte={FONTE_UFS} />
            </div>
          </Aberto>
        </div>
      </Bloco>

      <Bloco id="dialogo" titulo="Dialog e Sheet" nota="Foco preso no painel, Esc fecha, foco volta ao gatilho. Véu opaco, sem desfoque.">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="grid gap-4">
            <Estado rotulo="Interativo">
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="outline">Abrir diálogo</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Limpar os dados preenchidos?</DialogTitle>
                    <DialogDescription>Renda, idade, UF e família voltam ao início. Os resultados somem da tela.</DialogDescription>
                  </DialogHeader>
                  <DialogFooter>
                    <Button variant="ghost">Cancelar</Button>
                    <Button variant="destructive">Limpar</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="outline">Abrir sheet inferior</Button>
                </SheetTrigger>
                <SheetContent aria-describedby={undefined}>
                  <DialogTitle>Filtros</DialogTitle>
                  <div className="flex flex-wrap gap-2">
                    {REGIOES.map((r) => (
                      <FilterChip key={r}>{r}</FilterChip>
                    ))}
                  </div>
                  <Button>Aplicar filtros</Button>
                </SheetContent>
              </Sheet>
            </Estado>
            <Aberto rotulo="Diálogo aberto (estático)" className="[&>div]:items-center">
              <div className={cn(DIALOGO_PAINEL, "relative")}>
                <Button variant="ghost" size="icon" aria-label="Fechar" className="absolute right-3 top-3 sm:size-8">
                  <X />
                </Button>
                <div className="grid gap-1.5 pr-10">
                  <p className="text-lg font-semibold tracking-tight text-foreground">Limpar os dados preenchidos?</p>
                  <p className="text-sm text-muted-foreground">Renda, idade, UF e família voltam ao início.</p>
                </div>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button variant="ghost">Cancelar</Button>
                  <Button variant="destructive">Limpar</Button>
                </div>
              </div>
            </Aberto>
          </div>
          <Aberto rotulo="Sheet inferior aberto (estático, celular)" className="[&>div]:min-h-80 [&>div]:p-0 [&>div]:sm:p-0">
            <div className={cn(SHEET_PAINEL, "max-w-sm rounded-b-none")}>
              <AlcaSheet />
              <p className="text-lg font-semibold tracking-tight text-foreground">Filtros</p>
              <div className="flex flex-wrap gap-2">
                <FilterChip selecionado>Sudeste</FilterChip>
                <FilterChip>Sul</FilterChip>
                <FilterChip>Norte</FilterChip>
              </div>
              <Button>Aplicar filtros</Button>
            </div>
          </Aberto>
        </div>
      </Bloco>

      <Bloco id="paleta" titulo="Command palette" nota="Ctrl/⌘ + K abre; setas navegam; Enter executa.">
        <div className="grid gap-6 lg:grid-cols-2">
          <Estado rotulo="Interativo">
            <Button variant="outline" onClick={() => setPaleta(true)}>
              Abrir paleta
              <kbd className="rounded-sm border border-border px-1.5 text-2xs font-medium text-muted-foreground">Ctrl K</kbd>
            </Button>
            <CommandDialog open={paleta} onOpenChange={setPaleta}>
              {itensPaleta}
            </CommandDialog>
          </Estado>
          <Estado rotulo="Inline (mesma lista)" className="[&>div]:block">
            <Command className="rounded-xl bg-surface-raised shadow-overlay" label="Buscar comando (exemplo)">
              {itensPaleta}
            </Command>
          </Estado>
        </div>
      </Bloco>

      <Bloco id="toast" titulo="Toast" nota="Sonner com o cartão do sistema; canto inferior direito.">
        <div className="grid gap-6 lg:grid-cols-2">
          <Estado rotulo="Interativo">
            <Button variant="outline" onClick={() => notificar({ tom: "sucesso", titulo: "Link copiado", descricao: "Cole onde quiser compartilhar." })}>
              Sucesso
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                notificar({
                  tom: "erro",
                  titulo: "Não foi possível calcular",
                  descricao: "O servidor não respondeu.",
                  acao: { rotulo: "Tentar de novo", onClick: () => undefined },
                })
              }
            >
              Erro
            </Button>
          </Estado>
          <div className="grid gap-3">
            <ToastCard tom="info" titulo="Valores em dólar PPC de 2021" descricao="Conversão pela paridade do poder de compra." />
            <ToastCard tom="sucesso" titulo="Link copiado" onFechar={() => undefined} />
            <ToastCard tom="aviso" titulo="Dado de 2021" descricao="A fonte mais recente para este recorte." />
            <ToastCard
              tom="erro"
              titulo="Não foi possível calcular"
              descricao="O servidor não respondeu."
              acao={{ rotulo: "Tentar de novo", onClick: () => undefined }}
              onFechar={() => undefined}
            />
          </div>
        </div>
      </Bloco>
    </TooltipProvider>
  );
}

/* --------------------------------------------------------------- Feedback */

function Feedback() {
  const [tentando, setTentando] = React.useState(false);
  return (
    <>
      <Bloco id="skeleton" titulo="Skeleton" nota="Com o formato do que vai chegar; role=status anuncia o carregamento.">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {(
            [
              ["curva", "Curva"],
              ["barras", "Barras"],
              ["mapa", "Mapa"],
              ["cartao", "Cartão"],
            ] as const
          ).map(([forma, nome]) => (
            <Estado key={forma} rotulo={nome} className="[&>div]:block">
              <div className="rounded-xl border border-border bg-surface p-5">
                <SkeletonGrafico forma={forma} />
              </div>
            </Estado>
          ))}
        </div>
      </Bloco>

      <Bloco id="badge" titulo="Badge, metadados e Separator" nota="Badge só para estado; fonte e ano são texto.">
        <div className="space-y-6">
          <Estado rotulo="Badge (estado)">
            <Badge tom="marca">Seu resultado</Badge>
            <Badge tom="sucesso">Atualizado</Badge>
            <Badge tom="aviso">Desatualizado</Badge>
            <Badge tom="erro">Indisponível</Badge>
            <Badge tom="contorno">Estimativa</Badge>
          </Estado>
          <Estado rotulo="Metadados (texto)">
            <Metadados itens={["PNAD 2025", "Dado de 2021", "IBGE"]} />
          </Estado>
          <Estado rotulo="Separator horizontal e vertical" className="[&>div]:block">
            <div className="max-w-md text-sm">
              <p className="text-foreground">Renda domiciliar per capita</p>
              <Separator className="my-3" />
              <div className="flex h-5 items-center gap-3 text-muted-foreground">
                <span>Brasil</span>
                <Separator orientation="vertical" />
                <span className="tabular-nums">2025</span>
                <Separator orientation="vertical" />
                <span>IBGE</span>
              </div>
            </div>
          </Estado>
        </div>
      </Bloco>

      <Bloco id="estados-vazios" titulo="EmptyState e ErrorState">
        <div className="grid gap-4 lg:grid-cols-2">
          <Estado rotulo="Vazio" className="[&>div]:block">
            <div className="border-t border-border">
              <EmptyState
                titulo="Preencha sua renda para começar"
                descricao="Com renda e UF, mostramos sua posição no Brasil, no estado e no mundo."
                acao={<Button>Preencher renda</Button>}
              />
            </div>
          </Estado>
          <Estado rotulo="Erro total (API fora)" className="[&>div]:block">
            <div className="border-t border-border">
              <ErrorState
                tentando={tentando}
                onTentarDeNovo={() => {
                  setTentando(true);
                  window.setTimeout(() => setTentando(false), 1500);
                }}
              />
            </div>
          </Estado>
        </div>
      </Bloco>

      <Bloco id="avisos" titulo="InlineNotice" nota="Aviso junto do resultado, não modal.">
        <div className="grid items-start gap-3 lg:grid-cols-2">
          <InlineNotice motivo="dado-antigo" titulo="Dado de 2021">
            Para este recorte, a pesquisa mais recente é de 2021. Os valores foram corrigidos pelo IPCA.
          </InlineNotice>
          <InlineNotice motivo="cauda" titulo="Cauda aberta">
            Acima de P99,99 a fonte não detalha a distribuição; não mostramos um número exato.
          </InlineNotice>
          <InlineNotice motivo="conversao" titulo="Conversão por PPC">
            Valores em dólar PPC de 2021, não pelo câmbio do dia.
          </InlineNotice>
          <InlineNotice motivo="parcial" titulo="Comparação mundial indisponível" acao={<Button variant="outline" size="sm">Tentar de novo</Button>}>
            O resultado no Brasil está completo.
          </InlineNotice>
        </div>
      </Bloco>
    </>
  );
}

/* -------------------------------------------------------------- Resultados */

const BASE_CARTAO = {
  universo: "Pessoas no Brasil, renda domiciliar per capita",
  ano: 2025,
  fonte: FONTE_EXEMPLO,
} as const;

function Resultados() {
  return (
    <>
      <Bloco id="hero" titulo="HeroCard" nota="Resultado principal, o único cartão: número maior e régua de posição.">
        <div className="grid max-w-xl gap-6">
          <HeroCard
            {...BASE_CARTAO}
            titulo="Posição no Brasil"
            estado={{ tipo: "normal", percentil: 87.42 }}
            frase="Sua renda é maior que a de 87% das pessoas no Brasil."
          />
          <HeroCard
            {...BASE_CARTAO}
            titulo="Posição no Brasil (cauda aberta)"
            estado={{ tipo: "cauda", acimaDe: 99.99 }}
            frase="Sua renda está entre as 0,01% maiores do país."
            avisos={
              <InlineNotice motivo="cauda">A fonte não detalha acima de P99,99; não há número exato além deste ponto.</InlineNotice>
            }
          />
        </div>
      </Bloco>

      <Bloco id="resultado" titulo="ResultCard" nota="Normal, cauda aberta, faixa, indisponível, erro parcial e carregando.">
        <div className="grid items-start gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
          <ResultCard
            {...BASE_CARTAO}
            titulo="Normal"
            estado={{ tipo: "normal", percentil: 62.5 }}
            frase="Maior que a de 62,5% das pessoas em São Paulo."
          />
          <ResultCard
            {...BASE_CARTAO}
            titulo="Cauda aberta"
            estado={{ tipo: "cauda", acimaDe: 99.99 }}
            frase="Entre as 0,01% maiores rendas."
          />
          <ResultCard
            {...BASE_CARTAO}
            titulo="Faixa (platô)"
            estado={{ tipo: "faixa", de: 0, ate: 1 }}
            frase="Renda zero ocupa essa faixa inteira; não há posição única dentro dela."
          />
          <ResultCard
            {...BASE_CARTAO}
            titulo="Indisponível"
            estado={{
              tipo: "indisponivel",
              motivo: "A posição por idade precisa da sua idade.",
              acao: { rotulo: "Preencha a idade para ver isto" },
            }}
          />
          <ResultCard
            {...BASE_CARTAO}
            titulo="Erro parcial"
            universo="Pessoas no mundo, renda per capita em dólar PPC"
            ano={2021}
            estado={{
              tipo: "erro-parcial",
              percentil: 91.3,
              aviso: "A série de 2025 não carregou; mostrando o último ano disponível.",
              onTentarDeNovo: () => undefined,
            }}
            frase="Maior que a de 91,3% das pessoas no mundo."
          />
          <ResultCard {...BASE_CARTAO} titulo="Carregando" estado={{ tipo: "carregando" }} />
        </div>
      </Bloco>
    </>
  );
}

/* ---------------------------------------------------------------- Seções */

const CORPO: Record<(typeof SECOES_COMPONENTES)[number]["id"], { descricao: string; Conteudo: () => React.ReactElement }> = {
  acoes: { descricao: "Botões e escolha segmentada, com todos os estados lado a lado.", Conteudo: Acoes },
  entradas: { descricao: "Campos do formulário da calculadora. Rótulo, descrição e erro inline ligados por aria.", Conteudo: Entradas },
  selecao: { descricao: "Filtros e abas. Alvos de 44 px no celular.", Conteudo: Selecao },
  sobreposicoes: { descricao: "O que flutua. Ao lado de cada gatilho, o estado aberto em versão estática.", Conteudo: Sobreposicoes },
  feedback: { descricao: "Carregamento, vazio, erro e avisos.", Conteudo: Feedback },
  resultados: { descricao: "Os cartões que mostram a posição da pessoa, em todos os estados.", Conteudo: Resultados },
};

export function SecoesComponentes({ inicio }: { inicio: number }) {
  return (
    <>
      {SECOES_COMPONENTES.map(({ id, titulo }, i) => {
        const { descricao, Conteudo } = CORPO[id];
        return (
          <Secao key={id} id={id} numero={String(inicio + i).padStart(2, "0")} titulo={titulo} descricao={descricao}>
            <Conteudo />
          </Secao>
        );
      })}
    </>
  );
}
