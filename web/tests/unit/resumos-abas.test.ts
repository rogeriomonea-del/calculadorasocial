import { describe, expect, it } from "vitest";

import type { components } from "@/lib/api/client";
import posicao from "@/lib/fixtures/posicao-perfil.json";
import serie from "@/lib/fixtures/serie-br-populacao-pc.json";
import {
  dataDoRelease,
  faixasDeAnos,
  fraseSerie,
  resumoGeral,
  resumoMetodologia,
  rotuloPosicao,
  type CamadaComResultados,
  type PontoSerie,
} from "@/lib/resumos";

type ResultadoCamada = components["schemas"]["ResultadoCamada"];
const camadas = posicao.camadas as ResultadoCamada[];
const pc = camadas.find((c) => c.camada === "br_populacao_pc")!;
// A fixture JSON alarga tuplas para number[]; o formato é o da API.
const pontos = serie.pontos as unknown as PontoSerie[];

function semCamada(id: string, motivo: string): CamadaComResultados[] {
  return camadas.map((c) => (c.camada === id ? { ...c, disponivel: false, motivo, resultados: [] } : c));
}

describe("rotuloPosicao", () => {
  const base = pc.resultados[0]!.resultado;
  it("percentil, faixa e caudas sem inventar número", () => {
    expect(rotuloPosicao(base)).toBe("P78,7");
    expect(rotuloPosicao({ ...base, percentil: null, faixa: [99, 100], cauda_aberta: true })).toBe("acima do P99");
    expect(rotuloPosicao({ ...base, percentil: null, faixa: [0, 5], cauda_inferior: true })).toBe("abaixo do P5");
    expect(rotuloPosicao({ ...base, percentil: null, faixa: [10, 20] })).toBe("P10 a P20");
  });
});

describe("resumoGeral (aba Resumo)", () => {
  it("posição principal, contagem de camadas e extremos em universos diferentes", () => {
    const frases = resumoGeral(camadas, "percentil");
    expect(frases.map((f) => f.texto)).toEqual([
      "Sua renda domiciliar per capita está acima de 78,7% dos residentes (Brasil, 2025).",
      "9 de 9 camadas têm resultado com o seu perfil.",
      "A posição mais alta é P93,2 em renda entre pessoas da mesma idade, sexo e UF (renda pessoal — 25-34 anos, feminino, Pernambuco, 2025); " +
        "a mais baixa, P13,6 em bem-estar no mundo (Estados Unidos, 2024). São universos diferentes: os percentis não se somam nem formam uma média.",
    ]);
  });

  it("na aba, sem a frase principal (o cartão já a mostra): só contagem e extremos", () => {
    const frases = resumoGeral(camadas, "percentil", { comPrincipal: false });
    expect(frases.map((f) => f.texto)[0]).toBe("9 de 9 camadas têm resultado com o seu perfil.");
    expect(frases.some((f) => f.texto.startsWith("Sua renda domiciliar per capita"))).toBe(false);
  });

  it("modo cem muda só a frase principal", () => {
    expect(resumoGeral(camadas, "cem")[0]!.texto).toBe(
      "Se os residentes (Brasil, 2025) fossem 100, você estaria à frente de 78 deles em renda domiciliar per capita.",
    );
  });

  it("uma camada só com resultado: concordância no singular", () => {
    const camadas = (posicao as components["schemas"]["RespostaPosicao"]).camadas.map((c, i) => (i === 0 ? c : { ...c, disponivel: false, motivo: "preencha X para ver isto" }));
    expect(resumoGeral(camadas, "percentil")[1]!.texto).toMatch(/^1 de 9 camadas tem resultado com o seu perfil\./);
  });

  it("camada sem resultado: diz qual e o que falta, com o texto da API", () => {
    const frases = resumoGeral(semCamada("eua_renda", "preencha renda familiar mensal para ver isto"), "percentil");
    expect(frases[1]!.texto).toBe(
      "8 de 9 camadas têm resultado com o seu perfil. Sem resultado: Renda familiar nos Estados Unidos (preencha renda familiar mensal para ver isto).",
    );
  });

  it("posição principal indisponível vira frase de indisponível, com o motivo", () => {
    const frases = resumoGeral(semCamada("br_populacao_pc", "preencha pessoas na família para ver isto"), "percentil");
    expect(frases[0]).toMatchObject({
      tipo: "indisponivel",
      texto: "Indisponível — Renda domiciliar per capita na população: preencha pessoas na família para ver isto.",
    });
  });
});

describe("fraseSerie (aba Brasil)", () => {
  it("primeiro e último ano com resultado, com o mesmo poder de compra", () => {
    expect(fraseSerie(pc, pontos, "Brasil").texto).toBe(
      "Com o mesmo poder de compra, sua renda domiciliar per capita ficaria no P85,1 dos residentes (Brasil) em 2012 e no P78,7 em 2025.",
    );
    expect(fraseSerie(pc, pontos, "Pernambuco").texto).toContain("no P91,6 dos residentes (Pernambuco) em 2012 e no P87,4 em 2025.");
  });

  it("cauda aberta no ano: limite publicado, sem extrapolar", () => {
    const comCauda = pontos.map((p, i) =>
      i === 0
        ? { ...p, itens: p.itens.map((it) => ({ ...it, resultado: { ...it.resultado, percentil: null, faixa: [99, 100] as [number, number], cauda_aberta: true } })) }
        : p,
    );
    expect(fraseSerie(pc, comCauda, "Brasil").texto).toContain("ficaria acima do P99 dos residentes (Brasil) em 2012 e no P78,7 em 2025.");
  });

  it("menos de dois anos com resultado: indisponível", () => {
    expect(fraseSerie(pc, pontos.slice(0, 1), "Brasil").tipo).toBe("indisponivel");
    expect(fraseSerie(pc, pontos, "Bahia").tipo).toBe("indisponivel");
  });
});

describe("resumoMetodologia", () => {
  it("versão, data, conjuntos de dados e documentos distintos", () => {
    const doc = (url: string) => ({ orgao: "IBGE", documento: null, url, baixado_em: null, sha256: null });
    const frase = resumoMetodologia({ versao: "2026-12-01", gerado_em: "2026-12-02T07:02:07+00:00" }, [
      { dataset_id: "A", anos: [2012, 2025], documentos: [doc("u1")] },
      { dataset_id: "B", anos: [2024], documentos: [doc("u1")] },
      { dataset_id: "C", anos: [2021], documentos: [doc("u2")] },
    ]);
    expect(frase.texto).toBe(
      "Os números desta calculadora vêm do release 2026-12-01, gerado em 02/12/2026: 3 conjuntos de dados tirados de 2 documentos originais, com anos de referência de 2012 a 2025.",
    );
  });

  it("data sem fuso: como a API a escreve", () => {
    expect(dataDoRelease("2026-01-31T23:59:59-03:00")).toBe("31/01/2026");
  });
});

describe("faixasDeAnos", () => {
  it("agrupa só anos seguidos, sem inventar os que faltam", () => {
    expect(faixasDeAnos([2014, 2012, 2013, 2019, 2021, 2022])).toBe("2012–2014, 2019, 2021–2022");
    expect(faixasDeAnos([2025])).toBe("2025");
    expect(faixasDeAnos([])).toBe("");
  });
});
