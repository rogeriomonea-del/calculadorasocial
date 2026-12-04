/**
 * Analogias do topo (P99 em diante). Cada número esperado é refeito aqui a partir da fatia acima
 * `(100 − p)/100`, com a fixture real da API (renda de R$ 300 mil por mês); o arredondamento
 * (2 algarismos significativos) é reescrito por texto, sem reaproveitar o código testado.
 */
import { describe, expect, it } from "vitest";

import type { components } from "@/lib/api/client";
import posicao from "@/lib/fixtures/posicao-perfil.json";
import {
  analogiasDoTopo,
  frasePosicao,
  fraseContagem,
  type CamadaResultado,
  type Item,
} from "@/lib/resumos";

type ResultadoCamada = components["schemas"]["ResultadoCamada"];
type Populacao = components["schemas"]["Populacao"];

function camada(id: string): ResultadoCamada {
  const c = (posicao.camadas as ResultadoCamada[]).find((x) => x.camada === id);
  if (!c) throw new Error(id);
  return c;
}

const FONTE = camada("br_irpf").resultados[0]!.fonte!;

function perfil(
  id: string,
  rotulo: string,
  ano: number,
  pos: { percentil: number } | { cauda: [number, number] },
  total: number | null,
): { c: CamadaResultado; item: Item } {
  const c = camada(id);
  const base = c.resultados[0]!;
  const resultado: Item["resultado"] =
    "percentil" in pos
      ? {
          ...base.resultado,
          percentil: pos.percentil,
          faixa: [pos.percentil, pos.percentil],
          cauda_aberta: false,
        }
      : {
          ...base.resultado,
          percentil: null,
          faixa: pos.cauda,
          cauda_aberta: true,
          rotulo: `acima de P${pos.cauda[0]}`,
        };
  const populacao: Populacao | null =
    total === null
      ? null
      : {
          total,
          unidade: "pessoas",
          fonte: FONTE,
          n_amostra: null,
          nota: null,
          abaixo: null,
        };
  return { c, item: { ...base, rotulo, ano, resultado, populacao } };
}

/** 2 algarismos significativos, inteiro, em string: independente do código testado. */
function dois(x: number, modo: "perto" | "cima" | "baixo"): number {
  const s = Number(x.toPrecision(9));
  const potencia = Math.max(1, 10 ** (Math.floor(Math.log10(s)) - 1));
  const q = s / potencia;
  return (
    (modo === "cima"
      ? Math.ceil(q)
      : modo === "baixo"
        ? Math.floor(q)
        : Math.round(q)) * potencia
  );
}
const br = (n: number) => n.toLocaleString("pt-BR");

/** As cinco frases na ordem do repertório, a partir da fatia f (ponto) ou do teto da fatia (cauda). */
function esperadas(
  G: string,
  f: number,
  aberta: boolean,
  familias = false,
): string[] {
  const morador = familias ? "domicílios" : "habitantes";
  const un = familias ? "família" : "pessoa";
  const uns = familias ? "famílias" : "pessoas";
  const m = aberta ? "cima" : "perto";
  const w = aberta ? "baixo" : "perto";
  const lim = aberta ? "no máximo" : "cerca de";
  const inf = aberta ? "pelo menos" : "cerca de";
  const cm = dois(f * 1e5, m);
  const dist =
    cm >= 100 && cm % 100 === 0
      ? `${cm / 100} ${cm === 100 ? "metro" : "metros"}`
      : `${br(cm)} centímetros`;
  return [
    `Se ${G} fossem uma cidade hipotética de 100 mil ${morador}, ${aberta ? "" : "só "}${lim} ${br(dois(f * 1e5, m))} estariam à sua frente.`,
    `Se ${G} lotassem um estádio hipotético de 70 mil lugares, quem estaria à sua frente caberia em ${lim} ${br(dois(f * 7e4, m))} cadeiras.`,
    `Se ${G} formassem uma fila de 1 quilômetro, você estaria a ${lim} ${dist} da ponta.`,
    `Entre ${G}, para cada ${un} à sua frente há ${inf} ${br(dois((1 - f) / f, w))} atrás.`,
    `Entre ${G}, seria preciso reunir ${inf} ${br(dois(1 / f, w))} ${uns} ao acaso para esperar encontrar uma à sua frente.`,
  ];
}

/** A escolha: começa em (índice da camada + faixa) e anda em círculo. */
function escolhidas(
  indiceCamada: number,
  faixa: number,
  todas: string[],
): string[] {
  return Array.from(
    { length: faixa + 1 },
    (_, i) => todas[(indiceCamada + faixa + i) % 5]!,
  );
}

const TOTAL_IRPF = 41_676_499;
const P_IRPF = 99.8076415425781;
const IRPF = " (Brasil, 2024)";

describe("analogiasDoTopo — pontos de P99 em diante", () => {
  it("P50: nenhuma analogia, e frasePosicao não ganha detalhes além da contagem", () => {
    const { c, item } = perfil(
      "br_irpf",
      "Brasil",
      2024,
      { percentil: 50 },
      TOTAL_IRPF,
    );
    expect(analogiasDoTopo(c, item)).toEqual([]);
    expect(frasePosicao(c, item, "percentil").detalhes).toEqual([
      fraseContagem(c, item),
    ]);
    expect(
      frasePosicao(c, { ...item, populacao: null }, "percentil").detalhes,
    ).toBeUndefined();
  });

  it("P98,99: abaixo do topo, nada", () => {
    const { c, item } = perfil(
      "br_irpf",
      "Brasil",
      2024,
      { percentil: 98.99 },
      TOTAL_IRPF,
    );
    expect(analogiasDoTopo(c, item)).toEqual([]);
  });

  it.each([
    ["P99,2 (top 1%)", 99.2, 0],
    ["P99,6 (top 0,5%)", 99.6, 1],
    ["P99,81 (top 0,5%)", P_IRPF, 1],
    ["P99,96 (top 0,1%)", 99.96, 2],
  ])(
    "%s: o número de analogias da faixa, cada número recalculado",
    (_nome, p, faixa) => {
      const { c, item } = perfil(
        "br_irpf",
        "Brasil",
        2024,
        { percentil: p },
        TOTAL_IRPF,
      );
      const G = `os declarantes de IRPF${IRPF}`;
      const f = (100 - p) / 100;
      const frases = analogiasDoTopo(c, item);
      expect(frases).toHaveLength(faixa + 1);
      expect(frases).toEqual(escolhidas(3, faixa, esperadas(G, f, false)));
      for (const t of frases) expect(t).not.toContain("NaN");
    },
  );

  it("P99,81 do IRPF: valores conferidos à mão", () => {
    const { c, item } = perfil(
      "br_irpf",
      "Brasil",
      2024,
      { percentil: P_IRPF },
      TOTAL_IRPF,
    );
    // f = 0,001923585 (100 mil × f = 192 → 190; 1/f = 519,9 → 520); faixa 1, camada de índice 3: (3+1) % 5 = sala, depois cidade
    expect(analogiasDoTopo(c, item)).toEqual([
      "Entre os declarantes de IRPF (Brasil, 2024), seria preciso reunir cerca de 520 pessoas ao acaso para esperar encontrar uma à sua frente.",
      "Se os declarantes de IRPF (Brasil, 2024) fossem uma cidade hipotética de 100 mil habitantes, só cerca de 190 estariam à sua frente.",
    ]);
  });

  it("com e sem o tamanho do universo as analogias são as mesmas (vêm da fatia, não do total)", () => {
    const com = perfil(
      "br_irpf",
      "Brasil",
      2024,
      { percentil: 99.96 },
      TOTAL_IRPF,
    );
    const sem = perfil("br_irpf", "Brasil", 2024, { percentil: 99.96 }, null);
    expect(analogiasDoTopo(sem.c, sem.item)).toEqual(
      analogiasDoTopo(com.c, com.item),
    );
    expect(analogiasDoTopo(sem.c, sem.item)).toHaveLength(3);
  });

  it("frasePosicao: as analogias entram em detalhes, depois da contagem", () => {
    const { c, item } = perfil(
      "br_irpf",
      "Brasil",
      2024,
      { percentil: 99.96 },
      TOTAL_IRPF,
    );
    const frase = frasePosicao(c, item, "percentil");
    expect(frase.detalhes).toEqual([
      fraseContagem(c, item),
      ...analogiasDoTopo(c, item),
    ]);
    expect(frase.detalhes).toHaveLength(4);
    const semPop = frasePosicao(c, { ...item, populacao: null }, "percentil");
    expect(semPop.detalhes).toEqual(analogiasDoTopo(c, item));
  });

  it("camadas diferentes abrem com imagens diferentes", () => {
    const a = perfil(
      "br_irpf",
      "Brasil",
      2024,
      { percentil: 99.2 },
      TOTAL_IRPF,
    );
    const b = perfil(
      "eua_patrimonio",
      "todas as famílias",
      2025,
      { percentil: 99.2 },
      134_963_690,
    );
    const c = perfil(
      "br_patrimonio_fiscal",
      "entre todos os declarantes",
      2021,
      { percentil: 99.2 },
      null,
    );
    const imagem = (t: string) =>
      /cidade/.test(t)
        ? "cidade"
        : /estádio/.test(t)
          ? "estádio"
          : /fila/.test(t)
            ? "fila"
            : /atrás/.test(t)
              ? "razão"
              : "sala";
    const abertura = [a, b, c].map((x) =>
      imagem(analogiasDoTopo(x.c, x.item)[0]!),
    );
    expect(new Set(abertura).size).toBe(3);
  });

  it("patrimônio dos EUA P99,60: universo e ano da frase principal", () => {
    const { c, item } = perfil(
      "eua_patrimonio",
      "todas as famílias",
      2025,
      { percentil: 99.596998599554 },
      134_963_690,
    );
    const f = (100 - 99.596998599554) / 100;
    expect(analogiasDoTopo(c, item)).toEqual(
      escolhidas(
        6,
        1,
        esperadas("as famílias americanas (2025)", f, false, true),
      ),
    );
  });
});

describe("analogiasDoTopo — universos de famílias (eua_*)", () => {
  it.each([99.2, 99.7, 99.95])(
    "P%s: família(s)/domicílios, nunca pessoa/habitantes",
    (p) => {
      const { c, item } = perfil(
        "eua_patrimonio",
        "todas as famílias",
        2025,
        { percentil: p },
        134_963_690,
      );
      const f = (100 - p) / 100;
      const frases = analogiasDoTopo(c, item);
      expect(frases).toEqual(
        escolhidas(
          6,
          p >= 99.9 ? 2 : p >= 99.5 ? 1 : 0,
          esperadas("as famílias americanas (2025)", f, false, true),
        ),
      );
      expect(frases.join(" ")).not.toMatch(/pessoa|habitantes/);
    },
  );

  it("as cinco frases de eua_renda, todas sem pessoa/habitantes", () => {
    const { c, item } = perfil(
      "eua_renda",
      "Estados Unidos",
      2025,
      { percentil: 99.95 },
      null,
    );
    const todas = esperadas(
      "os domicílios americanos (2025)",
      0.0005,
      false,
      true,
    );
    expect(todas.join(" ")).not.toMatch(/pessoa|habitantes/);
    expect(todas.join(" ")).toMatch(/domicílios/);
    expect(todas.join(" ")).toMatch(/famílias ao acaso/);
    const frases = analogiasDoTopo(c, item);
    expect(frases).toHaveLength(3);
    for (const x of frases) expect(todas).toContain(x);
  });
});

describe("analogiasDoTopo — cauda aberta: nunca um número exato", () => {
  it.each([
    ["[99, 100]", 99, 0],
    ["[99,5, 100]", 99.5, 1],
    ["[99,9, 100]", 99.9, 2],
  ])(
    "população, cauda %s: no máximo / pelo menos, pelo teto da fatia",
    (_n, lo, faixa) => {
      for (const total of [212_624_284.8, null]) {
        const { c, item } = perfil(
          "br_populacao_pc",
          "Brasil",
          2025,
          { cauda: [lo, 100] },
          total,
        );
        const G = "os residentes (Brasil, 2025)";
        const frases = analogiasDoTopo(c, item);
        expect(frases).toEqual(
          escolhidas(0, faixa, esperadas(G, (100 - lo) / 100, true)),
        );
        expect(frases).toHaveLength(faixa + 1);
        for (const t of frases) {
          expect(t).toMatch(/no máximo|pelo menos/);
          expect(t).not.toMatch(/cerca de|só \d/);
        }
      }
    },
  );

  it("[99, 100]: valores conferidos à mão (1% no máximo)", () => {
    const { c, item } = perfil(
      "br_populacao_pc",
      "Brasil",
      2025,
      { cauda: [99, 100] },
      212_624_284.8,
    );
    expect(analogiasDoTopo(c, item)).toEqual([
      "Se os residentes (Brasil, 2025) fossem uma cidade hipotética de 100 mil habitantes, no máximo 1.000 estariam à sua frente.",
    ]);
  });

  it("mundo [99,9, 100]: três analogias, todas limitadas", () => {
    const { c, item } = perfil(
      "mundo_bem_estar",
      "mundo",
      2024,
      { cauda: [99.9, 100] },
      8_141_808_944.99,
    );
    const frases = analogiasDoTopo(c, item);
    expect(frases).toEqual(
      escolhidas(7, 2, esperadas("as pessoas do mundo (2024)", 0.001, true)),
    );
    expect(frases).toEqual([
      "Entre as pessoas do mundo (2024), seria preciso reunir pelo menos 1.000 pessoas ao acaso para esperar encontrar uma à sua frente.",
      "Se as pessoas do mundo (2024) fossem uma cidade hipotética de 100 mil habitantes, no máximo 100 estariam à sua frente.",
      "Se as pessoas do mundo (2024) lotassem um estádio hipotético de 70 mil lugares, quem estaria à sua frente caberia em no máximo 70 cadeiras.",
    ]);
  });

  it("cauda aberta sem faixa, cauda inferior e camada sem descrição: nada", () => {
    const { c, item } = perfil(
      "br_populacao_pc",
      "Brasil",
      2025,
      { cauda: [99, 100] },
      1e6,
    );
    expect(
      analogiasDoTopo(c, {
        ...item,
        resultado: { ...item.resultado, faixa: null },
      }),
    ).toEqual([]);
    expect(
      analogiasDoTopo(c, {
        ...item,
        resultado: {
          ...item.resultado,
          cauda_aberta: false,
          cauda_inferior: true,
        },
      }),
    ).toEqual([]);
    expect(analogiasDoTopo({ ...c, camada: "inexistente" }, item)).toEqual([]);
    const baixa = perfil(
      "eua_renda",
      "Estados Unidos",
      2025,
      { cauda: [95, 100] },
      null,
    );
    expect(analogiasDoTopo(baixa.c, baixa.item)).toEqual([]);
  });
});
