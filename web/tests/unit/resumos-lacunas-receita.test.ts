/**
 * Bloco "O que este número não mostra". Fixture no formato da resposta real de
 * GET /api/v1/irpf/faixas-topo: as 3 faixas do topo têm os valores reais (44.776 / 21.076 / 46.045
 * declarantes, total 41.676.499); as 5 de baixo são valores de teste, só para completar as 8 faixas.
 * Cada número dos parágrafos é refeito aqui, sem reaproveitar o código testado.
 */
import { describe, expect, it } from "vitest";

import { blocoLacunasReceita, type FaixasTopoIrpf } from "@/lib/resumos";

const TOTAL = 41_676_499;
const SM = 1412;
// o formatador do projeto usa espaço sem quebra depois de "R$"
const nb = (t: string) => t.replaceAll("R$ ", "R$\u00a0");
const brl = (n: number) => nb(`R$ ${n.toLocaleString("pt-BR")},00`);

// [rótulo, limite inf SM, limite sup SM, declarantes, suprimido]
const BRUTO: [string, number, number | null, number, boolean][] = [
  ["Mais de 320", 320, null, 44_776, false],
  ["De 240 a 320", 240, 320, 21_076, false],
  ["De 160 a 240", 160, 240, 46_045, true],
  ["De 120 a 160", 120, 160, 52_000, false],
  ["De 80 a 120", 80, 120, 150_000, false],
  ["De 60 a 80", 60, 80, 200_000, false],
  ["De 50 a 60", 50, 60, 250_000, false],
  ["De 40 a 50", 40, 50, 400_000, false],
];

function fixture(): FaixasTopoIrpf {
  let acum = 0;
  return {
    faixas: BRUTO.map(([faixa, inf, sup, n, suprimido]) => {
      acum += n;
      return {
        faixa,
        limite_inf_sm: inf,
        limite_sup_sm: sup,
        limite_inf_brl_ano: inf * SM * 12,
        limite_sup_brl_ano: sup === null ? null : sup * SM * 12,
        declarantes: n,
        participacao: n / TOTAL,
        acumulado_desde_o_topo: acum / TOTAL,
        aberta: sup === null,
        suprimido,
        n_celulas_suprimidas: suprimido ? 3 : 0,
      };
    }),
    fonte: {
      id: "receita_gn",
      titulo: "Grandes Números do IRPF",
      url: "https://example.org",
      ano: 2024,
    },
    total_declarantes: TOTAL,
    salario_minimo: { valor: SM, fonte: "Decreto", ano: 2024 },
    lacunas: [
      { codigo: "faixa_aberta", texto: "A faixa mais alta não tem teto." },
      {
        codigo: "celulas_suprimidas",
        texto: "A Receita suprimiu 3 células desta faixa.",
      },
      { codigo: "posicao_na_faixa_nao_observada", texto: "x" },
      { codigo: "poucos_declarantes", texto: "y" },
      { codigo: "conversao_brl_inferida", texto: "z" },
    ],
  } as FaixasTopoIrpf;
}

const sem = (codigo: string): FaixasTopoIrpf => {
  const f = fixture();
  return { ...f, lacunas: f.lacunas.filter((l) => l.codigo !== codigo) };
};

describe("blocoLacunasReceita — fora do alvo", () => {
  it("renda abaixo da menor faixa devolvida: null", () => {
    expect(
      blocoLacunasReceita({
        rendaAnual: 72_000,
        faixasTopo: fixture(),
        percentilIrpf: 99.9,
      }),
    ).toBeNull();
  });
  it("percentil abaixo de 99: null", () => {
    expect(
      blocoLacunasReceita({
        rendaAnual: 3_600_000,
        faixasTopo: fixture(),
        percentilIrpf: 98,
      }),
    ).toBeNull();
    expect(
      blocoLacunasReceita({
        rendaAnual: 3_600_000,
        faixasTopo: fixture(),
        percentilIrpf: null,
      }),
    ).toBeNull();
  });
});

describe("blocoLacunasReceita — R$ 3,6 mi/ano (De 160 a 240)", () => {
  const bloco = blocoLacunasReceita({
    rendaAnual: 3_600_000,
    faixasTopo: fixture(),
    percentilIrpf: 99.93,
  })!;

  it("faixa do usuário e tabela", () => {
    expect(bloco.titulo).toBe("O que este número não mostra");
    expect(bloco.faixaDoUsuario).toEqual({
      rotulo: "De 160 a 240",
      de: 160 * SM * 12,
      ate: 240 * SM * 12,
      declarantes: 46_045,
      aberta: false,
    });
    expect(bloco.tabela).toHaveLength(8);
    expect(bloco.tabela.map((l) => l.doUsuario)).toEqual([
      false,
      false,
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(bloco.tabela[0]!.ate).toBeNull();
  });

  it("parágrafos com cada número refeito", () => {
    const de = brl(160 * SM * 12); // 2.711.040
    const ate = brl(240 * SM * 12); // 4.066.560
    const acumulado = 44_776 + 21_076 + 46_045; // 111.897
    expect(de).toBe(nb("R$ 2.711.040,00"));
    expect(ate).toBe(nb("R$ 4.066.560,00"));
    expect(bloco.paragrafos).toEqual([
      `A Receita publica esta parte da distribuição em faixas largas. A sua, de ${de} a ${ate} por ano, reúne ao menos 46.045 declarantes: são ao menos 46.045 pessoas tratadas como um bloco só.`,
      `Com ao menos 46.045 declarantes na faixa, cada um é no máximo 1/46.045 dela. A faixa inteira é 0,11% dos 41,7 milhões de declarantes; do topo até ela, há ao menos ${acumulado.toLocaleString("pt-BR")} declarantes (${((acumulado / TOTAL) * 100).toFixed(3).replace(".", ",")}% do total).`,
      "A posição dentro da faixa é interpolada, não observada: o percentil exibido (P99,93) supõe uma distribuição dentro da faixa que a fonte não publica.",
      "A Receita suprimiu 3 células desta faixa.",
      nb(
        "Os limites em reais são o salário mínimo de 2024 (R$ 1.412,00) × 12 × o limite da faixa em salários mínimos: é uma conversão nossa, não confirmada pela publicação da Receita.",
      ),
      "O número vem do que foi declarado à Receita naquele ano; o que não passa pela declaração não aparece aqui.",
    ]);
  });
});

describe("blocoLacunasReceita — R$ 6 mi/ano (faixa aberta)", () => {
  const bloco = blocoLacunasReceita({
    rendaAnual: 6_000_000,
    faixasTopo: fixture(),
    percentilIrpf: 99.97,
  })!;

  it("faixa aberta, sem teto", () => {
    expect(bloco.faixaDoUsuario).toEqual({
      rotulo: "Mais de 320",
      de: 5_422_080,
      ate: null,
      declarantes: 44_776,
      aberta: true,
    });
    expect(bloco.tabela[0]!.doUsuario).toBe(true);
  });

  it("parágrafos: sem suprimida (a faixa e as de cima não têm) e números refeitos", () => {
    expect(320 * SM * 12).toBe(5_422_080);
    expect(bloco.paragrafos[0]).toBe(
      nb(
        "A Receita publica esta parte da distribuição em faixas largas. A sua, de R$ 5.422.080,00 por ano em diante, sem teto publicado, reúne 44.776 declarantes — de quem ganha R$ 5.422.080,00 a quem ganha cem vezes isso, todos no mesmo bloco.",
      ),
    );
    expect(bloco.paragrafos[1]).toBe(
      `Com 44.776 declarantes na faixa, cada um é 1/44.776 dela. A faixa inteira é ${((44_776 / TOTAL) * 100).toFixed(3).replace(".", ",")}% dos 41,7 milhões de declarantes; do topo até ela, há 44.776 declarantes (${((44_776 / TOTAL) * 100).toFixed(3).replace(".", ",")}% do total).`,
    );
    expect(bloco.paragrafos[1]).toContain("0,107%");
    expect(bloco.paragrafos.some((p) => p.includes("suprimiu"))).toBe(false);
    expect(bloco.paragrafos).toHaveLength(5);
  });
});

describe("blocoLacunasReceita — nenhum parágrafo sem o dado que o sustenta", () => {
  const gerar = (f: FaixasTopoIrpf) =>
    blocoLacunasReceita({
      rendaAnual: 3_600_000,
      faixasTopo: f,
      percentilIrpf: 99.93,
    })!.paragrafos;

  it("sem a lacuna de posição, some a interpolação", () => {
    const p = gerar(sem("posicao_na_faixa_nao_observada"));
    expect(p.some((x) => x.includes("interpolada"))).toBe(false);
    expect(p).toHaveLength(5);
  });
  it("sem a lacuna de conversão, some a conversão", () => {
    const p = gerar(sem("conversao_brl_inferida"));
    expect(p.some((x) => x.includes("salário mínimo de 2024"))).toBe(false);
    expect(p).toHaveLength(5);
  });
  it("sem a lacuna de células suprimidas, some o texto dela", () => {
    const p = gerar(sem("celulas_suprimidas"));
    expect(p.some((x) => x.includes("suprimiu"))).toBe(false);
    expect(p).toHaveLength(5);
  });
  it("sem faixa suprimida, o texto da lacuna não entra e a contagem deixa de ser piso", () => {
    const f = fixture();
    f.faixas.forEach((x) => {
      x.suprimido = false;
      x.n_celulas_suprimidas = 0;
    });
    const p = gerar(f);
    expect(p.some((x) => x.includes("suprimiu"))).toBe(false);
    expect(p[0]).toContain("reúne 46.045 declarantes: são 46.045 pessoas");
    expect(p[1]).toContain("cada um é 1/46.045 dela");
  });
  it("suprimida só abaixo da faixa do usuário não entra", () => {
    const f = fixture();
    f.faixas.forEach((x, i) => {
      x.suprimido = i === 5;
    });
    expect(
      blocoLacunasReceita({
        rendaAnual: 6_000_000,
        faixasTopo: f,
        percentilIrpf: 99.97,
      })!.paragrafos.some((x) => x.includes("suprimiu")),
    ).toBe(false);
  });
  it("sem salário mínimo, a conversão não entra", () => {
    const p = gerar({ ...fixture(), salario_minimo: null });
    expect(p.some((x) => x.includes("salário mínimo de"))).toBe(false);
  });
  it("só restam o dado da faixa e a frase genérica quando todas as lacunas somem", () => {
    const p = gerar({ ...fixture(), lacunas: [] });
    expect(p).toHaveLength(3);
    expect(p[2]).toMatch(/^O número vem do que foi declarado/);
  });
});
