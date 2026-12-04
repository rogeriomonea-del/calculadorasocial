import { describe, expect, it } from "vitest";

import { ABAS } from "@/lib/abas";
import {
  anoValido,
  conversaoEua,
  FILTROS_PADRAO,
  hrefDaAba,
  lerFiltros,
  serializarFiltros,
  type Filtros,
} from "@/lib/state/filtros";

const TODOS: Filtros = {
  ano: 2024,
  recorte: "comparar",
  uf: "SP",
  ufs: ["SP", "PE", "RS"],
  unidade: "pessoal",
  conceito: "RB10",
  faixa: "35-44",
  sexo: "feminino",
  moeda: "usd-cambio",
  escala: "log",
  modo: "cem",
};

describe("filtros na URL", () => {
  it("padrões não aparecem na URL", () => {
    expect(serializarFiltros(FILTROS_PADRAO)).toBe("");
    expect(serializarFiltros({ conceito: "RB4", modo: "percentil", moeda: "usd-ppc", ufs: [] })).toBe("");
    expect(hrefDaAba("/brasil", FILTROS_PADRAO)).toBe("/brasil");
  });

  it("padrões: Brasil, per capita, RB4, US$ PPC, linear, percentil; ano e recortes demográficos vazios", () => {
    expect(FILTROS_PADRAO).toEqual({
      ano: null,
      recorte: "br",
      uf: null,
      ufs: [],
      unidade: "per-capita",
      conceito: "RB4",
      faixa: null,
      sexo: null,
      moeda: "usd-ppc",
      escala: "linear",
      modo: "percentil",
    });
  });

  it("ida e volta: serializar e ler devolve os mesmos filtros", () => {
    const qs = serializarFiltros(TODOS);
    expect(qs).toBe(
      "?ano=2024&recorte=comparar&uf=SP&ufs=SP,PE,RS&unidade=pessoal&conceito=RB10&faixa=35-44&sexo=feminino&moeda=usd-cambio&escala=log&modo=cem",
    );
    expect(lerFiltros(qs)).toEqual(TODOS);
  });

  it("só o que difere do padrão vai para a URL, preservando o caminho da aba", () => {
    expect(hrefDaAba("/declarantes-ir", { ...FILTROS_PADRAO, conceito: "RTB", ano: 2024 })).toBe(
      "/declarantes-ir?ano=2024&conceito=RTB",
    );
  });

  it("valor inválido na URL cai no padrão", () => {
    const f = lerFiltros(
      "?ano=abc&recorte=x&uf=ZZ&ufs=XX,YY&unidade=anual&conceito=RB11&faixa=<script>&sexo=outro&moeda=eur&escala=ln&modo=tudo",
    );
    expect(f).toEqual(FILTROS_PADRAO);
    expect(lerFiltros("?ano=1800").ano).toBeNull();
    expect(lerFiltros("?faixa=123456789").faixa).toBeNull();
  });

  it("UF em minúsculas é normalizada; até 3 UFs distintas, inválidas descartadas", () => {
    expect(lerFiltros("?uf=sp").uf).toBe("SP");
    expect(lerFiltros("?ufs=sp,PE,pe,XX,RS,BA").ufs).toEqual(["SP", "PE", "RS"]);
  });

  it("faixas etárias das fontes passam", () => {
    for (const faixa of ["35-44", "<35", "65+", "14-17", "75+"]) expect(lerFiltros(`?faixa=${encodeURIComponent(faixa)}`).faixa).toBe(faixa);
  });

  it("valores do perfil na URL são ignorados", () => {
    const f = lerFiltros("?renda_familiar_mensal=10000&bens=800000&idade=35&modo=cem");
    expect(f).toEqual({ ...FILTROS_PADRAO, modo: "cem" });
    expect(serializarFiltros(f)).toBe("?modo=cem");
  });

  it("conversão dos EUA: câmbio só com usd-cambio; BRL e USD PPC usam PPC", () => {
    expect(conversaoEua("usd-cambio")).toBe("cambio");
    expect(conversaoEua("usd-ppc")).toBe("ppc");
  });

  it("ano fora dos disponíveis da aba vira null (o mais recente)", () => {
    expect(anoValido(2024, [2023, 2024])).toBe(2024);
    expect(anoValido(2019, [2023, 2024])).toBeNull();
    expect(anoValido(null, [2023])).toBeNull();
  });

  it("as 12 abas, Resumo em /, caminhos únicos", () => {
    expect(ABAS.map((a) => a.titulo)).toEqual([
      "Resumo",
      "Brasil",
      "Por UF",
      "Declarantes de IR",
      "Patrimônio",
      "Investimentos",
      "Idade e perfil",
      "EUA",
      "Mundo",
      "Grandes fortunas",
      "Comparar",
      "Metodologia e fontes",
    ]);
    expect(ABAS[0]?.caminho).toBe("/");
    expect(new Set(ABAS.map((a) => a.caminho)).size).toBe(12);
  });
});
