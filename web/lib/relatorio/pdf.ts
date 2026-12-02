/**
 * Diagrama o relatório num PDF A4, no navegador (jsPDF). Este módulo só é importado quando a pessoa
 * pede o PDF (`import()` dinâmico), para não pesar o carregamento inicial.
 *
 * As fontes padrão do PDF (Helvetica) cobrem o Latin-1: acentos e "ç" passam; travessão, aspas
 * curvas e outros sinais fora dele viram equivalentes simples, e o texto segue legível e buscável.
 */

import { jsPDF } from "jspdf";

import type { Relatorio } from "./conteudo";

const TROCAS: [RegExp, string][] = [
  [/[–—−]/g, "-"],
  [/[“”„]/g, '"'],
  [/[‘’]/g, "'"],
  [/…/g, "..."],
  [/≥/g, ">="],
  [/≤/g, "<="],
  [/[   ]/g, " "],
];

/** O texto só com caracteres Latin-1 (os que a fonte padrão do PDF desenha). */
export function textoLatin1(texto: string): string {
  let t = texto;
  for (const [de, para] of TROCAS) t = t.replace(de, para);
  // eslint-disable-next-line no-control-regex
  return t.replace(/[^\x00-\xFF]/g, "?");
}

const MARGEM = 48;
const LARGURA = 595.28;
const ALTURA = 841.89;
const UTIL = LARGURA - 2 * MARGEM;

/** Texto quase preto e cinza para o papel (fundo branco): o PDF é para imprimir, não segue o tema escuro. */
const COR_TEXTO: [number, number, number] = [20, 20, 28];
const COR_SUAVE: [number, number, number] = [90, 90, 105];

export function gerarPdf(relatorio: Relatorio): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: false });
  doc.setProperties({ title: textoLatin1(relatorio.titulo), creator: "Calculadora social" });
  let y = MARGEM;

  const garantir = (altura: number) => {
    if (y + altura > ALTURA - MARGEM) {
      doc.addPage();
      y = MARGEM;
    }
  };

  const escrever = (texto: string, { tamanho = 10, negrito = false, suave = false, recuo = 0, depois = 4 } = {}) => {
    doc.setFont("helvetica", negrito ? "bold" : "normal");
    doc.setFontSize(tamanho);
    doc.setTextColor(...(suave ? COR_SUAVE : COR_TEXTO));
    const linhas = doc.splitTextToSize(textoLatin1(texto), UTIL - recuo) as string[];
    const altura = tamanho * 1.35;
    for (const l of linhas) {
      garantir(altura);
      doc.text(l, MARGEM + recuo, y + tamanho);
      y += altura;
    }
    y += depois;
  };

  escrever(relatorio.titulo, { tamanho: 16, negrito: true, depois: 2 });
  escrever(`Gerado em ${relatorio.geradoEm} · dados do release ${relatorio.release}`, { tamanho: 9, suave: true, depois: 14 });

  if (relatorio.perfil.length) {
    escrever("Seu perfil", { tamanho: 12, negrito: true });
    for (const p of relatorio.perfil) escrever(`${p.rotulo}: ${p.valor}`, { tamanho: 10, depois: 1 });
    y += 10;
  }

  escrever("Em resumo", { tamanho: 12, negrito: true });
  for (const f of relatorio.resumo) {
    escrever(f.texto, { depois: 2 });
    for (const a of f.avisos) escrever(`Aviso: ${a}`, { tamanho: 9, suave: true, recuo: 12, depois: 2 });
    y += 4;
  }
  y += 6;

  escrever("Resultados por camada", { tamanho: 12, negrito: true, depois: 6 });
  for (const c of relatorio.camadas) {
    garantir(60);
    escrever(c.titulo, { tamanho: 11, negrito: true, depois: 1 });
    escrever(`Universo: ${c.universo}`, { tamanho: 9, suave: true, depois: 4 });
    if (c.motivo) escrever(`Indisponível: ${c.motivo}`, { depois: 4 });
    for (const l of c.linhas) {
      escrever(`${l.rotulo}${l.ano ? ` (${l.ano})` : ""}: ${l.posicao}`, { negrito: true, recuo: 12, depois: 1 });
      escrever(l.frase, { recuo: 12, depois: 1 });
      if (l.fonte) {
        escrever(`Fonte: ${l.fonte.fonte} · ${l.fonte.dataset_id} · ${l.fonte.localizacao} · ${l.fonte.url}`, {
          tamanho: 8,
          suave: true,
          recuo: 12,
          depois: 5,
        });
      }
    }
    for (const a of c.avisos) escrever(`Aviso: ${a}`, { tamanho: 9, suave: true, recuo: 12, depois: 2 });
    y += 10;
  }

  escrever("Como ler", { tamanho: 12, negrito: true });
  for (const n of relatorio.notas) escrever(`- ${n}`, { tamanho: 9, suave: true, depois: 2 });
  return doc;
}

/** Gera o PDF e o oferece para download, com o nome dado. */
export function baixarPdf(relatorio: Relatorio, nome: string): void {
  gerarPdf(relatorio).save(nome);
}
