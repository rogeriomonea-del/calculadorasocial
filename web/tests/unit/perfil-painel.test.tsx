/** Painel do perfil: só campos que mudam algum resultado e a mesma métrica de camadas no celular e no desktop. */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { PERFIL_VAZIO } from "@/lib/state/perfil";

const estado = vi.hoisted(() => ({ posicao: {} as Record<string, unknown> }));

vi.mock("@/lib/state/perfil-contexto", () => ({
  usePerfil: () => ({
    hidratado: true,
    perfil: { ...PERFIL_VAZIO, renda_familiar_mensal: 10000, pessoas_na_familia: 3, idade: 35, sexo: "masculino", uf: "SP" },
    definir: vi.fn(),
    limpar: vi.fn(),
    geracao: 0,
  }),
  usePosicaoDoPerfil: () => estado.posicao,
}));

beforeAll(() => {
  // o Slider do Radix mede o trilho; o jsdom não tem ResizeObserver
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

afterEach(cleanup);

const camadas = Array.from({ length: 9 }, (_, i) => ({ camada: `c${i}`, titulo: `C${i}`, disponivel: i < 8, motivo: i < 8 ? null : "preencha X" }));

describe("perfil", () => {
  it("o formulário não pede escolaridade (nenhuma camada a usa)", async () => {
    estado.posicao = { vazio: false, data: { camadas } };
    const { FormularioPerfil } = await import("@/components/produto/formulario-perfil");
    render(<FormularioPerfil />);
    expect(screen.queryByText("Escolaridade")).toBeNull();
    expect(screen.getByText("UF onde mora")).toBeTruthy();
  });

  it("a barra do celular conta camadas com resultado, como o painel, e não campos", async () => {
    estado.posicao = { vazio: false, data: { camadas } };
    const { PainelPerfilMovel } = await import("@/components/produto/painel-perfil");
    render(<PainelPerfilMovel />);
    expect(screen.getByText("8 de 9 camadas")).toBeTruthy();
    expect(screen.queryByText(/campos/)).toBeNull();
  });

  it("API fora: o resumo de camadas diz que está sem conexão, sem esqueleto eterno", async () => {
    estado.posicao = { vazio: false, data: undefined, error: { apiFora: true, message: "x" } };
    const { ResumoCamadas } = await import("@/components/produto/status-camadas");
    const { container } = render(<ResumoCamadas />);
    expect(container.textContent).toContain("Sem conexão com os dados agora");
  });
});
