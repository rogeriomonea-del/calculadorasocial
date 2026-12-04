/** O resultado novo é anunciado numa região viva sempre montada; o dado anterior (placeholder) não é. */

import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AnuncioPosicao } from "@/components/produto/status-camadas";

const estado = vi.hoisted(() => ({ posicao: {} as Record<string, unknown> }));
vi.mock("@/lib/state/perfil-contexto", () => ({ usePosicaoDoPerfil: () => estado.posicao }));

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
      { camada: "eua", titulo: "EUA", universo: "", disponivel: false, motivo: "preencha", avisos: [], resultados: [] },
    ],
  };
}

function regiao(container: HTMLElement) {
  const el = container.querySelector('[aria-live="polite"]');
  if (!el) throw new Error("sem região viva");
  return el;
}

describe("AnuncioPosicao", () => {
  it("fica montada antes do primeiro resultado e anuncia a posição principal quando ele chega", () => {
    estado.posicao = { vazio: false, data: undefined, isPlaceholderData: false };
    const { container, rerender } = render(<AnuncioPosicao />);
    expect(regiao(container).textContent).toBe("");
    estado.posicao = { vazio: false, data: resposta(81.47), isPlaceholderData: false };
    act(() => rerender(<AnuncioPosicao />));
    expect(regiao(container).textContent).toBe("Posição principal: P81,5 entre residentes no Brasil (2025). Camadas com resultado: 1 de 2.");
  });

  it("não anuncia o dado anterior enquanto o novo carrega; anuncia quando o novo chega", () => {
    estado.posicao = { vazio: false, data: resposta(81.47), isPlaceholderData: false };
    const { container, rerender } = render(<AnuncioPosicao />);
    const antes = regiao(container).textContent;
    estado.posicao = { vazio: false, data: resposta(50), isPlaceholderData: true };
    act(() => rerender(<AnuncioPosicao />));
    expect(regiao(container).textContent).toBe(antes);
    estado.posicao = { vazio: false, data: resposta(93.9), isPlaceholderData: false };
    act(() => rerender(<AnuncioPosicao />));
    expect(regiao(container).textContent).toMatch(/^Posição principal: P93,9 entre residentes no Brasil \(2025\)\./);
    expect(regiao(container).textContent).not.toMatch(/10\.?000|R\$/);
  });
});
