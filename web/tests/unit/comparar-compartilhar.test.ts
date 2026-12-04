import { describe, expect, it } from "vitest";

import type { components } from "@/lib/api/client";
import posicaoCauda from "@/lib/fixtures/posicao-cauda-aberta.json";
import posicao from "@/lib/fixtures/posicao-perfil.json";
import { NBSP } from "@/lib/format";
import {
  deltaPercentil,
  formatarDelta,
  linhasDosCenarios,
  resumoComparacao,
  type CamadaComResultados,
  type CenarioComResultados,
  type Item,
} from "@/lib/resumos";
import {
  carregarCenarios,
  CENARIOS_PADRAO,
  CHAVE_CENARIOS,
  descreverCenario,
  lerCenarios,
  novoIdCenario,
  perfilDoCenario,
  salvarCenarios,
  type Cenario,
} from "@/lib/state/cenarios";
import { camposIncluidos, linkCompartilhado, lerValoresDoFragmento } from "@/lib/state/compartilhar";
import { PERFIL_VAZIO, type Perfil } from "@/lib/state/perfil";

const REFERENCIA: Perfil = {
  renda_familiar_mensal: 10000,
  renda_pessoal_mensal: 6000,
  pessoas_na_familia: 3,
  idade: 35,
  sexo: "masculino",
  uf: "SP",
  escolaridade: null,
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

const camadas = posicao.camadas as unknown as CamadaComResultados[];

/** O mesmo resultado com o percentil de um item trocado. */
function comPercentil(lista: CamadaComResultados[], camada: string, indice: number, resultado: Partial<Item["resultado"]>, rotulo?: string) {
  return lista.map((c) =>
    c.camada !== camada
      ? c
      : {
          ...c,
          resultados: c.resultados.map((r, i) => (i !== indice ? r : { ...r, rotulo: rotulo ?? r.rotulo, resultado: { ...r.resultado, ...resultado } })),
        },
  );
}

describe("cenários", () => {
  it("derivam o perfil: rendas variadas em centavos, pessoas e UF do cenário, o resto do perfil", () => {
    const mais = perfilDoCenario(REFERENCIA, CENARIOS_PADRAO[0]!);
    expect(mais).toEqual({ ...REFERENCIA, renda_familiar_mensal: 13000, renda_pessoal_mensal: 7800 });
    const casal = perfilDoCenario(REFERENCIA, CENARIOS_PADRAO[1]!);
    expect(casal).toEqual({ ...REFERENCIA, pessoas_na_familia: 2 });
    const pe = perfilDoCenario({ ...REFERENCIA, renda_pessoal_mensal: 1234.57 }, { id: "x", nome: "x", variacaoRenda: -20, pessoas: null, uf: "PE" });
    expect(pe.renda_pessoal_mensal).toBe(987.66);
    expect(pe.uf).toBe("PE");
    // campo em branco segue em branco
    expect(perfilDoCenario(PERFIL_VAZIO, CENARIOS_PADRAO[0]!)).toEqual(PERFIL_VAZIO);
  });

  it("descrevem o que mudam", () => {
    expect(descreverCenario(CENARIOS_PADRAO[0]!)).toBe("renda +30%");
    expect(descreverCenario(CENARIOS_PADRAO[1]!)).toBe("renda igual · 2 pessoas na família");
    expect(descreverCenario({ id: "x", nome: "x", variacaoRenda: -20, pessoas: 1, uf: "PE" })).toBe("renda −20% · 1 pessoa na família · UF PE");
  });

  it("leitura de fora descarta o inválido e limita a 2", () => {
    expect(lerCenarios("x")).toBeNull();
    expect(
      lerCenarios([
        { id: "a", nome: "  Ok  ", variacaoRenda: 10, pessoas: null, uf: null },
        { id: "b", nome: "UF falsa", variacaoRenda: 10, pessoas: null, uf: "ZZ" },
        { id: "c", nome: "Terceiro", variacaoRenda: 0, pessoas: 4, uf: "RS" },
      ]),
    ).toEqual([{ id: "a", nome: "Ok", variacaoRenda: 10, pessoas: null, uf: null }]);
    expect(lerCenarios([{ id: "a", nome: "x", variacaoRenda: 9999, pessoas: null, uf: null }])).toEqual([]);
    expect(lerCenarios([{ id: "a", nome: "x", variacaoRenda: 0, pessoas: 0, uf: null }])).toEqual([]);
    expect(lerCenarios([{ id: "a", nome: "", variacaoRenda: 0, pessoas: null, uf: null }])).toEqual([]);
    expect(novoIdCenario([{ ...CENARIOS_PADRAO[0]!, id: "cenario-1" }])).toBe("cenario-2");
  });

  it("só vão ao sessionStorage quando mudam; corrompidos voltam ao padrão", () => {
    const s = storageFalso();
    salvarCenarios(s, CENARIOS_PADRAO);
    expect(s.dados.size).toBe(0);
    const meus: Cenario[] = [{ ...CENARIOS_PADRAO[0]!, variacaoRenda: 50 }];
    salvarCenarios(s, meus);
    expect(carregarCenarios(s)).toEqual(meus);
    salvarCenarios(s, CENARIOS_PADRAO);
    expect(s.dados.has(CHAVE_CENARIOS)).toBe(false);
    s.setItem(CHAVE_CENARIOS, "{quebrado");
    expect(carregarCenarios(s)).toEqual(CENARIOS_PADRAO);
    expect(carregarCenarios(undefined)).toEqual(CENARIOS_PADRAO);
  });
});

describe("link de compartilhamento", () => {
  const base = "https://exemplo.org/declarantes-ir?conceito=RB1";

  it("sem a caixa marcada leva só caminho e filtros", () => {
    expect(linkCompartilhado(`${base}#qualquer`, false, REFERENCIA, CENARIOS_PADRAO)).toBe(base);
    // marcada, mas sem perfil: nada a incluir
    expect(linkCompartilhado(base, true, PERFIL_VAZIO, CENARIOS_PADRAO)).toBe(base);
  });

  it("com os valores, eles vão no fragmento (nunca na query) e voltam iguais", () => {
    const link = linkCompartilhado(base, true, REFERENCIA, CENARIOS_PADRAO);
    const url = new URL(link);
    expect(url.search).toBe("?conceito=RB1");
    expect(url.hash.startsWith("#valores=")).toBe(true);
    for (const v of ["10000", "6000", "800000", "150000", "100000"]) expect(link).not.toContain(v);
    expect(lerValoresDoFragmento(url.hash)).toEqual({ perfil: REFERENCIA, cenarios: null });

    const meus: Cenario[] = [{ id: "a", nome: "Promoção à vista", variacaoRenda: 45, pessoas: null, uf: "PE" }];
    const comCenarios = new URL(linkCompartilhado(base, true, REFERENCIA, meus)).hash;
    expect(lerValoresDoFragmento(comCenarios)).toEqual({ perfil: REFERENCIA, cenarios: meus });
  });

  it("fragmento estranho ou corrompido não vira perfil", () => {
    expect(lerValoresDoFragmento("")).toBeNull();
    expect(lerValoresDoFragmento("#fonte-IBGE")).toBeNull();
    expect(lerValoresDoFragmento("#valores=%%%")).toBeNull();
    expect(lerValoresDoFragmento(`#valores=${btoa('{"p":{"idade":-4}}')}`)).toBeNull();
  });

  it("diz o que será incluído", () => {
    expect(camposIncluidos(REFERENCIA, CENARIOS_PADRAO)).toEqual([
      "renda familiar mensal",
      "renda pessoal mensal",
      "pessoas na família",
      "idade",
      "sexo",
      "UF",
      "bens e direitos",
      "investimentos",
      "dívidas",
    ]);
    expect(camposIncluidos({ ...PERFIL_VAZIO, idade: 40 }, [])).toEqual(["idade", "os cenários da aba Comparar"]);
    expect(camposIncluidos(PERFIL_VAZIO, [])).toEqual([]);
  });
});

describe("comparação de cenários", () => {
  const brasil = camadas.find((c) => c.camada === "br_populacao_pc")!.resultados[0]!;

  it("delta só no mesmo universo e ano, entre percentis pontuais da API", () => {
    expect(deltaPercentil(brasil, { ...brasil, resultado: { ...brasil.resultado, percentil: 83.5, faixa: [83.5, 83.5] } })).toEqual({
      delta: 83.5 - brasil.resultado.percentil!,
    });
    expect(deltaPercentil(brasil, { ...brasil, rotulo: "Pernambuco" })).toEqual({ motivo: "outro-universo" });
    expect(deltaPercentil(brasil, { ...brasil, ano: 2024 })).toEqual({ motivo: "outro-universo" });
    const cauda = (posicaoCauda.camadas as unknown as CamadaComResultados[]).find((c) => c.camada === "br_populacao_pc")!.resultados[0]!;
    expect(deltaPercentil(brasil, { ...cauda, rotulo: brasil.rotulo, ano: brasil.ano })).toEqual({ motivo: "sem-posicao" });
    expect(deltaPercentil(brasil, undefined)).toEqual({ motivo: "sem-posicao" });
  });

  it("formata a diferença em pontos", () => {
    expect(formatarDelta(4.631)).toBe(`+4,63${NBSP}pontos`);
    expect(formatarDelta(-1.2)).toBe(`−1,2${NBSP}ponto`);
    expect(formatarDelta(1)).toBe(`+1${NBSP}ponto`);
    expect(formatarDelta(0.001)).toBe("sem mudança");
  });

  it("linhas comparáveis deixam de fora valores de referência e itens informativos", () => {
    const linhas = linhasDosCenarios({ nome: "Eu hoje", camadas });
    expect(linhas.some((l) => l.camada.camada === "benchmarks")).toBe(false);
    expect(linhas.some((l) => l.item.rotulo.startsWith("dívidas (informativo"))).toBe(false);
    expect(linhas.filter((l) => l.camada.camada === "br_populacao_pc").map((l) => l.item.rotulo)).toEqual(["Brasil", "Pernambuco"]);
  });

  it("resumo: sobe/cai por cenário, maior mudança com universo e ano, e como ler", () => {
    const base: CenarioComResultados = { nome: "Eu hoje", camadas };
    let outras = comPercentil(camadas, "br_populacao_pc", 0, { percentil: 85.73186345096977, faixa: [85.73186345096977, 85.73186345096977] });
    outras = comPercentil(outras, "br_irpf", 0, { percentil: 30.43701537262721, faixa: [30.43701537262721, 30.43701537262721] });
    // na UF, outro universo: não entra na conta
    outras = comPercentil(outras, "br_populacao_pc", 1, { percentil: 10, faixa: [10, 10] }, "Bahia");
    const frases = resumoComparacao(base, [{ nome: "Com +30%", camadas: outras }]);
    expect(frases.map((f) => f.texto)).toEqual([
      `No cenário “Com +30%”, a sua posição sobe em 1 e cai em 1 de 15 comparações com “Eu hoje”. A maior mudança é em renda domiciliar per capita na população (Brasil, 2025): de P78,7 para P85,7 (+7${NBSP}pontos).`,
      "Cada cenário é um perfil derivado do seu, com a posição calculada sobre os mesmos dados publicados. As diferenças comparam percentis do mesmo universo e do mesmo ano; quando o recorte muda (outra UF), a posição aparece sem diferença.",
    ]);
    expect(resumoComparacao(base, [])).toEqual([]);
    const semNada = resumoComparacao(base, [{ nome: "Vazio", camadas: camadas.map((c) => ({ ...c, disponivel: false })) }]);
    expect(semNada[0]!.texto).toBe("No cenário “Vazio”, nenhuma posição pode ser comparada com “Eu hoje” no mesmo universo e ano.");
  });
});
