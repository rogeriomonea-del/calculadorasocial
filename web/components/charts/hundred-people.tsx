"use client";

import * as React from "react";

import type { TabelaDados } from "@/lib/charts/csv";
import { pessoasAbaixo, rotuloPercentil } from "@/lib/charts/dados";
import { useCores } from "@/lib/charts/theme";
import { formatarPercentil } from "@/lib/format";

import { ChartFrame, type PropsMoldura } from "./chart-frame";
import { svgParaPng, useRegistrarExportacao } from "./exportacao";

export interface HundredPeopleProps extends PropsMoldura {
  /** Percentil do usuário (0–100); com cauda aberta, o piso da faixa (ex.: 99). */
  percentil?: number | null;
  caudaAberta?: boolean;
}

const LADO = 10;
const ALTURA = 280;

/** Uma pessoa: cabeça e ombros, dentro de uma célula de 10 × 10. */
function Pessoa({ x, y, cor }: { x: number; y: number; cor: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cx="5" cy="3.3" r="1.7" fill={cor} />
      <path
        d="M2.4 8.6 C2.4 6.4 3.6 5.5 5 5.5 C6.4 5.5 7.6 6.4 7.6 8.6 Z"
        fill={cor}
      />
    </g>
  );
}

function Pictograma({ abaixo, rotulo }: { abaixo: number; rotulo: string }) {
  const cores = useCores();
  const svg = React.useRef<SVGSVGElement>(null);
  const registrar = useRegistrarExportacao();
  React.useEffect(() => {
    if (!registrar) return;
    return registrar(() => {
      if (!svg.current) throw new Error("Pictograma ausente");
      return svgParaPng(svg.current);
    });
  }, [registrar]);

  return (
    <svg
      ref={svg}
      role="img"
      aria-label={rotulo}
      viewBox={`0 0 ${LADO * 10} ${LADO * 10}`}
      className="mx-auto block aspect-square w-full max-w-[280px]"
    >
      {Array.from({ length: 100 }, (_, i) => {
        // Da menor para a maior renda: linha a linha, de baixo para cima, da esquerda para a direita.
        const linha = 9 - Math.floor(i / 10);
        const coluna = i % 10;
        // Só "você" na cor da marca; quem ganha menos em neutro legível, quem ganha mais apagado.
        const cor =
          i === abaixo
            ? cores.usuario
            : i < abaixo
              ? cores.populacao
              : cores.populacaoFraca;
        return <Pessoa key={i} x={coluna * LADO} y={linha * LADO} cor={cor} />;
      })}
    </svg>
  );
}

/**
 * Pictograma 10 × 10: de cada 100 pessoas em ordem de renda (de baixo para cima), quantas ganham
 * menos que você, você, e quantas ganham mais. SVG próprio (não ECharts).
 */
export function HundredPeople({
  percentil,
  caudaAberta = false,
  estado,
  nota,
  ...moldura
}: HundredPeopleProps) {
  const cores = useCores();
  const estadoFinal =
    estado ??
    (percentil === undefined
      ? "carregando"
      : percentil === null
        ? "vazio"
        : "pronto");
  const abaixo = percentil == null ? 0 : pessoasAbaixo(percentil);
  const acima = 99 - abaixo;
  const posicao =
    percentil == null
      ? ""
      : caudaAberta
        ? `acima de ${formatarPercentil(percentil)}`
        : rotuloPercentil(percentil);
  const descricao = `De cada 100 pessoas, ${abaixo} ganham menos que você e ${acima} ganham mais (${posicao}).`;
  const dados: TabelaDados = {
    colunas: [
      { chave: "grupo", rotulo: "Grupo" },
      { chave: "pessoas", rotulo: "Pessoas de cada 100", numerica: true },
    ],
    linhas: [
      { grupo: "ganham menos que você", pessoas: abaixo },
      { grupo: "você", pessoas: 1 },
      { grupo: "ganham mais que você", pessoas: acima },
    ],
  };
  return (
    <ChartFrame
      {...moldura}
      estado={estadoFinal}
      forma="pictograma"
      altura={ALTURA}
      dados={dados}
      nota={
        nota ??
        (caudaAberta
          ? "Acima do último limiar publicado a fonte não detalha a distribuição: sabemos só que você está no 1% de maior renda."
          : undefined)
      }
      legenda={[
        { rotulo: `${abaixo} ganham menos`, cor: cores.populacao },
        { rotulo: "Você", cor: cores.usuario, forma: "ponto" },
        { rotulo: `${acima} ganham mais`, cor: cores.populacaoFraca },
      ]}
      textoVazio={{
        titulo: "Sem posição para mostrar",
        descricao:
          "Preencha a renda para ver onde você fica entre 100 pessoas.",
      }}
    >
      <Pictograma abaixo={abaixo} rotulo={descricao} />
    </ChartFrame>
  );
}
