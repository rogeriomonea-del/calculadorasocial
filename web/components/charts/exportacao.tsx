"use client";

import * as React from "react";

import { lerCores } from "@/lib/charts/theme";

/** Devolve a imagem do gráfico como data URL PNG. */
export type ExportadorPng = () => string | Promise<string>;

type Registrar = (exportador: ExportadorPng) => () => void;

const Contexto = React.createContext<Registrar | null>(null);

/** Provido pela ChartFrame: o gráfico de dentro registra como se exporta. */
export function ProvedorExportacao({
  registrar,
  children,
}: {
  registrar: Registrar;
  children: React.ReactNode;
}) {
  return <Contexto.Provider value={registrar}>{children}</Contexto.Provider>;
}

export function useRegistrarExportacao(): Registrar | null {
  return React.useContext(Contexto);
}

/** Rasteriza um <svg> (com cores em atributos, não em classes) num PNG 2×, com o fundo do cartão. */
export async function svgParaPng(
  svg: SVGSVGElement,
  escala = 2,
): Promise<string> {
  const { width, height } = svg.getBoundingClientRect();
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(clone)], {
      type: "image/svg+xml",
    }),
  );
  try {
    const img = new Image();
    await new Promise<void>((ok, falha) => {
      img.onload = () => ok();
      img.onerror = () => falha(new Error("Não foi possível rasterizar o SVG"));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * escala);
    canvas.height = Math.round(height * escala);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas indisponível");
    ctx.fillStyle = lerCores().superficie;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}
