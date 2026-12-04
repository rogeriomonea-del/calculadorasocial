/**
 * Tabela de dados de um gráfico: a mesma estrutura alimenta a tabela alternativa ("ver dados") e
 * a exportação CSV. A tabela mostra o valor formatado; o CSV leva o número cru.
 */

export type Celula = string | number | null;

export interface ColunaTabela {
  chave: string;
  rotulo: string;
  /** Formatação para a tabela na tela (o CSV ignora). */
  formatar?: (valor: Celula) => string;
  /** Alinha à direita com números tabulares. */
  numerica?: boolean;
}

export interface TabelaDados {
  colunas: readonly ColunaTabela[];
  linhas: readonly Record<string, Celula>[];
}

const SEPARADOR = ";";

function celulaCsv(valor: Celula): string {
  if (valor === null) return "";
  // Número cru em pt-BR: vírgula decimal, sem separador de milhar (abre certo no Excel/LibreOffice em pt-BR).
  const texto = typeof valor === "number" ? (Number.isFinite(valor) ? String(valor).replace(".", ",") : "") : valor;
  return /[";\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/**
 * CSV no formato que planilhas em pt-BR abrem sem assistente: separador `;`, vírgula decimal,
 * linhas terminadas em CRLF (RFC 4180). Campos com `;`, aspas ou quebra de linha vão entre aspas.
 */
export function gerarCsv(tabela: TabelaDados): string {
  const cabecalho = tabela.colunas.map((c) => celulaCsv(c.rotulo)).join(SEPARADOR);
  const corpo = tabela.linhas.map((linha) => tabela.colunas.map((c) => celulaCsv(linha[c.chave] ?? null)).join(SEPARADOR));
  return [cabecalho, ...corpo].join("\r\n") + "\r\n";
}

/** BOM UTF-8: sem ele o Excel lê acentos como Latin-1. */
export const BOM = "﻿";

/** Nome de arquivo seguro: minúsculas, sem acento, hífens. */
export function nomeArquivo(base: string, extensao: "csv" | "png"): string {
  const limpo = base
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${limpo || "grafico"}.${extensao}`;
}

/** Dispara o download de um conteúdo no navegador. */
export function baixar(conteudo: Blob | string, nome: string): void {
  const url = typeof conteudo === "string" ? conteudo : URL.createObjectURL(conteudo);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (typeof conteudo !== "string") setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function baixarCsv(tabela: TabelaDados, base: string): void {
  baixar(new Blob([BOM, gerarCsv(tabela)], { type: "text/csv;charset=utf-8" }), nomeArquivo(base, "csv"));
}
