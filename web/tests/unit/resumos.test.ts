import { describe, expect, it } from "vitest";

import type { components } from "@/lib/api/client";
import distribuicao from "@/lib/fixtures/distribuicao-br-populacao-pc.json";
import posicaoCauda from "@/lib/fixtures/posicao-cauda-aberta.json";
import posicao from "@/lib/fixtures/posicao-perfil.json";
import { NBSP } from "@/lib/format";
import { comDe, descreverBasePreco, fraseFalta, frasePosicao, frasesDaCamada, type CamadaResultado, type Item } from "@/lib/resumos";

type ResultadoCamada = components["schemas"]["ResultadoCamada"];

function camada(id: string, fonte: { camadas: unknown[] } = posicao): ResultadoCamada {
  const c = (fonte.camadas as ResultadoCamada[]).find((x) => x.camada === id);
  if (!c) throw new Error(id);
  return c;
}

function item(c: ResultadoCamada, rotulo: string): Item {
  const i = c.resultados.find((r) => r.rotulo === rotulo);
  if (!i) throw new Error(rotulo);
  return i;
}

/** Um item sintético a partir de um real, com o resultado trocado. */
function comResultado(base: Item, resultado: Partial<Item["resultado"]>): Item {
  return { ...base, resultado: { ...base.resultado, ...resultado } };
}

const pc = camada("br_populacao_pc");
const brasil = item(pc, "Brasil");
const serieBrasil = distribuicao.series.find((s) => s.rotulo === "Brasil")!;

describe("frasePosicao — modo percentil", () => {
  it("cita universo, recorte e ano", () => {
    expect(frasePosicao(pc, brasil, "percentil")).toEqual({
      tipo: "posicao",
      texto: "Sua renda domiciliar per capita está acima de 78,7% dos residentes (Brasil, 2025).",
      avisos: [],
    });
    expect(frasePosicao(pc, item(pc, "Pernambuco"), "percentil").texto).toBe(
      "Sua renda domiciliar per capita está acima de 87,4% dos residentes (Pernambuco, 2025).",
    );
  });

  it("uma frase por camada, com o sujeito e o grupo de cada universo", () => {
    const textos = posicao.camadas.flatMap((c) => frasesDaCamada(c as ResultadoCamada, "percentil").map((f) => f.texto));
    expect(textos).toContain("Sua renda pessoal está acima de 83,7% das pessoas de 14 anos ou mais (Brasil, 2025).");
    expect(textos).toContain("Sua renda domiciliar per capita está acima de 88,8% dos residentes (25-34 anos, feminino, Pernambuco, 2025).");
    expect(textos).toContain("Sua renda pessoal está acima de 93,2% das pessoas (25-34 anos, feminino, Pernambuco, 2025).");
    expect(textos).toContain("Sua renda pessoal anual está acima de 33,4% dos declarantes de IRPF (Brasil, 2024).");
    expect(textos).toContain("Seus bens e direitos estão acima de 61,4% dos declarantes de IRPF com bens (Brasil, 2021).");
    expect(textos).toContain("Seus bens e direitos estão acima de 74,9% de todos os declarantes de IRPF (Brasil, 2021).");
    expect(textos).toContain("A renda anual da sua família, convertida em dólares, está acima de 22,8% dos domicílios americanos (2025).");
    expect(textos).toContain("Seu patrimônio líquido, convertido em dólares, está acima de 36,4% das famílias americanas (2025).");
    expect(textos).toContain(
      "Seu patrimônio líquido, convertido em dólares, está acima de 67,5% das famílias americanas com chefe de menos de 35 anos (2025).",
    );
    expect(textos).toContain("Sua renda per capita, em dólares PPC de 2021 por dia, está acima de 80,9% das pessoas do mundo (2024).");
    expect(textos).toContain("Sua renda per capita, em dólares PPC de 2021 por dia, está acima de 13,6% dos residentes (Estados Unidos, 2024).");
  });

  it("avisos da camada e do resultado vão junto da frase", () => {
    const fiscal = camada("br_patrimonio_fiscal");
    expect(frasePosicao(fiscal, fiscal.resultados[0]!, "percentil").avisos).toEqual(fiscal.avisos);
    expect(fiscal.avisos.join(" ")).toMatch(/2021/);
  });
});

describe("frasePosicao — casos de borda", () => {
  it("cauda aberta: acima do último limiar, sem inventar posição", () => {
    const c = camada("br_populacao_pc", posicaoCauda);
    const f = frasePosicao(c, item(c, "Brasil"), "percentil");
    expect(f.tipo).toBe("cauda-aberta");
    expect(f.texto).toBe(
      "Sua renda domiciliar per capita está acima do P99 dos residentes (Brasil, 2025), o último limiar publicado; acima dele, a fonte não detalha a posição.",
    );
    expect(frasePosicao(c, item(c, "Brasil"), "cem").texto).toBe(
      "Se os residentes (Brasil, 2025) fossem 100, você estaria à frente de pelo menos 99 deles em renda domiciliar per capita; acima do P99, o último limiar publicado, a fonte não detalha a posição.",
    );
  });

  it("cauda inferior: abaixo do primeiro limiar", () => {
    const i = comResultado(brasil, { percentil: null, faixa: [0, 5], cauda_inferior: true, rotulo: "abaixo de P5" });
    expect(frasePosicao(pc, i, "percentil")).toMatchObject({
      tipo: "cauda-inferior",
      texto: "Sua renda domiciliar per capita está abaixo do P5 dos residentes (Brasil, 2025), o primeiro limiar publicado; abaixo dele, a fonte não detalha a posição.",
    });
    expect(frasePosicao(pc, i, "cem").texto).toMatch(/à frente de no máximo 5 deles/);
  });

  it("faixa (platô): vários limiares com o mesmo valor", () => {
    const i = comResultado(brasil, { percentil: 45, faixa: [40, 45], rotulo: "entre P40 e P45", avisos: ["o valor empata"] });
    expect(frasePosicao(pc, i, "percentil")).toEqual({
      tipo: "faixa",
      texto: "Sua renda domiciliar per capita está na faixa do P40 ao P45 dos residentes (Brasil, 2025): vários limiares publicados têm o mesmo valor.",
      avisos: ["o valor empata"],
    });
    expect(frasePosicao(pc, i, "cem").texto).toBe(
      "Se os residentes (Brasil, 2025) fossem 100, você estaria à frente de 40 a 45 deles em renda domiciliar per capita: vários limiares publicados têm o mesmo valor.",
    );
  });

  it("camada indisponível: o motivo da API, sem número", () => {
    const c = { ...pc, disponivel: false, motivo: "preencha renda familiar mensal e pessoas na família para ver isto", resultados: [] };
    expect(frasesDaCamada(c, "percentil")).toEqual([
      {
        tipo: "indisponivel",
        texto: "Indisponível — Renda domiciliar per capita na população: preencha renda familiar mensal e pessoas na família para ver isto.",
        avisos: [],
      },
    ]);
    const i = comResultado(brasil, { disponivel: false, percentil: null, faixa: null, motivo: "sem dados para a UF" });
    expect(frasePosicao(pc, i, "cem").texto).toBe("Indisponível — Renda domiciliar per capita na população (Brasil): sem dados para a UF.");
  });

  it("benchmark e item informativo são referência, não percentil", () => {
    const b = camada("benchmarks");
    const f = frasePosicao(b, b.resultados[0]!, "percentil");
    expect(f.tipo).toBe("referencia");
    expect(f.texto).toBe(
      `Valor de referência, não é percentil — média de rendimento total, Brasil, 31-40 anos, feminino (R$/ano por declarante) (2024): R$${NBSP}${b.resultados[0]!.valor_usado!.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}.`,
    );
    expect(frasePosicao(b, b.resultados[0]!, "cem").tipo).toBe("referencia");
    const eua = camada("eua_patrimonio");
    const informativo = comResultado(item(eua, "dívidas (informativo, sem percentil)"), { disponivel: true, rotulo: "informativo" });
    expect(frasePosicao(eua, { ...informativo, valor_usado: 36697.77, moeda: "USD", ano: 2025 }, "percentil").texto).toBe(
      `Suas dívidas, convertidas (2025): US$${NBSP}36.698 (sem posição).`,
    );
  });
});

describe("modos de exibição", () => {
  it("cem: parte inteira do percentil, nunca arredondada para cima", () => {
    expect(frasePosicao(pc, brasil, "cem").texto).toBe(
      "Se os residentes (Brasil, 2025) fossem 100, você estaria à frente de 78 deles em renda domiciliar per capita.",
    );
    const eua = camada("eua_patrimonio");
    expect(frasePosicao(eua, item(eua, "todas as famílias"), "cem").texto).toBe(
      "Se as famílias americanas (2025) fossem 100, você estaria à frente de 36 delas em patrimônio líquido.",
    );
  });

  it("acima de N pessoas: sem o tamanho do universo na resposta, indisponível com o motivo", () => {
    expect(frasePosicao(pc, brasil, "acima")).toEqual({
      tipo: "indisponivel",
      texto:
        "Acima de quantas pessoas: indisponível para os residentes (Brasil, 2025), porque a fonte desta distribuição não publica o tamanho do universo.",
      avisos: [],
    });
  });

  it("acima de N pessoas: conta com o total e o abaixo que a API devolve, e cita a nota da contagem", () => {
    const pop = {
      total: 212_624_284.8,
      unidade: "pessoas",
      fonte: brasil.fonte!,
      n_amostra: 408243,
      nota: "contagem da PNAD Contínua 2025",
      abaixo: 171_000_000,
    };
    expect(frasePosicao(pc, { ...brasil, populacao: pop }, "acima")).toEqual({
      tipo: "posicao",
      texto:
        "Você está à frente de 171 milhões de pessoas em renda domiciliar per capita, de um total de 212,6 milhões entre os residentes (Brasil, 2025).",
      avisos: ["Total de pessoas: contagem da PNAD Contínua 2025."],
      // acima: total × (100 − percentil) / 100, ao 0,1 milhão; abaixo: o `abaixo` da API
      detalhes: [
        `Cerca de ${(Math.round((pop.total * (100 - brasil.resultado.percentil!)) / 100 / 1e5) / 10).toLocaleString("pt-BR")} milhões ` +
          "dos 212,6 milhões de residentes (Brasil, 2025) têm renda domiciliar per capita maior que a sua; cerca de 171 milhões têm menor.",
      ],
    });
  });

  it("acima de N pessoas: sem percentil pontual (cauda aberta), vale a frase do percentil", () => {
    const topo = { ...brasil, resultado: { ...brasil.resultado, percentil: null, cauda_aberta: true, faixa: [99, 100] as [number, number] } };
    const pop = { total: 1000, unidade: "pessoas", fonte: brasil.fonte!, n_amostra: null, nota: null, abaixo: null };
    expect(frasePosicao(pc, { ...topo, populacao: pop }, "acima")).toEqual(frasePosicao(pc, { ...topo, populacao: pop }, "percentil"));
  });
});

describe("fraseFalta", () => {
  it("diferença até o limiar publicado, na mesma base de preço", () => {
    const p90 = serieBrasil.pontos.find((p) => p.percentil === 90)!.valor;
    const falta = p90 - brasil.valor_usado!;
    expect(falta).toBeGreaterThan(0);
    expect(fraseFalta(pc, brasil, serieBrasil, 90)).toEqual({
      tipo: "posicao",
      texto: `Para chegar ao P90 dos residentes (Brasil, 2025), faltam R$${NBSP}${falta.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} por mês por pessoa, em reais de 2025 (preços médios do ano).`,
      avisos: [],
    });
  });

  it("a base de preço vem da API: em ano antigo, reais daquele ano", () => {
    const antigo = { ...brasil, base_preco: "precos_medios_2012" };
    const serie = { ...serieBrasil, base_preco: "precos_medios_2012" };
    expect(fraseFalta(pc, antigo, serie, 90).texto).toMatch(/por mês por pessoa, em reais de 2012 \(preços médios do ano\)\.$/);
    expect(descreverBasePreco("corrente_2024")).toBe("em valores correntes de 2024");
    expect(descreverBasePreco("PPP_2021")).toBeNull();
  });

  it("já acima do alvo", () => {
    const rico = { ...brasil, valor_usado: 1e6 };
    expect(fraseFalta(pc, rico, serieBrasil, 90).texto).toBe("Sua renda domiciliar per capita já está no P90 dos residentes (Brasil, 2025) ou acima dele.");
  });

  it("alvo acima do último limiar publicado: cauda aberta, sem número", () => {
    const f = fraseFalta(pc, brasil, serieBrasil, 99.9);
    expect(f.tipo).toBe("cauda-aberta");
    expect(f.texto).toBe("O P99,9 dos residentes (Brasil, 2025) não é publicado: o último limiar publicado é o P99.");
  });

  it("não interpola: percentil fora dos pontos publicados é indisponível", () => {
    expect(fraseFalta(pc, brasil, serieBrasil, 73.5).tipo).toBe("indisponivel");
  });

  it("não mistura universos: outro recorte, ano ou base de preço é indisponível", () => {
    const outra = item(pc, "Pernambuco");
    expect(fraseFalta(pc, outra, serieBrasil, 90).tipo).toBe("indisponivel");
    expect(fraseFalta(pc, brasil, { ...serieBrasil, ano: 2024 }, 90).tipo).toBe("indisponivel");
    expect(fraseFalta(pc, brasil, { ...serieBrasil, base_preco: "corrente_2025" }, 90).tipo).toBe("indisponivel");
  });
});

describe("comDe", () => {
  it("contrai o artigo", () => {
    expect(comDe("os residentes")).toBe("dos residentes");
    expect(comDe("as famílias")).toBe("das famílias");
    expect(comDe("todos os declarantes")).toBe("de todos os declarantes");
  });
});

// o tipo exportado aceita a camada sem os resultados
const _tipo: CamadaResultado = pc;
void _tipo;
