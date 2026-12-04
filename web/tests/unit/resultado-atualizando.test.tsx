/** Enquanto o pedido novo não volta, o resultado anterior (placeholder) não se passa por atual. */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AbaResumo } from "@/components/produto/aba-resumo";

const estado = vi.hoisted(() => ({ posicao: {} as Record<string, unknown> }));
vi.mock("@/lib/state/perfil-contexto", () => ({ usePosicaoDoPerfil: () => estado.posicao }));
vi.mock("nuqs", () => ({ useQueryStates: () => [{ modo: "percentil" }] }));
vi.mock("@/lib/api/hooks", () => ({ useMetadados: () => ({ data: [], isError: false }) }));
vi.mock("@/components/charts/percentile-compare", () => ({ PercentileCompare: () => null }));
vi.mock("@/components/charts/hundred-people", () => ({ HundredPeople: () => null }));

afterEach(cleanup);

function resposta(percentil: number) {
  return {
    camadas: [
      {
        camada: "br_populacao_pc",
        titulo: "Renda per capita",
        universo: "entre residentes no Brasil e na UF",
        disponivel: true,
        motivo: null,
        avisos: [],
        resultados: [
          { rotulo: "Brasil", ano: 2025, fonte: null, resultado: { disponivel: true, percentil, faixa: null, cauda_aberta: false, cauda_inferior: false, avisos: [] } },
        ],
      },
      {
        camada: "br_populacao_pessoal",
        titulo: "Renda pessoal",
        universo: "entre residentes com 14 anos ou mais",
        disponivel: true,
        motivo: null,
        avisos: [],
        resultados: [
          { rotulo: "Brasil", ano: 2025, fonte: null, resultado: { disponivel: true, percentil: 70, faixa: null, cauda_aberta: false, cauda_inferior: false, avisos: [] } },
        ],
      },
    ],
  };
}

describe("AbaResumo com o resultado anterior como placeholder", () => {
  it("marca os cartões como ocupados e esmaecidos enquanto o novo resultado carrega", () => {
    estado.posicao = { vazio: false, data: resposta(81.47), isPlaceholderData: true, isFetching: true };
    render(<AbaResumo />);
    for (const titulo of ["Sua posição principal", "Renda pessoal"]) {
      const cartao = screen.getByRole("article", { name: titulo });
      expect(cartao.getAttribute("aria-busy")).toBe("true");
      expect(cartao.className).toMatch(/\bopacity-60\b/);
    }
  });

  it("com o resultado atual, os cartões não ficam ocupados nem esmaecidos", () => {
    estado.posicao = { vazio: false, data: resposta(81.47), isPlaceholderData: false, isFetching: false };
    render(<AbaResumo />);
    for (const titulo of ["Sua posição principal", "Renda pessoal"]) {
      const cartao = screen.getByRole("article", { name: titulo });
      expect(cartao.getAttribute("aria-busy")).toBeNull();
      expect(cartao.className).not.toMatch(/\bopacity-60\b/);
    }
  });
});
