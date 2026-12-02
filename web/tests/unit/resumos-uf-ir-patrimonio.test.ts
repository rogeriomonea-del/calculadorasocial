import { describe, expect, it } from "vitest";

import type { components } from "@/lib/api/client";
import { mapaDoUsuario } from "@/lib/charts/dados";
import { CONCEITOS_IR_INFO } from "@/lib/data/conceitos-ir";
import { NBSP } from "@/lib/format";
import {
  frasePosicao,
  resumoDeclarantes,
  resumoMapaUf,
  resumoPatrimonio,
  resumoPosicaoUfs,
  type Item,
  type SerieDistribuicao,
} from "@/lib/resumos";
import { CONCEITOS_IR } from "@/lib/state/filtros";

/** Os valores levam espaço inseparável depois de "R$"; aqui, espaço comum para ler o texto esperado. */
const t = (s: string) => s.replaceAll(NBSP, " ");

type S = components["schemas"];

const FONTE: S["Fonte"] = { dataset_id: "IBGE_SIDRA_7438", ano_ref: 2025, fonte: "IBGE", url: "https://exemplo", localizacao: "t7438" };

function resultado(percentil: number | null, extra: Partial<S["Resultado"]> = {}): S["Resultado"] {
  return {
    disponivel: true,
    percentil,
    faixa: percentil === null ? null : [percentil, percentil],
    cauda_aberta: false,
    cauda_inferior: false,
    rotulo: null,
    motivo: null,
    avisos: [],
    ...extra,
  };
}

function itemUf(sigla: string, nome: string, codigo: string, r: S["Resultado"]): S["ItemMapaUsuario"] {
  return {
    rotulo: nome,
    valor_usado: 3157.83,
    resultado: r,
    fonte: FONTE,
    ano: 2025,
    moeda: "BRL",
    base_preco: "precos_medios_2025",
    conversoes: [],
    populacao: null,
    codigo,
    sigla,
    nome,
    tem_geometria: null,
  };
}

const MAPA_USUARIO: S["MapaUsuario"] = {
  camada: "br_populacao_pc",
  nivel: "uf",
  titulo: "Renda domiciliar per capita na população",
  universo: "entre residentes de cada UF",
  unidade: "R$/mês por pessoa",
  ano: 2025,
  avisos: [],
  itens: [
    itemUf("AC", "Acre", "12", resultado(91.46919)),
    itemUf("SP", "São Paulo", "35", resultado(74.73787)),
    itemUf("DF", "Distrito Federal", "53", resultado(62.5, { faixa: [60, 65] })),
    itemUf("RJ", "Rio de Janeiro", "33", resultado(null, { disponivel: false, faixa: null, motivo: "sem dados de 2025 para este recorte" })),
    itemUf("AM", "Amazonas", "13", resultado(null, { faixa: [99, 100], cauda_aberta: true })),
  ],
};

describe("mapaDoUsuario", () => {
  it("o valor de cada UF é o percentil da API; cauda aberta é o piso, indisponível fica sem dado", () => {
    const m = mapaDoUsuario(MAPA_USUARIO)!;
    expect(m.rotulo_metrica).toBe("Sua posição");
    expect(m.ano).toBe(2025);
    expect(m.itens.map((i) => [i.sigla, i.valor, i.disponivel])).toEqual([
      ["AC", 91.46919, true],
      ["SP", 74.73787, true],
      ["DF", 62.5, true],
      ["RJ", null, false],
      ["AM", 99, true],
    ]);
    expect(m.itens.find((i) => i.sigla === "RJ")!.motivo).toBe("sem dados de 2025 para este recorte");
    expect(m.itens.find((i) => i.sigla === "AM")!.nome).toBe("Amazonas (acima do último limiar)");
  });

  it("sem ano ou sem fonte não há mapa", () => {
    expect(mapaDoUsuario({ ...MAPA_USUARIO, ano: null })).toBeUndefined();
    expect(mapaDoUsuario({ ...MAPA_USUARIO, itens: MAPA_USUARIO.itens.map((i) => ({ ...i, fonte: null })) })).toBeUndefined();
  });
});

describe("resumoMapaUf (aba Por UF)", () => {
  const mapa = {
    camada: "br_populacao_pc",
    rotulo_metrica: "P50",
    ano: 2025,
    moeda: "BRL",
    itens: [
      { sigla: "AC", nome: "Acre", valor: 842, disponivel: true },
      { sigla: "SP", nome: "São Paulo", valor: 2100, disponivel: true },
      { sigla: "DF", nome: "Distrito Federal", valor: 2512, disponivel: true },
      { sigla: "RJ", nome: "Rio de Janeiro", valor: null, disponivel: false },
    ],
  };

  it("amplitude entre as UFs e a posição da UF no ranking, com ano", () => {
    expect(resumoMapaUf(mapa, "SP").map((f) => t(f.texto))).toEqual([
      "O P50 da renda domiciliar per capita vai de R$ 842 (Acre) a R$ 2.512 (Distrito Federal) por mês por pessoa entre as 3 UFs com dado (2025).",
      "Em São Paulo, o P50 é R$ 2.100 por mês por pessoa, o 2º maior entre as 3 UFs (2025).",
    ]);
  });

  it("UF sem dado não ganha frase; menos de duas UFs com dado, nenhuma frase", () => {
    expect(resumoMapaUf(mapa, "RJ")).toHaveLength(1);
    expect(resumoMapaUf({ ...mapa, itens: mapa.itens.slice(0, 1) }, "AC")).toEqual([]);
  });

  it("extremos da posição do perfil entre as UFs, com o universo", () => {
    expect(resumoPosicaoUfs(MAPA_USUARIO)!.texto).toBe(
      "Com a mesma renda, a sua posição seria mais alta em Amazonas (acima do P99) e mais baixa em Distrito Federal (P60 a P65), " +
        "sempre entre residentes de cada UF (2025): cada UF é comparada com a sua própria distribuição.",
    );
    expect(resumoPosicaoUfs({ ...MAPA_USUARIO, itens: MAPA_USUARIO.itens.slice(0, 1) })).toBeNull();
  });
});

describe("resumoDeclarantes (aba Declarantes de IR)", () => {
  const camada = {
    camada: "br_irpf",
    titulo: "Renda entre declarantes de IRPF",
    universo: "entre declarantes de IRPF no Brasil e na UF",
    disponivel: true,
    motivo: null,
    avisos: [],
  };
  const item: Item = {
    rotulo: "Brasil",
    valor_usado: 64950.74,
    resultado: resultado(49.417932),
    fonte: FONTE,
    ano: 2024,
    moeda: "BRL",
    base_preco: "corrente_2024",
    conversoes: ["renda mensal multiplicada por 12", "deflacionado de 10/2026 para a média de 2024 pelo IPCA (fator 0,9021)"],
    populacao: null,
  };
  const serie: SerieDistribuicao = {
    rotulo: "Brasil",
    moeda: "BRL",
    base_preco: "corrente_2024",
    ano: 2024,
    ultimo_percentil: 99.99,
    pontos: [
      { percentil: 50, valor: 65000 },
      { percentil: 99, valor: 1027602.9 },
      { percentil: 99.99, valor: 30453472.72 },
    ],
  };

  it("renda anual comparada, com as conversões da API, e os limiares do topo", () => {
    expect(resumoDeclarantes(camada, item, "RB4", serie).map((f) => t(f.texto))).toEqual([
      "A Receita compara renda anual: no conceito RB4, a sua renda entrou na comparação como R$ 64.951 por ano (Brasil, 2024) — " +
        "renda mensal multiplicada por 12; deflacionado de 10/2026 para a média de 2024 pelo IPCA (fator 0,9021).",
      "No conceito RB4, o limiar do P99 dos declarantes de IRPF (Brasil, 2024) é R$ 1.027.603 por ano; o do P99,99, o último publicado, é R$ 30.453.473.",
    ]);
  });

  it("sem série, só a renda anual; item indisponível, nada", () => {
    expect(resumoDeclarantes(camada, item, "RB4")).toHaveLength(1);
    const sem = { ...item, valor_usado: null, resultado: resultado(null, { disponivel: false, motivo: "preencha renda pessoal mensal para ver isto" }) };
    expect(resumoDeclarantes(camada, sem, "RB4")).toEqual([]);
  });

  it("a posição usa o template da camada (universo e ano)", () => {
    expect(frasePosicao(camada, item, "percentil").texto).toBe("Sua renda pessoal anual está acima de 49,4% dos declarantes de IRPF (Brasil, 2024).");
  });
});

describe("resumoPatrimonio (aba Patrimônio)", () => {
  it("bens e dívidas separados e o líquido; diz que não há posição de dívidas nem de líquido no Brasil", () => {
    const [valores, aviso] = resumoPatrimonio(800000, 100000);
    expect(t(valores!.texto)).toBe("Você informou R$ 800.000 em bens e R$ 100.000 em dívidas: patrimônio líquido de R$ 700.000, em valores de hoje.");
    expect(aviso!.tipo).toBe("indisponivel");
    expect(aviso!.texto).toContain("nenhuma fonte desta calculadora ordena dívidas ou patrimônio líquido");
  });

  it("só bens: sem líquido; nada informado: nenhuma frase", () => {
    expect(t(resumoPatrimonio(800000, null)[0]!.texto)).toBe("Você informou R$ 800.000 em bens, em valores de hoje.");
    expect(resumoPatrimonio(null, null)).toEqual([]);
  });
});

describe("conceitos de renda do IRPF", () => {
  it("os 11 conceitos têm a definição oficial e a explicação simples", () => {
    for (const c of CONCEITOS_IR) {
      const info = CONCEITOS_IR_INFO[c];
      expect(info.oficial.length, c).toBeGreaterThan(10);
      expect(info.simples.length, c).toBeGreaterThan(10);
    }
    expect(CONCEITOS_IR_INFO.RB4.oficial).toContain("Transferências Patrimoniais (doações e heranças)");
  });
});

describe("faixas etárias do SCF", () => {
  it("mesmos limites de faixa_scf da API e rótulo por extenso", async () => {
    const { faixaScfDaIdade, rotuloFaixa } = await import("@/lib/state/filtros");
    expect([18, 34, 35, 44, 45, 64, 65, 74, 75, 90].map(faixaScfDaIdade)).toEqual([
      "<35", "<35", "35-44", "35-44", "45-54", "55-64", "65-74", "65-74", "75+", "75+",
    ]);
    expect(["<35", "35-44", "75+", "65+"].map(rotuloFaixa)).toEqual(["menos de 35 anos", "35 a 44 anos", "75 anos ou mais", "65 anos ou mais"]);
  });
});
