/** Correções da revisão de design da fase 5: números, frases e componentes que o usuário lê. */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ResultCard } from "@/components/cards/result-card";
import type { components } from "@/lib/api/client";
import { deUf, emUf } from "@/lib/data/ufs";
import posicao from "@/lib/fixtures/posicao-perfil.json";
import { formatarPorcentagemPosicao, formatarPosicao } from "@/lib/format";
import { frasePosicao, resumoMapaUf, resumoPosicaoUfs, rotuloPosicao, type Item } from "@/lib/resumos";

vi.mock("next/navigation", () => ({ usePathname: () => "/brasil" }));
vi.mock("@/components/produto/paleta", () => ({ Paleta: () => null }));

type ResultadoCamada = components["schemas"]["ResultadoCamada"];
const camadas = posicao.camadas as ResultadoCamada[];
const irpf = camadas.find((c) => c.camada === "br_irpf")!;
const pc = camadas.find((c) => c.camada === "br_populacao_pc")!;

function com(base: Item, resultado: Partial<Item["resultado"]>): Item {
  return { ...base, resultado: { ...base.resultado, ...resultado } };
}

afterEach(cleanup);

describe("posição perto do topo (A3)", () => {
  it("99,98 nunca vira 100%: a frase diz 99,98%", () => {
    const i = com(irpf.resultados[0]!, { percentil: 99.98342879065144, faixa: null, cauda_aberta: false, cauda_inferior: false });
    const texto = frasePosicao(irpf, i, "percentil").texto;
    expect(texto).toContain("acima de 99,98% dos declarantes");
    expect(texto).not.toContain("100%");
  });

  it("formatarPorcentagemPosicao não arredonda para o máximo abaixo de 100", () => {
    expect(formatarPorcentagemPosicao(99.9758)).toBe("99,98%");
    expect(formatarPorcentagemPosicao(99.9999)).toBe("99,99%");
  });
});

describe("precisão da posição (M3)", () => {
  it("uma casa abaixo de 99, duas a partir de 99, no título e na frase", () => {
    expect(formatarPosicao(81.4712)).toBe("P81,5");
    expect(formatarPosicao(50)).toBe("P50");
    expect(formatarPosicao(99.983)).toBe("P99,98");
    expect(formatarPorcentagemPosicao(81.4712)).toBe("81,5%");
    const i = com(pc.resultados[0]!, { percentil: 81.4712, faixa: null, cauda_aberta: false, cauda_inferior: false });
    expect(rotuloPosicao(i.resultado)).toBe("P81,5");
    expect(frasePosicao(pc, i, "percentil").texto).toContain("acima de 81,5%");
  });

  it("o cartão mostra o número pronto, já arredondado, sem contar a partir de P0", () => {
    const { container } = render(<ResultCard titulo="Renda" universo="u" ano={2025} estado={{ tipo: "normal", percentil: 81.4712 }} />);
    expect(container.textContent).toContain("P81,5");
    expect(container.textContent).not.toContain("P81,47");
    expect(container.textContent).not.toMatch(/P0\b/);
  });
});

describe("nomes de UF com a preposição certa (M6)", () => {
  it("no, na, em; do, da, de", () => {
    expect(emUf("Maranhão")).toBe("no Maranhão");
    expect(emUf("Distrito Federal")).toBe("no Distrito Federal");
    expect(emUf("Bahia")).toBe("na Bahia");
    expect(emUf("São Paulo")).toBe("em São Paulo");
    expect(deUf("Rio Grande do Sul")).toBe("do Rio Grande do Sul");
    expect(deUf("Paraíba")).toBe("da Paraíba");
    expect(deUf("Pernambuco")).toBe("de Pernambuco");
  });

  it("o resumo do mapa usa a preposição de cada UF", () => {
    const r = (percentil: number) => ({ disponivel: true, percentil, faixa: null, cauda_aberta: false, cauda_inferior: false }) as Item["resultado"];
    const f = resumoPosicaoUfs({
      universo: "entre residentes",
      ano: 2025,
      avisos: [],
      itens: [
        { rotulo: "MA", nome: "Maranhão", resultado: r(93.56) },
        { rotulo: "DF", nome: "Distrito Federal", resultado: r(61.58) },
      ],
    });
    expect(f!.texto).toContain("mais alta no Maranhão (P93,6) e mais baixa no Distrito Federal (P61,6)");
    const m = resumoMapaUf(
      {
        camada: "br_populacao_pc",
        rotulo_metrica: "P50",
        ano: 2025,
        moeda: "BRL",
        itens: [
          { sigla: "BA", nome: "Bahia", valor: 1000, disponivel: true },
          { sigla: "SP", nome: "São Paulo", valor: 2000, disponivel: true },
        ],
      },
      "BA",
    );
    expect(m[1]!.texto).toMatch(/^Na Bahia, o P50/);
  });
});

describe("cabeçalho do produto (A1)", () => {
  it("sem link para a vitrine interna /_design nem item 'Início'", async () => {
    const { SiteHeader } = await import("@/components/layout/site-header");
    render(<SiteHeader />);
    expect(screen.queryByRole("link", { name: "Fundações" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Início" })).toBeNull();
    expect(document.querySelector('a[href="/_design"]')).toBeNull();
    expect(screen.getByRole("link", { name: /Calculadora social/ }).getAttribute("href")).toBe("/");
  });
});

describe("sem jargão interno no texto do usuário (M1) e ranking do Mundo com rótulo curto (M7)", () => {
  it("indisponível sem motivo não fala de API", () => {
    const i = com(pc.resultados[0]!, { disponivel: false, motivo: null });
    const texto = frasePosicao(pc, i, "percentil").texto;
    expect(texto).not.toMatch(/\bAPI\b/);
    expect(texto).toContain("o motivo não foi informado");
  });

  it("no ranking de países, a faixa não entra no nome (só o país)", async () => {
    const { mapaDoUsuario } = await import("@/lib/charts/dados");
    const fonte = { dataset_id: "WB", fonte: "Banco Mundial", url: "https://x", ano_ref: 2024, localizacao: "x" };
    const r = mapaDoUsuario({
      camada: "mundo_bem_estar",
      nivel: "pais",
      universo: "entre residentes de cada país",
      ano: 2024,
      avisos: [],
      itens: [
        {
          codigo: "AFG",
          sigla: null,
          nome: "Afeganistão",
          rotulo: "AFG",
          tem_geometria: true,
          fonte,
          resultado: { disponivel: true, percentil: null, faixa: [99, 99.9], cauda_aberta: false, cauda_inferior: false, rotulo: "acima da média do bin de P99", motivo: null, avisos: [] },
        },
      ],
    } as never);
    expect(r!.itens[0]!.nome).toBe("Afeganistão");
  });
});
