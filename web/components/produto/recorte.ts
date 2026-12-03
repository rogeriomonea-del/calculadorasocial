/** Recortes geográficos comuns às abas (Brasil, Por UF, Declarantes de IR). */

import type { IdCamada } from "@/lib/abas";
import type { components } from "@/lib/api/client";
import type { ErroApi } from "@/lib/api/erros";
import type { CamadaComResultados, Item } from "@/lib/resumos";
import type { Filtros } from "@/lib/state/filtros";

type S = components["schemas"];

/** UFs do recorte: nenhuma (Brasil), a escolhida (ou a do perfil) ou até três para comparar. */
export function ufsDoRecorte(
  filtros: Filtros,
  ufDoPerfil: string | null,
): string[] {
  if (filtros.recorte === "uf") {
    const uf = filtros.uf ?? ufDoPerfil;
    return uf ? [uf] : [];
  }
  if (filtros.recorte === "comparar") return filtros.ufs;
  return [];
}

/** Junta as respostas (uma por UF) numa camada só: o Brasil da primeira e o item da UF de cada uma. */
export function juntarCamada(
  respostas: (S["RespostaPosicao"] | undefined)[],
  id: IdCamada,
  nomes: string[],
): CamadaComResultados | undefined {
  const camadas = respostas.map((r) => r?.camadas.find((c) => c.camada === id));
  const base = camadas[0];
  if (!base) return undefined;
  const brasil = base.resultados.find((i) => i.rotulo === "Brasil");
  const ufs = nomes
    .map((nome, i) => camadas[i]?.resultados.find((it) => it.rotulo === nome))
    .filter((x): x is Item => !!x);
  return {
    ...base,
    resultados: [brasil, ...ufs].filter((x): x is Item => !!x),
  };
}

/** Erro de uma rota de gráfico: 404 é "não há este dado" (vazio, com a frase da API); o resto é erro com tentar de novo. */
export function estadoDoErro(erro: ErroApi | null): "erro" | "vazio" | null {
  if (!erro) return null;
  return erro.status === 404 || erro.status === 422 ? "vazio" : "erro";
}
