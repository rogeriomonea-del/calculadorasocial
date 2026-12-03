"use client";

import { Download, Table2 } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/ui/feedback";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/overlays";
import {
  SegmentedControl,
  type OpcaoSegmento,
} from "@/components/ui/segmented-control";
import { SkeletonGrafico, type FormaSkeleton } from "@/components/ui/skeleton";
import {
  baixar,
  baixarCsv,
  nomeArquivo,
  type TabelaDados,
} from "@/lib/charts/csv";
import { cn } from "@/lib/utils";

import { ProvedorExportacao, type ExportadorPng } from "./exportacao";

export type EstadoGrafico = "pronto" | "carregando" | "vazio" | "erro";

/** Props comuns a todo gráfico: moldura e estado. */
export interface PropsMoldura {
  titulo: string;
  /** Universo e ano, ex.: "entre residentes no Brasil · 2025". */
  subtitulo?: string;
  estado?: EstadoGrafico;
  /** Texto do estado vazio (por que não há dado e o que fazer). */
  textoVazio?: { titulo: string; descricao?: string };
  onTentarDeNovo?: () => void;
  /** Nota curta sob o gráfico (fonte, aviso de método). */
  nota?: React.ReactNode;
  className?: string;
}

export interface ItemLegenda {
  rotulo: string;
  cor?: string;
  /** Desenho da amostra: linha cheia, tracejada, área hachurada, ponto do usuário ou bloco. */
  forma?: "linha" | "tracejado" | "hachura" | "ponto" | "bloco" | "area";
}

export interface ModoVisualizacao<V extends string> {
  rotulo: string;
  opcoes: readonly OpcaoSegmento<V>[];
  valor: V;
  onValorChange: (valor: V) => void;
}

export interface ChartFrameProps<
  V extends string = string,
> extends PropsMoldura {
  forma: FormaSkeleton;
  /** Altura reservada (px) para o esqueleto: sem salto de layout quando o gráfico chega. */
  altura: number;
  dados?: TabelaDados;
  /** Base do nome dos arquivos exportados. */
  arquivo?: string;
  modo?: ModoVisualizacao<V>;
  legenda?: readonly ItemLegenda[];
  children?: React.ReactNode;
}

/** Hachura a 45° em CSS, a mesma do canvas (traço de `input` sobre `muted`). */
export const HACHURA_CSS: React.CSSProperties = {
  backgroundImage:
    "repeating-linear-gradient(-45deg, rgb(var(--input)) 0 1px, transparent 1px 5px)",
};

function Amostra({ item }: { item: ItemLegenda }) {
  const forma = item.forma ?? "bloco";
  const estilo = { backgroundColor: item.cor };
  switch (forma) {
    case "linha":
      return <span className="h-0.5 w-4 rounded-full" style={estilo} />;
    case "tracejado":
      return (
        <span className="flex w-4 justify-between">
          <span className="h-0.5 w-1.5 rounded-full" style={estilo} />
          <span className="h-0.5 w-1.5 rounded-full" style={estilo} />
        </span>
      );
    case "hachura":
      return (
        <span className="size-3 rounded-sm bg-muted" style={HACHURA_CSS} />
      );
    case "area":
      return (
        <span
          className="size-3 rounded-sm border"
          style={{
            backgroundColor: item.cor,
            borderColor: item.cor,
            opacity: 0.45,
          }}
        />
      );
    case "ponto":
      return (
        <span
          className="size-2.5 rounded-full ring-2 ring-surface"
          style={estilo}
        />
      );
    default:
      return <span className="size-3 rounded-sm" style={estilo} />;
  }
}

export function Legenda({
  itens,
  className,
}: {
  itens: readonly ItemLegenda[];
  className?: string;
}) {
  return (
    <ul
      className={cn(
        "flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground",
        className,
      )}
      aria-label="Legenda"
    >
      {itens.map((item) => (
        <li key={item.rotulo} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="flex h-3 items-center">
            <Amostra item={item} />
          </span>
          {item.rotulo}
        </li>
      ))}
    </ul>
  );
}

function TabelaAlternativa({
  dados,
  titulo,
  id,
  visivel,
}: {
  dados: TabelaDados;
  titulo: string;
  id: string;
  visivel: boolean;
}) {
  return (
    <div
      id={id}
      className={cn(
        visivel
          ? "mt-4 max-h-80 overflow-auto rounded-lg border border-border"
          : "sr-only",
      )}
      // Só vira região (com nome e foco, por rolar) quando aberta; oculta, é só a tabela para
      // leitor de tela, sem somar landmarks repetidos à página.
      tabIndex={visivel ? 0 : undefined}
      role={visivel ? "region" : undefined}
      aria-label={visivel ? `Dados: ${titulo}` : undefined}
    >
      <table className="w-full border-collapse text-left text-xs">
        <caption className="sr-only">Dados do gráfico: {titulo}</caption>
        <thead className="sticky top-0 bg-surface-raised">
          <tr>
            {dados.colunas.map((c) => (
              <th
                key={c.chave}
                scope="col"
                className={cn(
                  "px-3 py-2 font-medium text-foreground",
                  c.numerica && "text-right",
                )}
              >
                {c.rotulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {dados.linhas.map((linha, i) => (
            <tr key={i} className="border-t border-border">
              {dados.colunas.map((c) => {
                const v = linha[c.chave] ?? null;
                const texto = c.formatar
                  ? c.formatar(v)
                  : v === null
                    ? "—"
                    : String(v);
                return (
                  <td
                    key={c.chave}
                    className={cn(
                      "px-3 py-1.5 text-foreground-soft",
                      c.numerica && "text-right tabular-nums",
                    )}
                  >
                    {texto}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Moldura comum dos gráficos: título, subtítulo (universo + ano), seletor de modo, "ver dados"
 * (tabela alternativa, sempre presente para leitores de tela) e exportação PNG/CSV. Cuida dos
 * estados carregando (esqueleto no formato e na altura do gráfico), vazio e erro (só o texto).
 */
export function ChartFrame<V extends string = string>({
  titulo,
  subtitulo,
  estado = "pronto",
  textoVazio,
  onTentarDeNovo,
  nota,
  className,
  forma,
  altura,
  dados,
  arquivo,
  modo,
  legenda,
  children,
}: ChartFrameProps<V>) {
  const id = React.useId();
  const [verDados, setVerDados] = React.useState(false);
  const [aberto, setAberto] = React.useState(false);
  const exportador = React.useRef<ExportadorPng | null>(null);
  const [temPng, setTemPng] = React.useState(false);
  const pronto = estado === "pronto";
  const base = arquivo ?? titulo;

  const registrar = React.useCallback((fn: ExportadorPng) => {
    exportador.current = fn;
    setTemPng(true);
    return () => {
      if (exportador.current === fn) {
        exportador.current = null;
        setTemPng(false);
      }
    };
  }, []);

  async function exportarPng() {
    const fn = exportador.current;
    setAberto(false);
    if (fn) baixar(await fn(), nomeArquivo(base, "png"));
  }

  function exportarCsv() {
    setAberto(false);
    if (dados) baixarCsv(dados, base);
  }

  // Vazio e erro não têm o que ver nem exportar: as ações somem em vez de aparecer desabilitadas.
  const comAcoes = estado === "pronto" || estado === "carregando";

  return (
    // Figura aberta sobre o fundo da página: filete no topo, sem caixa, raio nem fundo próprio.
    <figure
      aria-labelledby={`${id}-titulo`}
      className={cn(
        "flex min-w-0 flex-col border-t border-border pt-5 [container-type:inline-size]",
        className,
      )}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4">
        <figcaption className="min-w-0 max-w-prose">
          <h3
            id={`${id}-titulo`}
            className="text-base font-semibold tracking-tight text-foreground"
          >
            {titulo}
          </h3>
          {subtitulo ? (
            <p className="mt-0.5 text-sm text-muted-foreground">{subtitulo}</p>
          ) : null}
        </figcaption>
        {comAcoes ? (
          // Sempre à direita do título; -mr-2 alinha o ícone do botão fantasma à borda do gráfico.
          // Com a figura estreita (< 480 px: celular, colunas da grade), só os ícones; o texto
          // continua como nome acessível. Medido pela figura (container query), não pela tela.
          <div className="-mr-2 -mt-1.5 flex items-center gap-0.5 sm:-mt-1">
            <Button
              variant="ghost"
              size="sm"
              className="[@container(max-width:30rem)]:w-11 [@container(max-width:30rem)]:px-0"
              aria-expanded={verDados}
              aria-controls={`${id}-dados`}
              disabled={!pronto || !dados}
              onClick={() => setVerDados((v) => !v)}
            >
              <Table2 aria-hidden="true" />
              <span className="[@container(max-width:30rem)]:sr-only">
                {verDados ? "Ocultar dados" : "Ver dados"}
              </span>
            </Button>
            <Popover open={aberto} onOpenChange={setAberto}>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="[@container(max-width:30rem)]:w-11 [@container(max-width:30rem)]:px-0"
                  disabled={!pronto}
                >
                  <Download aria-hidden="true" />
                  <span className="[@container(max-width:30rem)]:sr-only">
                    Exportar
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                aria-label="Exportar gráfico"
                className="w-52 p-1.5"
              >
                <ul className="grid gap-0.5">
                  <li>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full justify-start"
                      disabled={!temPng}
                      onClick={exportarPng}
                    >
                      Imagem PNG
                    </Button>
                  </li>
                  <li>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full justify-start"
                      disabled={!dados}
                      onClick={exportarCsv}
                    >
                      Dados em CSV
                    </Button>
                  </li>
                </ul>
              </PopoverContent>
            </Popover>
          </div>
        ) : null}
      </div>

      {legenda && pronto ? <Legenda itens={legenda} className="mt-4" /> : null}
      {modo && comAcoes ? (
        // Seletor de modo numa linha própria, alinhado ao início do gráfico.
        <div className="mt-3">
          <SegmentedControl
            rotulo={modo.rotulo}
            opcoes={modo.opcoes}
            valor={modo.valor}
            onValorChange={modo.onValorChange}
            tamanho="sm"
            desabilitado={!pronto}
          />
        </div>
      ) : null}

      <div className="mt-4 min-w-0">
        {estado === "carregando" ? (
          <SkeletonGrafico forma={forma} altura={altura} />
        ) : null}
        {estado === "vazio" ? (
          // Vazio e erro ocupam só a altura do texto: sem o buraco de reservar a altura do gráfico.
          <div>
            <EmptyState
              className="py-6"
              titulo={textoVazio?.titulo ?? "Sem dados para este recorte"}
              descricao={
                textoVazio?.descricao ??
                "A fonte não publica este recorte. Tente outro ano ou outro universo."
              }
            />
          </div>
        ) : null}
        {estado === "erro" ? (
          <div>
            <ErrorState className="py-6" onTentarDeNovo={onTentarDeNovo} />
          </div>
        ) : null}
        {pronto ? (
          <ProvedorExportacao registrar={registrar}>
            {children}
          </ProvedorExportacao>
        ) : null}
      </div>

      {pronto && nota ? (
        <div className="mt-3 text-xs leading-relaxed text-muted-foreground">
          {nota}
        </div>
      ) : null}
      {pronto && dados ? (
        <TabelaAlternativa
          id={`${id}-dados`}
          dados={dados}
          titulo={titulo}
          visivel={verDados}
        />
      ) : null}
    </figure>
  );
}
