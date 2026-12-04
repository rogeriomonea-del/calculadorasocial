import { describe, expect, it } from "vitest";

import {
  carregarPerfil,
  CHAVE_SESSAO,
  hashEstavel,
  lerPerfil,
  PERFIL_VAZIO,
  perfilParaApi,
  salvarPerfil,
  validarPerfil,
  type Perfil,
} from "@/lib/state/perfil";

const REFERENCIA: Perfil = {
  renda_familiar_mensal: 10000,
  renda_pessoal_mensal: 6000,
  pessoas_na_familia: 3,
  idade: 35,
  sexo: "masculino",
  uf: "SP",
  escolaridade: "superior_completo",
  bens: 800000,
  investimentos: 150000,
  dividas: 100000,
};

function storageFalso() {
  const dados = new Map<string, string>();
  return {
    dados,
    getItem: (k: string) => dados.get(k) ?? null,
    setItem: (k: string, v: string) => void dados.set(k, v),
    removeItem: (k: string) => void dados.delete(k),
  };
}

describe("perfil", () => {
  it("valida com os limites da API", () => {
    expect(validarPerfil(REFERENCIA)).toEqual({});
    expect(validarPerfil(PERFIL_VAZIO)).toEqual({});
    expect(
      validarPerfil({
        ...REFERENCIA,
        renda_familiar_mensal: 1e10 + 1,
        renda_pessoal_mensal: -1,
        pessoas_na_familia: 31,
        idade: 121,
        bens: 1e13 + 1,
        investimentos: -5,
        dividas: Number.NaN,
      }),
    ).toEqual({
      renda_familiar_mensal: "deve ser no máximo 10.000.000.000",
      renda_pessoal_mensal: "deve ser no mínimo 0",
      pessoas_na_familia: "deve ser no máximo 30",
      idade: "deve ser no máximo 120",
      bens: "deve ser no máximo 10.000.000.000.000",
      investimentos: "deve ser no mínimo 0",
      dividas: "deve ser um número",
    });
    expect(validarPerfil({ ...REFERENCIA, pessoas_na_familia: 0, idade: 2.5 })).toEqual({
      pessoas_na_familia: "deve ser no mínimo 1",
      idade: "deve ser um número inteiro",
    });
    expect(validarPerfil({ ...REFERENCIA, uf: "ZZ" })).toEqual({ uf: "UF inexistente" });
  });

  it("limites inclusivos passam", () => {
    expect(
      validarPerfil({ ...PERFIL_VAZIO, renda_familiar_mensal: 1e10, pessoas_na_familia: 30, idade: 0, bens: 1e13, investimentos: 1e13, dividas: 0 }),
    ).toEqual({});
  });

  it("para a API vão só os campos preenchidos e válidos, em ordem fixa", () => {
    expect(perfilParaApi(PERFIL_VAZIO)).toEqual({});
    expect(perfilParaApi({ ...PERFIL_VAZIO, idade: 35, uf: "SP" })).toEqual({ idade: 35, uf: "SP" });
    expect(perfilParaApi({ ...REFERENCIA, idade: 300 })).not.toHaveProperty("idade");
    expect(JSON.stringify(perfilParaApi({ ...PERFIL_VAZIO, uf: "SP", idade: 35 }))).toBe('{"idade":35,"uf":"SP"}');
  });

  it("salva e recarrega no sessionStorage; perfil vazio apaga a chave", () => {
    const s = storageFalso();
    salvarPerfil(s, REFERENCIA);
    expect(carregarPerfil(s)).toEqual(REFERENCIA);
    salvarPerfil(s, PERFIL_VAZIO);
    expect(s.dados.has(CHAVE_SESSAO)).toBe(false);
  });

  it("storage corrompido ou com tipos errados não quebra: campo ruim vira null", () => {
    const s = storageFalso();
    s.setItem(CHAVE_SESSAO, "{não é json");
    expect(carregarPerfil(s)).toEqual(PERFIL_VAZIO);
    expect(lerPerfil({ ...REFERENCIA, idade: "35", uf: "XX", sexo: "outro", bens: -5, extra: 1 })).toEqual({
      ...REFERENCIA,
      idade: null,
      uf: null,
      sexo: null,
      bens: null,
    });
    expect(carregarPerfil(undefined)).toEqual(PERFIL_VAZIO);
  });

  it("hash da chave de cache: estável, muda com o perfil e não contém os valores", () => {
    const a = hashEstavel(JSON.stringify(perfilParaApi(REFERENCIA)));
    expect(a).toBe(hashEstavel(JSON.stringify(perfilParaApi(REFERENCIA))));
    expect(a).not.toBe(hashEstavel(JSON.stringify(perfilParaApi({ ...REFERENCIA, bens: 800001 }))));
    expect(a).not.toMatch(/10000|6000|800000/);
  });
});
