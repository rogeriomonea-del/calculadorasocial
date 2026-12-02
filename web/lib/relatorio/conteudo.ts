/**
 * Conteúdo do relatório em PDF, montado só com números da API (posição do perfil e release) e os
 * mesmos templates dos resumos. O PDF (lib/relatorio/pdf.ts) só diagrama este conteúdo.
 */

import type { components } from "@/lib/api/client";
import { ufPorSigla } from "@/lib/data/ufs";
import { formatarBRL, formatarInteiro } from "@/lib/format";
import { formatarValor, frasePosicao, resumoGeral, rotuloPosicao, type CamadaComResultados, type Item } from "@/lib/resumos";
import { ESCOLARIDADES, NOME_CAMPO, type Perfil } from "@/lib/state/perfil";

type S = components["schemas"];

export interface LinhaRelatorio {
  rotulo: string;
  /** "P81,47", "acima do P99", "R$ 120.000 (valor de referência)", "indisponível". */
  posicao: string;
  frase: string;
  ano: number | null;
  fonte: S["Fonte"] | null;
}

export interface CamadaRelatorio {
  titulo: string;
  universo: string;
  /** Motivo da camada sem resultado ("preencha X para ver isto"). */
  motivo: string | null;
  linhas: LinhaRelatorio[];
  avisos: string[];
}

export interface Relatorio {
  titulo: string;
  geradoEm: string;
  release: string;
  perfil: { rotulo: string; valor: string }[];
  resumo: { texto: string; avisos: string[] }[];
  camadas: CamadaRelatorio[];
  notas: string[];
}

function maiuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Aviso ou motivo da API como frase, como a tela os mostra: inicial maiúscula e ponto final. */
function frase(texto: string): string {
  const t = maiuscula(texto);
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

/** O perfil como foi informado, só os campos preenchidos. */
export function linhasDoPerfil(perfil: Perfil): { rotulo: string; valor: string }[] {
  const linhas: { rotulo: string; valor: string }[] = [];
  const add = (campo: keyof Perfil, valor: string | null) => {
    if (valor !== null) linhas.push({ rotulo: maiuscula(NOME_CAMPO[campo]), valor });
  };
  add("renda_familiar_mensal", perfil.renda_familiar_mensal === null ? null : formatarBRL(perfil.renda_familiar_mensal));
  add("renda_pessoal_mensal", perfil.renda_pessoal_mensal === null ? null : formatarBRL(perfil.renda_pessoal_mensal));
  add("pessoas_na_familia", perfil.pessoas_na_familia === null ? null : formatarInteiro(perfil.pessoas_na_familia));
  add("idade", perfil.idade === null ? null : `${perfil.idade} anos`);
  add("sexo", perfil.sexo === null ? null : maiuscula(perfil.sexo));
  add("uf", perfil.uf === null ? null : (ufPorSigla(perfil.uf)?.nome ?? perfil.uf));
  add("escolaridade", ESCOLARIDADES.find((e) => e.valor === perfil.escolaridade)?.rotulo ?? null);
  add("bens", perfil.bens === null ? null : formatarBRL(perfil.bens));
  add("dividas", perfil.dividas === null ? null : formatarBRL(perfil.dividas));
  return linhas;
}

function linha(camada: CamadaComResultados, item: Item): LinhaRelatorio {
  const r = item.resultado;
  let posicao: string;
  if (!camada.disponivel || !r.disponivel) posicao = "indisponível";
  else if (r.percentil === null && !r.cauda_aberta && !r.cauda_inferior) {
    posicao = item.valor_usado === null ? "valor de referência" : `${formatarValor(item.valor_usado, item.moeda)} (referência, não é percentil)`;
  } else posicao = rotuloPosicao(r);
  return { rotulo: item.rotulo, posicao, frase: frasePosicao(camada, item, "percentil").texto, ano: item.ano, fonte: item.fonte };
}

/** O relatório da posição do perfil em todas as camadas, na ordem dada. */
export function montarRelatorio(
  camadas: readonly CamadaComResultados[],
  perfil: Perfil,
  release: string,
  geradoEm: Date,
): Relatorio {
  return {
    titulo: "Calculadora social — sua posição nas distribuições oficiais",
    geradoEm: geradoEm.toLocaleString("pt-BR", { dateStyle: "long", timeStyle: "short", timeZone: "America/Sao_Paulo" }),
    release,
    perfil: linhasDoPerfil(perfil),
    resumo: resumoGeral(camadas, "percentil").map((f) => ({ texto: f.texto, avisos: [...new Set(f.avisos.map(frase))] })),
    camadas: camadas.map((c) => ({
      titulo: c.titulo,
      universo: c.universo,
      motivo: c.disponivel ? null : frase(c.motivo ?? "indisponível"),
      linhas: c.disponivel ? c.resultados.map((item) => linha(c, item)) : [],
      avisos: [...new Set([...c.avisos, ...c.resultados.flatMap((i) => i.resultado.avisos)].map(frase))],
    })),
    notas: [
      "Cada camada compara você com um universo diferente, no ano indicado: os percentis não se somam nem formam uma média.",
      "Valores de referência (médias e medianas publicadas) não são percentis nem posições suas.",
      "Os números vêm da API da calculadora, com a fonte de cada um (conjunto de dados, documento e localização).",
      "Este arquivo foi gerado no seu navegador; os valores do perfil não foram enviados a nenhum serviço para gerá-lo.",
    ],
  };
}
