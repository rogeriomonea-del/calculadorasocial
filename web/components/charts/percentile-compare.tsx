"use client";

import * as React from "react";

import type { TabelaDados } from "@/lib/charts/csv";
import { rotuloPercentil, type LinhaComparacao } from "@/lib/charts/dados";
import { lerCores, TAMANHO } from "@/lib/charts/theme";
import { formatarPercentil } from "@/lib/format";
import { cn } from "@/lib/utils";

import { ChartFrame, HACHURA_CSS, type PropsMoldura } from "./chart-frame";
import { useRegistrarExportacao } from "./exportacao";

export interface PercentileCompareProps extends PropsMoldura {
  linhas?: readonly LinhaComparacao[];
}

/** Linha 1: rótulo e valor na mesma linha de base; linha 2: o trilho em largura total. */
const COLUNAS = "grid-cols-[minmax(0,1fr)_auto]";

export function rotuloValor(l: LinhaComparacao): string {
  if (l.percentil === null) return "indisponível";
  if (l.caudaAberta) return `acima de ${formatarPercentil(l.percentil)}`;
  if (l.caudaInferior) return `abaixo de ${formatarPercentil(l.percentil)}`;
  if (l.empate)
    return `entre ${formatarPercentil(l.empate[0])} e ${formatarPercentil(l.empate[1])}`;
  return rotuloPercentil(l.percentil);
}

/** O que a coluna "Observação" da tabela diz da linha. */
function observacao(l: LinhaComparacao): string {
  if (l.motivo) return l.motivo;
  if (l.percentil === null) return "";
  if (l.caudaAberta)
    return `acima do último limiar publicado (${formatarPercentil(l.percentil)})`;
  if (l.caudaInferior)
    return `abaixo do primeiro limiar publicado (${formatarPercentil(l.percentil)})`;
  if (l.empate)
    return `empate: ${formatarPercentil(l.empate[0])}–${formatarPercentil(l.empate[1])}`;
  return "";
}

function agrupar(linhas: readonly LinhaComparacao[]) {
  const grupos: {
    camada: string;
    titulo: string;
    universo: string;
    linhas: LinhaComparacao[];
  }[] = [];
  for (const l of linhas) {
    const g = grupos.find((x) => x.camada === l.camada);
    if (g) g.linhas.push(l);
    else
      grupos.push({
        camada: l.camada,
        titulo: l.titulo,
        universo: l.universo,
        linhas: [l],
      });
  }
  return grupos;
}

/** Desenha a comparação num canvas 2× para exportar PNG (o gráfico na tela é DOM). */
function desenharPng(
  linhas: readonly LinhaComparacao[],
  largura: number,
  fonte: string,
): string {
  const cores = lerCores();
  const escala = 2;
  const alturaLinha = 40;
  const grupos = agrupar(linhas);
  const altura = 16 + grupos.length * 24 + linhas.length * alturaLinha + 8;
  const canvas = document.createElement("canvas");
  canvas.width = largura * escala;
  canvas.height = altura * escala;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponível");
  ctx.scale(escala, escala);
  ctx.fillStyle = cores.fundo;
  ctx.fillRect(0, 0, largura, altura);
  const trilho = largura;
  let y = 16;
  for (const g of grupos) {
    ctx.font = `600 ${TAMANHO.rotulo}px ${fonte}`;
    ctx.fillStyle = cores.texto;
    ctx.fillText(g.titulo, 0, y + 12);
    y += 24;
    for (const l of g.linhas) {
      ctx.font = `400 ${TAMANHO.rotulo}px ${fonte}`;
      ctx.fillStyle = cores.textoSuave;
      ctx.fillText(l.recorte, 0, y + 12, trilho - 96);
      ctx.fillStyle =
        l.percentil === null ? cores.textoSecundario : cores.texto;
      ctx.font = `600 ${TAMANHO.rotulo}px ${fonte}`;
      ctx.textAlign = "right";
      ctx.fillText(rotuloValor(l), trilho, y + 12);
      ctx.textAlign = "left";
      ctx.fillStyle = cores.semDado;
      ctx.fillRect(0, y + 20, trilho, 6);
      if (l.empate) {
        const [de, ate] = l.empate;
        ctx.fillStyle = cores.populacaoFraca;
        ctx.fillRect(0, y + 20, (trilho * de) / 100, 6);
        ctx.fillStyle = cores.usuario;
        ctx.fillRect(
          (trilho * de) / 100,
          y + 20,
          Math.max(2, (trilho * (ate - de)) / 100),
          6,
        );
      } else if (l.percentil !== null) {
        const x = (trilho * Math.min(l.percentil, 100)) / 100;
        ctx.fillStyle = cores.populacaoFraca;
        ctx.fillRect(0, y + 20, x, 6);
        ctx.beginPath();
        ctx.arc(
          Math.min(Math.max(x, 6), trilho - 6),
          y + 23,
          5,
          0,
          2 * Math.PI,
        );
        ctx.fillStyle = cores.usuario;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = cores.fundo;
        ctx.stroke();
      }
      y += alturaLinha;
    }
  }
  return canvas.toDataURL("image/png");
}

function Lista({ linhas }: { linhas: readonly LinhaComparacao[] }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const registrar = useRegistrarExportacao();
  React.useEffect(() => {
    if (!registrar) return;
    return registrar(() => {
      const el = ref.current;
      return desenharPng(
        linhas,
        Math.max(320, el?.clientWidth ?? 560),
        el ? getComputedStyle(el).fontFamily : "sans-serif",
      );
    });
  }, [registrar, linhas]);

  return (
    <div ref={ref} className="grid gap-5">
      {agrupar(linhas).map((g) => (
        <section key={g.camada} aria-label={g.titulo}>
          <h4 className="text-sm font-medium text-foreground">{g.titulo}</h4>
          <p className="text-xs text-muted-foreground">{g.universo}</p>
          <ul className="mt-2.5 grid gap-2.5">
            {g.linhas.map((l) => (
              <li
                key={l.id}
                className={cn("grid items-baseline gap-x-3", COLUNAS)}
              >
                <span className="min-w-0 text-xs text-foreground-soft">
                  {l.recorte.charAt(0).toUpperCase() + l.recorte.slice(1)}
                  {l.ano ? (
                    <span className="tabular-nums text-muted-foreground">
                      {" "}
                      · {l.ano}
                    </span>
                  ) : null}
                </span>
                <span
                  className={cn(
                    "min-w-[6ch] whitespace-nowrap text-right text-sm font-semibold tabular-nums",
                    l.percentil === null
                      ? "font-normal text-muted-foreground"
                      : "text-foreground",
                  )}
                >
                  {rotuloValor(l)}
                </span>
                {/* Trilho em largura total: população em neutro até a sua posição, você em marca. */}
                <span
                  aria-hidden="true"
                  className="relative col-span-2 mb-1 mt-2 h-1.5 bg-muted"
                >
                  {l.empate ? (
                    <>
                      {/* Empate: a faixa inteira de percentis compatíveis, sem um ponto que finja precisão. */}
                      <span
                        className="absolute inset-y-0 left-0 bg-border"
                        style={{ width: `${l.empate[0]}%` }}
                      />
                      <span
                        data-empate=""
                        className="absolute inset-y-0 min-w-[2px] bg-primary"
                        style={{
                          left: `${l.empate[0]}%`,
                          width: `${l.empate[1] - l.empate[0]}%`,
                        }}
                      />
                    </>
                  ) : l.percentil !== null ? (
                    <>
                      <span
                        className="absolute inset-y-0 left-0 bg-border"
                        style={{ width: `${Math.min(l.percentil, 100)}%` }}
                      />
                      <span
                        className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-2 ring-background"
                        style={{
                          left: `clamp(5px, ${Math.min(l.percentil, 100)}%, calc(100% - 5px))`,
                        }}
                      />
                    </>
                  ) : null}
                  {l.caudaAberta ? (
                    <span
                      className="absolute inset-y-0 right-0 w-[1%]"
                      style={HACHURA_CSS}
                    />
                  ) : null}
                  {/* P50 como tique externo, abaixo do trilho: não parece uma quebra da barra. */}
                  <span className="absolute -bottom-1 left-1/2 h-1 w-px bg-muted-foreground" />
                </span>
                {l.motivo ? (
                  <span className="col-span-2 text-xs text-muted-foreground">
                    {l.motivo}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div
        aria-hidden="true"
        className="flex justify-between text-2xs tabular-nums text-muted-foreground"
      >
        <span>P0</span>
        <span>P50</span>
        <span>P100</span>
      </div>
    </div>
  );
}

export function tabelaComparacao(
  linhas: readonly LinhaComparacao[],
): TabelaDados {
  return {
    colunas: [
      { chave: "titulo", rotulo: "Comparação" },
      { chave: "recorte", rotulo: "Recorte" },
      {
        chave: "ano",
        rotulo: "Ano",
        numerica: true,
        formatar: (v) => (v === null ? "—" : String(v)),
      },
      {
        chave: "percentil",
        rotulo: "Percentil",
        numerica: true,
        formatar: (v) =>
          typeof v === "number" ? rotuloPercentil(v) : "indisponível",
      },
      { chave: "observacao", rotulo: "Observação" },
    ],
    linhas: linhas.map((l) => ({
      titulo: l.titulo,
      recorte: l.recorte,
      ano: l.ano,
      // O valor cru: arredondar aqui e de novo na formatação faria 25,747 virar P25,8 na tabela e P25,7 no gráfico.
      percentil: l.percentil,
      observacao: observacao(l),
    })),
  };
}

/**
 * Seu percentil em todos os universos, lado a lado (para o Resumo): por recorte, o rótulo e o
 * valor na mesma linha e, abaixo, um trilho de 0 a 100 com a sua posição (marca do "você"),
 * agrupado por comparação, com o motivo quando não há resultado.
 */
export function PercentileCompare({
  linhas,
  estado,
  ...moldura
}: PercentileCompareProps) {
  const estadoFinal =
    estado ?? (linhas ? (linhas.length ? "pronto" : "vazio") : "carregando");
  return (
    <ChartFrame
      {...moldura}
      estado={estadoFinal}
      forma="barras-h"
      altura={320}
      dados={linhas ? tabelaComparacao(linhas) : undefined}
    >
      {linhas?.length ? <Lista linhas={linhas} /> : null}
    </ChartFrame>
  );
}
