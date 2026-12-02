import { describe, expect, it } from "vitest";

import posicao from "@/lib/fixtures/posicao-perfil.json";
import { montarRelatorio } from "@/lib/relatorio/conteudo";
import { gerarPdf, textoLatin1 } from "@/lib/relatorio/pdf";
import type { CamadaComResultados } from "@/lib/resumos";
import { PERFIL_VAZIO, type Perfil } from "@/lib/state/perfil";

const camadas = posicao.camadas as unknown as CamadaComResultados[];
const PERFIL: Perfil = { ...PERFIL_VAZIO, renda_familiar_mensal: 10000, pessoas_na_familia: 3, sexo: "feminino", uf: "PE" };

describe("relatório em PDF", () => {
  const rel = montarRelatorio(camadas, PERFIL, "2026-12-01", new Date("2026-12-02T15:00:00Z"));

  it("o conteúdo traz o perfil, o resumo e cada camada com universo, ano, fonte e avisos", () => {
    expect(rel.release).toBe("2026-12-01");
    expect(rel.perfil.map((p) => p.rotulo)).toEqual(["Renda familiar mensal", "Pessoas na família", "Sexo", "UF"]);
    expect(rel.perfil.find((p) => p.rotulo === "UF")!.valor).toBe("Pernambuco");
    expect(rel.resumo[0]!.texto).toBe("Sua renda domiciliar per capita está acima de 78,7% dos residentes (Brasil, 2025).");
    const pc = rel.camadas.find((c) => c.titulo === camadas.find((x) => x.camada === "br_populacao_pc")!.titulo)!;
    expect(pc.universo).toBe("entre residentes no Brasil e na UF");
    expect(pc.linhas[0]).toMatchObject({ rotulo: "Brasil", posicao: "P78,73", ano: 2025 });
    expect(pc.linhas[0]!.fonte?.dataset_id).toBe("IBGE_SIDRA_7438");
    // referência não é percentil
    const ref = rel.camadas.find((c) => c.linhas.some((l) => l.posicao.includes("referência")));
    expect(ref).toBeDefined();
    // aviso do dado de 2021 junto da camada de bens
    expect(rel.camadas.flatMap((c) => c.avisos)).toContain("Dado de 2021, valor fiscal declarado.");
    expect(rel.geradoEm).toMatch(/2 de dezembro de 2026/);
  });

  it("o PDF é válido, com o texto buscável", () => {
    const pdf = gerarPdf(rel).output();
    expect(pdf.startsWith("%PDF-")).toBe(true);
    expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(pdf).toContain("(Resultados por camada) Tj");
    expect(pdf).toContain("P78,73");
    expect(pdf).toContain("IBGE_SIDRA_7438");
  });

  it("texto fora do Latin-1 vira equivalente simples", () => {
    expect(textoLatin1("“São Paulo” — P99 ≥ 3 … x")).toBe('"São Paulo" - P99 >= 3 ... x');
    expect(textoLatin1("emoji 🙂")).toBe("emoji ??");
  });
});
