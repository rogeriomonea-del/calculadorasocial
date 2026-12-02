import { describe, expect, it } from "vitest";

import type { components } from "@/lib/api/client";
import { classesComLimites, mapaDoUsuario, marcarForaDoMapa, type RespostaMapa } from "@/lib/charts/dados";
import { NBSP } from "@/lib/format";
import {
  conversaoDolar,
  partesRotuloCondicional,
  resumoCicloDeVida,
  resumoConversaoEua,
  resumoConversaoMundo,
  resumoFaixasPaises,
  resumoMapaMundo,
  type Item,
} from "@/lib/resumos";
import { FAIXAS_PNADC, idadeDaFaixaPnadc } from "@/lib/state/filtros";

const t = (s: string) => s.replaceAll(NBSP, " ");

type S = components["schemas"];

const FONTE: S["Fonte"] = { dataset_id: "X", ano_ref: 2025, fonte: "IBGE", url: "https://exemplo", localizacao: "l" };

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

function item(rotulo: string, r: S["Resultado"], extra: Partial<Item> = {}): Item {
  return { rotulo, valor_usado: 6000, resultado: r, fonte: FONTE, ano: 2025, moeda: "BRL", base_preco: "b", conversoes: [], populacao: null, ...extra };
}

describe("idadeDaFaixaPnadc", () => {
  it("é o início de cada faixa, e a API a põe de volta na mesma faixa", () => {
    expect(FAIXAS_PNADC.map(idadeDaFaixaPnadc)).toEqual([14, 18, 25, 35, 45, 55, 65]);
  });
});

describe("resumoCicloDeVida (aba Idade e perfil)", () => {
  const itens = [
    item("renda pessoal — 14-17 anos, masculino, São Paulo", resultado(96.1)),
    item("renda pessoal — 35-44 anos, masculino, São Paulo", resultado(74.848)),
    item("renda pessoal — 65+ anos, masculino, São Paulo", resultado(80.2)),
    item("renda pessoal — 18-24 anos, masculino, São Paulo", resultado(null, { disponivel: false, motivo: "combinação sem dados na fonte" })),
    undefined,
  ];

  it("cita a faixa mais alta e a mais baixa, com o recorte e o ano", () => {
    expect(resumoCicloDeVida(itens)!.texto).toBe(
      "Com a mesma renda pessoal, a sua posição seria mais alta na faixa de 14 a 17 anos (P96,1) e mais baixa na de 35 a 44 anos (P74,85) " +
        "(masculino, São Paulo, 2025): cada faixa etária é comparada só com a própria distribuição.",
    );
  });

  it("com menos de duas faixas com posição não há frase", () => {
    expect(resumoCicloDeVida([itens[0], itens[3]])).toBeNull();
  });

  it("lê o rótulo da API", () => {
    expect(partesRotuloCondicional("renda domiciliar per capita — 0-17 anos, feminino, Roraima")).toEqual({
      medida: "renda domiciliar per capita",
      faixa: "0-17",
      resto: "feminino, Roraima",
    });
    expect(partesRotuloCondicional("Brasil")).toBeNull();
  });
});

describe("resumoConversaoEua (aba EUA)", () => {
  const ppc = item("Estados Unidos", resultado(25.747), {
    valor_usado: 44037.33,
    moeda: "USD",
    conversoes: ["renda mensal multiplicada por 12", "convertido em US$ pela PPC de consumo privado de 2025 (2,5815 R$ por US$ internacional)"],
  });
  const cambio = item("Estados Unidos", resultado(10.292), {
    valor_usado: 20353.04,
    moeda: "USD",
    conversoes: ["renda mensal multiplicada por 12", "convertido em US$ pela PTAX média de 2025 (5,5855 R$ por US$)"],
  });

  it("os dois equivalentes em dólares, com a posição e o fator que a API usou", () => {
    const [a, b] = resumoConversaoEua("renda", "por ano", ppc, cambio);
    expect(t(a!.texto)).toBe(
      "Em dólares, a sua renda vale: pela PPC, US$ 44.037 por ano (P25,75) — convertido em US$ pela PPC de consumo privado de 2025 (2,5815 R$ por US$ internacional); " +
        "pelo câmbio, US$ 20.353 por ano (P10,29) — convertido em US$ pela PTAX média de 2025 (5,5855 R$ por US$).",
    );
    expect(b!.texto).toMatch(/^Pela PPC, os mesmos reais valem mais dólares/);
  });

  it("o sentido da explicação segue os valores da API", () => {
    const [, b] = resumoConversaoEua("renda", "por ano", { ...ppc, valor_usado: 100 }, { ...cambio, valor_usado: 200 });
    expect(b!.texto).toMatch(/^Pelo câmbio, os mesmos reais valem mais dólares/);
  });

  it("sem uma das conversões não há comparação", () => {
    expect(resumoConversaoEua("renda", "por ano", ppc, undefined)).toEqual([]);
    expect(resumoConversaoEua("renda", "por ano", ppc, { ...cambio, resultado: resultado(null, { disponivel: false }) })).toEqual([]);
  });

  it("acha a conversão para dólar entre as conversões", () => {
    expect(conversaoDolar(cambio)).toBe("convertido em US$ pela PTAX média de 2025 (5,5855 R$ por US$)");
    expect(conversaoDolar({ conversoes: [] })).toBeNull();
  });
});

describe("aba Mundo", () => {
  it("resumoConversaoMundo: o valor em dólares que a API usou, com a unidade e os passos da conversão", () => {
    const mundo = item("mundo", resultado(82.756), {
      valor_usado: 33.82725107224548,
      moeda: "USD_PPP2021",
      ano: 2024,
      conversoes: [
        "renda familiar dividida por 3 pessoas",
        "deflacionado de 10/2026 para a média de 2021 pelo IPCA (fator 0,7562)",
        "convertido em US$ PPC de 2021 por dia: vezes 12, dividido por 365 e pela PPC de 2021 do Brasil (2,4499 R$ por US$ PPC)",
      ],
    });
    expect(t(resumoConversaoMundo(mundo)!.texto)).toBe(
      "Em dólares, a sua renda per capita entra como US$ 33,83 (PPC de 2021) por dia por pessoa: renda familiar dividida por 3 pessoas; " +
        "deflacionado de 10/2026 para a média de 2021 pelo IPCA (fator 0,7562); " +
        "convertido em US$ PPC de 2021 por dia: vezes 12, dividido por 365 e pela PPC de 2021 do Brasil (2,4499 R$ por US$ PPC).",
    );
    expect(resumoConversaoMundo(undefined)).toBeNull();
    expect(resumoConversaoMundo({ ...mundo, resultado: resultado(null, { disponivel: false }) })).toBeNull();
  });

  const mapa = {
    rotulo_metrica: "média do bin nacional que cruza P50",
    unidade: "US$ PPC 2021/dia por pessoa",
    ano: 2024,
    moeda: "USD_PPP2021",
    itens: [
      { codigo: "BDI", nome: "Burundi", valor: 1.234, disponivel: true },
      { codigo: "LUX", nome: null, valor: 98.1, disponivel: true },
      { codigo: "BRA", nome: "Brazil", valor: 12.34, disponivel: true },
      { codigo: "XXX", nome: "Sem dado", valor: null, disponivel: false },
    ],
  };

  it("resumoMapaMundo: extremos e o Brasil, com os nomes como a API entrega", () => {
    expect(resumoMapaMundo(mapa, "BRA").map((f) => t(f.texto))).toEqual([
      "A renda diária equivalente (média do bin nacional que cruza P50) vai de US$ 1,23 (PPC de 2021) em Burundi a US$ 98,10 (PPC de 2021) em LUX, por dia por pessoa, entre os 3 países com dado (2024).",
      "Brazil: US$ 12,34 (PPC de 2021) por dia por pessoa, a 2ª maior entre os 3 países (2024).",
    ]);
  });

  it("resumoFaixasPaises conta as faixas da API", () => {
    const faixa = (de: number, ate: number, rotulo: string) => ({ resultado: resultado(null, { faixa: [de, ate], rotulo }) });
    const f = resumoFaixasPaises({
      universo: "entre residentes de cada país",
      ano: 2024,
      avisos: ["aviso da API"],
      itens: [
        faixa(99, 100, "acima da média do bin de P99"),
        faixa(99, 100, "acima da média do bin de P99"),
        faixa(50, 75, "entre as médias dos bins de P50 e P75"),
        faixa(10, 25, "entre as médias dos bins de P10 e P25"),
        { resultado: resultado(null, { disponivel: false, motivo: "sem dado" }) },
      ],
    })!;
    expect(f.texto).toBe(
      "Com a mesma renda per capita, você estaria na metade de cima em 3 dos 4 países com resultado; em 2 deles, acima da média do bin de P99 (2024): cada país é comparado só com a própria distribuição.",
    );
    expect(f.avisos).toEqual(["aviso da API"]);
  });

  const mapaUsuario: S["MapaUsuario"] = {
    camada: "mundo_bem_estar",
    nivel: "pais",
    titulo: "Bem-estar no mundo",
    universo: "entre residentes de cada país",
    unidade: "US$ PPC 2021/dia por pessoa",
    ano: 2024,
    avisos: [],
    itens: [
      {
        ...item("Brazil", resultado(null, { faixa: [75, 90], rotulo: "entre as médias dos bins de P75 e P90" })),
        codigo: "BRA",
        sigla: null,
        nome: "Brazil",
        tem_geometria: true,
      },
      {
        ...item("ABW", resultado(null, { disponivel: false, motivo: "sem dado" })),
        codigo: "ABW",
        sigla: null,
        nome: null,
        tem_geometria: false,
      },
    ],
  };

  it("mapaDoUsuario: nos países, o valor é o piso da faixa e o rótulo da API vai no nome", () => {
    const m = mapaDoUsuario(mapaUsuario)!;
    expect(m.rotulo_metrica).toBe("Sua posição (piso da faixa)");
    expect(m.itens.map((i) => [i.codigo, i.valor, i.nome])).toEqual([
      ["BRA", 75, "Brazil (entre as médias dos bins de P75 e P90)"],
      ["ABW", null, "ABW"],
    ]);
  });

  it("marcarForaDoMapa: país sem geometria segue no ranking com a marca", () => {
    const m = marcarForaDoMapa(mapaDoUsuario(mapaUsuario) as RespostaMapa);
    expect(m.itens.map((i) => i.nome)).toEqual(["Brazil (entre as médias dos bins de P75 e P90)", "ABW (fora do mapa)"]);
  });

  it("classesComLimites: as classes seguem os limites dados", () => {
    const c = classesComLimites([25, 10, 50, 75, 90, 99]);
    expect(c.limites).toEqual([10, 25, 50, 75, 90, 99]);
    expect([0, 10, 24, 25, 50, 75, 90, 99].map(c.classe)).toEqual([0, 1, 1, 2, 3, 4, 5, 6]);
  });
});
