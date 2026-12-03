/**
 * Bloco "O que este número não mostra". O fixture é a resposta REAL de GET /api/v1/irpf/faixas-topo
 * (lib/fixtures/irpf-faixas-topo.json, ano-calendário 2024): 8 faixas, a mais alta (mais de 320 SM) e a
 * seguinte com células suprimidas. Cada número dos parágrafos é refeito aqui, sem reaproveitar o
 * código testado.
 */
import { describe, expect, it } from "vitest";

import real from "@/lib/fixtures/irpf-faixas-topo.json";
import { blocoLacunasReceita, type FaixasTopoIrpf } from "@/lib/resumos";

const TOTAL = 41_676_499;
const SM = 1412;
// o formatador do projeto usa espaço sem quebra depois de "R$"
const nb = (t: string) => t.replaceAll("R$ ", "R$\u00a0");
const brl = (n: number) => nb(`R$ ${n.toLocaleString("pt-BR")},00`);
// três casas, sem zero final ("0,110" vira "0,11"), como o formatador do projeto
const pct3 = (x: number) =>
  ((x / TOTAL) * 100).toFixed(3).replace(/0+$/, "").replace(".", ",");

const fixture = (): FaixasTopoIrpf =>
  structuredClone(real) as unknown as FaixasTopoIrpf;

const sem = (codigo: string): FaixasTopoIrpf => {
  const f = fixture();
  return { ...f, lacunas: f.lacunas.filter((l) => l.codigo !== codigo) };
};
const texto = (codigo: string) =>
  real.lacunas.find((l) => l.codigo === codigo)!.texto;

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
      de: 2_711_040,
      ate: 4_066_560,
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
    expect(bloco.tabela.map((l) => l.rotulo)).toEqual(
      real.faixas.map((f) => f.faixa),
    );
    expect(bloco.tabela.map((l) => l.declarantes)).toEqual([
      44_776, 21_076, 46_045, 183_592, 163_394, 408_200, 528_766, 1_220_520,
    ]);
    expect(bloco.tabela.map((l) => l.suprimido)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it("parágrafos com cada número refeito", () => {
    const de = brl(160 * SM * 12); // 2.711.040
    const ate = brl(240 * SM * 12); // 4.066.560
    const acumulado = 44_776 + 21_076 + 46_045; // 111.897
    expect(brl(160 * SM * 12)).toBe(de);
    expect(de).toBe(nb("R$ 2.711.040,00"));
    expect(ate).toBe(nb("R$ 4.066.560,00"));
    expect(bloco.paragrafos).toEqual([
      `A Receita publica esta parte da distribuição em faixas largas. A sua, de ${de} a ${ate} por ano, reúne 46.045 declarantes: são 46.045 pessoas tratadas como um bloco só.`,
      `Com 46.045 declarantes na faixa, cada um é 1/46.045 dela. A faixa inteira é ${pct3(46_045)}% dos 41,7 milhões de declarantes; do topo até ela, há ${acumulado.toLocaleString("pt-BR")} declarantes (${pct3(acumulado)}% do total).`,
      "A posição dentro da faixa é interpolada, não observada: o percentil exibido (P99,93) supõe uma distribuição dentro da faixa que a fonte não publica.",
      texto("celulas_suprimidas"),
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

  it("parágrafos: faixa suprimida (piso e no máximo), texto da lacuna e números refeitos", () => {
    expect(320 * SM * 12).toBe(5_422_080);
    expect(bloco.paragrafos[0]).toBe(
      nb(
        "A Receita publica esta parte da distribuição em faixas largas. A sua, de R$ 5.422.080,00 por ano em diante, sem teto publicado, reúne ao menos 44.776 declarantes — de quem ganha R$ 5.422.080,00 a quem ganha cem vezes isso, todos no mesmo bloco.",
      ),
    );
    expect(bloco.paragrafos[1]).toBe(
      `Com ao menos 44.776 declarantes na faixa, cada um é no máximo 1/44.776 dela. A faixa inteira é ${pct3(44_776)}% dos 41,7 milhões de declarantes; do topo até ela, há ao menos 44.776 declarantes (${pct3(44_776)}% do total).`,
    );
    expect(bloco.paragrafos[1]).toContain("0,107%");
    expect(bloco.paragrafos[3]).toBe(texto("celulas_suprimidas"));
    expect(bloco.paragrafos).toHaveLength(6);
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
    expect(p.some((x) => x === texto("celulas_suprimidas"))).toBe(false);
    expect(p).toHaveLength(5);
  });
  it("sem faixa suprimida, o texto da lacuna não entra e a contagem deixa de ser piso", () => {
    const f = fixture();
    f.faixas.forEach((x) => {
      x.suprimido = false;
      x.n_celulas_suprimidas = 0;
    });
    const p = gerar(f);
    expect(p.some((x) => x === texto("celulas_suprimidas"))).toBe(false);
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
      })!.paragrafos.some((x) => x === texto("celulas_suprimidas")),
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
