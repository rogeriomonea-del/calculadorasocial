import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { AgeSlider } from "@/components/ui/age-slider";
import { notificar } from "@/components/ui/toast";

const { custom } = vi.hoisted(() => ({ custom: vi.fn() }));
vi.mock("sonner", () => ({ toast: { custom, dismiss: vi.fn() }, Toaster: () => null }));

beforeAll(() => {
  // O Slider do Radix mede o trilho; o jsdom não tem ResizeObserver.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

afterEach(() => {
  cleanup();
  custom.mockClear();
});

describe("AgeSlider", () => {
  it("o rótulo visível aponta para o campo numérico, que recebe o erro", () => {
    render(<AgeSlider rotulo="Idade" valorPadrao={12} erro="A partir de 14 anos." />);
    const campo = screen.getByRole("textbox");
    const rotulo = screen.getByText("Idade", { selector: "label" });
    expect(rotulo.getAttribute("for")).toBe(campo.id);
    const descritores = (campo.getAttribute("aria-describedby") ?? "").split(" ").filter(Boolean);
    const textos = descritores.map((id) => document.getElementById(id)?.textContent ?? "");
    expect(textos.join(" ")).toContain("A partir de 14 anos.");
  });
});

describe("notificar", () => {
  it("toast comum some em 5 s", () => {
    notificar({ tom: "sucesso", titulo: "Link copiado" });
    expect(custom).toHaveBeenLastCalledWith(expect.any(Function), { duration: 5000 });
  });

  it.each([
    ["erro", undefined],
    ["info", { rotulo: "Desfazer", onClick: () => undefined }],
  ] as const)("toast de %s ou com ação não some sozinho (WCAG 2.2.1)", (tom, acao) => {
    notificar({ tom, titulo: "Não foi possível calcular", acao });
    expect(custom).toHaveBeenLastCalledWith(expect.any(Function), { duration: Number.POSITIVE_INFINITY });
  });
});
