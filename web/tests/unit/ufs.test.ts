import { describe, expect, it } from "vitest";

import { filtrarUfs, normalizarBusca, PROVENIENCIA_UFS, UFS, UFS_POR_NOME, ufPorSigla } from "@/lib/data/ufs";

describe("lib/data/ufs", () => {
  it("tem as 27 UFs, com sigla e código únicos e proveniência do release", () => {
    expect(UFS).toHaveLength(27);
    expect(new Set(UFS.map((u) => u.sigla)).size).toBe(27);
    expect(new Set(UFS.map((u) => u.codigo)).size).toBe(27);
    expect(PROVENIENCIA_UFS.datasetId).toBe("IBGE_LOCALIDADES_UF");
    expect(UFS_POR_NOME[0]?.nome).toBe("Acre");
    expect(UFS_POR_NOME.at(-1)?.nome).toBe("Tocantins");
  });

  it("normaliza acento e caixa", () => {
    expect(normalizarBusca("  São Paulo ")).toBe("sao paulo");
    expect(normalizarBusca("PIAUÍ")).toBe("piaui");
  });

  it.each([
    ["sao", "SP", ["São Paulo"]],
    ["SÃO", "SP", ["São Paulo"]],
    ["sp", "SP", ["São Paulo"]],
    ["para", "PA", ["Pará", "Paraíba", "Paraná"]],
    ["goias", "GO", ["Goiás"]],
    ["grande", "RN", ["Rio Grande do Norte", "Rio Grande do Sul"]],
  ])("busca %s encontra %s primeiro", (termo, siglaPrimeira, nomesEsperados) => {
    const achadas = filtrarUfs(termo);
    expect(achadas[0]?.sigla).toBe(siglaPrimeira);
    for (const nome of nomesEsperados.slice(0, 2)) expect(achadas.map((u) => u.nome)).toContain(nome);
  });

  it("termo sem correspondência devolve lista vazia; termo vazio devolve todas", () => {
    expect(filtrarUfs("xyz")).toEqual([]);
    expect(filtrarUfs("")).toHaveLength(27);
  });

  it("encontra por sigla em qualquer caixa", () => {
    expect(ufPorSigla("df")?.nome).toBe("Distrito Federal");
  });
});
