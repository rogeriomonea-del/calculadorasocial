import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { AgeSlider } from "@/components/ui/age-slider";
import { NumberStepper } from "@/components/ui/number-stepper";

beforeAll(() => {
  // O Slider do Radix mede o trilho; o jsdom não tem ResizeObserver.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

afterEach(cleanup);

// Achado 12 da revisão: idade e pessoas não descartam caracteres em silêncio.
describe("campos inteiros recusam caracteres em vez de descartá-los", () => {
  it('"17.5" em idade mostra erro e não vira "100+"', async () => {
    const onValorChange = vi.fn();
    render(<AgeSlider rotulo="Idade" valorPadrao={35} onValorChange={onValorChange} />);
    const campo = screen.getByRole("textbox");
    const user = userEvent.setup();
    await user.clear(campo);
    await user.type(campo, "17.5");
    await user.tab();
    expect((campo as HTMLInputElement).value).toBe("17.5");
    expect(campo.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(/só com números inteiros/)).toBeTruthy();
    expect(onValorChange).not.toHaveBeenCalled();
    // Corrigido, o erro some e o valor vale.
    await user.clear(campo);
    await user.type(campo, "17{Enter}");
    expect(campo.getAttribute("aria-invalid")).toBeNull();
    expect(onValorChange).toHaveBeenLastCalledWith(17);
  });

  it('"-3" em pessoas mostra erro e não vira 3', async () => {
    const onValorChange = vi.fn();
    render(<NumberStepper rotulo="Pessoas" valorPadrao={1} onValorChange={onValorChange} />);
    const campo = screen.getByRole("spinbutton");
    const user = userEvent.setup();
    await user.clear(campo);
    await user.type(campo, "-3{Enter}");
    expect((campo as HTMLInputElement).value).toBe("-3");
    expect(campo.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Digite um número inteiro de 1 a 20.")).toBeTruthy();
    expect(onValorChange).not.toHaveBeenCalled();
  });
});
