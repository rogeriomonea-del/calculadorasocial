import { describe, expect, it } from "vitest";

import { tabelaCurva } from "@/components/charts/distribution-curve";
import { rotuloValor, tabelaComparacao } from "@/components/charts/percentile-compare";
import { linhasComparacao, rotuloLimiar, type RespostaPosicao } from "@/lib/charts/dados";

type Resultado = RespostaPosicao["camadas"][number]["resultados"][number]["resultado"];

function resultado(parcial: Partial<Resultado>): Resultado {
  return { disponivel: true, percentil: null, faixa: null, cauda_aberta: false, cauda_inferior: false, rotulo: null, motivo: null, avisos: [], ...parcial };
}

function posicao(camada: string, r: Resultado): RespostaPosicao {
  return {
    release: "x",
    camadas: [
      {
        camada,
        titulo: camada,
        universo: "u",
        unidade: "un",
        disponivel: true,
        motivo: null,
        avisos: [],
        resultados: [{ rotulo: "Brasil", valor_usado: 1, resultado: r, fonte: null, ano: 2024, moeda: "BRL", base_preco: "x", conversoes: [], populacao: null }],
      },
    ],
  } as unknown as RespostaPosicao;
}

const linha = (camada: string, r: Partial<Resultado>) => {
  const l = linhasComparacao(posicao(camada, resultado(r)))[0];
  if (!l) throw new Error("sem linha");
  return l;
};

describe("comparação de percentis: cauda aberta, empate e arredondamento", () => {
  it("cauda aberta usa o último limiar publicado (faixa[0]), não um P99 fixo", () => {
    const eua = linha("eua_renda", { cauda_aberta: true, faixa: [95, 100], rotulo: "acima de P95" });
    expect(eua.percentil).toBe(95);
    expect(rotuloValor(eua)).toBe("acima de P95");
    const irpf = linha("br_irpf", { cauda_aberta: true, faixa: [99.99, 100] });
    expect(rotuloValor(irpf)).toBe("acima de P99,99");
  });

  it("empate (platô) vira faixa, com a observação na tabela", () => {
    const l = linha("br_populacao_pessoal", { percentil: 19, faixa: [0, 19], rotulo: "entre P0 e P19" });
    expect(l.empate).toEqual([0, 19]);
    expect(rotuloValor(l)).toBe("entre P0 e P19");
    expect(tabelaComparacao([l]).linhas[0]?.observacao).toBe("empate: P0–P19");
    // percentil pontual (faixa degenerada) não é empate
    expect(linha("eua_patrimonio", { percentil: 8.8, faixa: [8.8, 8.8] }).empate).toBeNull();
  });

  it("a tabela recebe o valor cru: 25,747 é P25,7 no gráfico e na tabela", () => {
    const l = linha("eua_renda", { percentil: 25.747, faixa: [25.747, 25.747] });
    const tabela = tabelaComparacao([l]);
    const coluna = tabela.colunas.find((c) => c.chave === "percentil");
    const valor = tabela.linhas[0]?.percentil ?? null;
    expect(coluna?.formatar?.(valor)).toBe(rotuloValor(l));
    expect(rotuloValor(l)).toBe("P25,7");
  });
});

describe("limiares do topo com duas casas", () => {
  it("P99,91…P99,99 não colapsam em P99,9", () => {
    expect([50, 99.9, 99.91, 99.99].map(rotuloLimiar)).toEqual(["P50,0", "P99,9", "P99,91", "P99,99"]);
    const tabela = tabelaCurva(
      [
        { percentil: 99.91, valor: 1 },
        { percentil: 99.92, valor: 2 },
      ],
      "BRL",
      "R$/ano",
    );
    const coluna = tabela.colunas.find((c) => c.chave === "percentil");
    expect(tabela.linhas.map((l) => coluna?.formatar?.(l.percentil ?? null))).toEqual(["P99,91", "P99,92"]);
  });
});
