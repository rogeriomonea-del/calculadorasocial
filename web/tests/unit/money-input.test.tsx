import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MoneyInput } from "@/components/ui/money-input";
import { lerMoedaColada, mascararMoedaDigitada, textoDeValor } from "@/lib/format/mascara-moeda";

afterEach(cleanup);

describe("mascararMoedaDigitada", () => {
  it.each([
    ["1234567", "1.234.567", 1234567],
    ["1.2345", "12.345", 12345],
    ["1234,5", "1.234,5", 1234.5],
    ["1234,", "1.234,", 1234],
    [",5", "0,5", 0.5],
    ["0001", "1", 1],
    ["", "", null],
  ])("%s → %s", (entrada, texto, valor) => {
    expect(mascararMoedaDigitada(entrada)).toEqual({ texto, valor });
  });

  it.each(["12a", "1,2,3", "1,234", "12345678901234"])("ignora a tecla em %s", (entrada) => {
    expect(mascararMoedaDigitada(entrada)).toBeNull();
  });
});

describe("lerMoedaColada", () => {
  it.each([
    ["R$ 1.234,56", "1.234,56", 1234.56],
    ["US$ 99,90", "99,90", 99.9],
    ["1234", "1.234", 1234],
  ])("%s → %s", (entrada, texto, valor) => {
    expect(lerMoedaColada(entrada)).toEqual({ texto, valor });
  });

  it.each(["abc", "12.34", "1,234.56", "-10,00", "1.234,567"])("rejeita %s", (entrada) => {
    expect(lerMoedaColada(entrada)).toBeNull();
  });

  it("formata valor inicial", () => {
    expect(textoDeValor(1234.5)).toBe("1.234,50");
    expect(textoDeValor(1000)).toBe("1.000");
    expect(textoDeValor(null)).toBe("");
  });
});

function montar(props: Partial<React.ComponentProps<typeof MoneyInput>> = {}) {
  const onValueChange = vi.fn();
  render(<MoneyInput rotulo="Renda mensal" onValueChange={onValueChange} {...props} />);
  return { campo: screen.getByLabelText("Renda mensal") as HTMLInputElement, onValueChange, user: userEvent.setup() };
}

describe("<MoneyInput>", () => {
  it("digitar 1234567 mostra 1.234.567 e expõe o número", async () => {
    const { campo, onValueChange, user } = montar();
    await user.type(campo, "1234567");
    expect(campo.value).toBe("1.234.567");
    expect(onValueChange).toHaveBeenLastCalledWith(1234567);
  });

  it("digitar centavos com vírgula", async () => {
    const { campo, onValueChange, user } = montar();
    await user.type(campo, "2500,75");
    expect(campo.value).toBe("2.500,75");
    expect(onValueChange).toHaveBeenLastCalledWith(2500.75);
  });

  it("colar R$ 1.234,56", async () => {
    const { campo, onValueChange, user } = montar();
    await user.click(campo);
    await user.paste("R$ 1.234,56");
    expect(campo.value).toBe("1.234,56");
    expect(onValueChange).toHaveBeenLastCalledWith(1234.56);
  });

  it("apagar reagrupa e, vazio, expõe null", async () => {
    const { campo, onValueChange, user } = montar();
    await user.type(campo, "12345");
    expect(campo.value).toBe("12.345");
    await user.type(campo, "{Backspace}");
    expect(campo.value).toBe("1.234");
    expect(onValueChange).toHaveBeenLastCalledWith(1234);
    await user.clear(campo);
    expect(campo.value).toBe("");
    expect(onValueChange).toHaveBeenLastCalledWith(null);
  });

  it("letras digitadas são ignoradas", async () => {
    const { campo, user } = montar();
    await user.type(campo, "12abc3");
    expect(campo.value).toBe("123");
  });

  it("valor colado inválido fica no campo com erro inline e expõe null", async () => {
    const { campo, onValueChange, user } = montar();
    await user.click(campo);
    await user.paste("12.34");
    expect(campo.value).toBe("12.34");
    expect(campo.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(/Valor inválido/)).toBeTruthy();
    expect(onValueChange).toHaveBeenLastCalledWith(null);
    // A pessoa corrige apagando o ponto e digitando a vírgula.
    await user.clear(campo);
    await user.type(campo, "12,34");
    expect(campo.value).toBe("12,34");
    expect(campo.getAttribute("aria-invalid")).toBeNull();
    expect(onValueChange).toHaveBeenLastCalledWith(12.34);
  });

  it("acima do limite máximo mostra erro e expõe null", async () => {
    const { campo, onValueChange, user } = montar({ max: 100_000 });
    await user.type(campo, "100000");
    expect(onValueChange).toHaveBeenLastCalledWith(100000);
    await user.type(campo, "1");
    expect(campo.value).toBe("1.000.001");
    expect(screen.getByText("O máximo é R$ 100.000,00.")).toBeTruthy();
    expect(onValueChange).toHaveBeenLastCalledWith(null);
  });

  it("USD usa prefixo US$, teclado decimal e descreve a moeda", () => {
    const { campo } = montar({ moeda: "USD" });
    expect(campo.inputMode).toBe("decimal");
    expect(screen.getByText("US$")).toBeTruthy();
    const descritor = document.getElementById(campo.getAttribute("aria-describedby")?.split(" ")[0] ?? "");
    expect(descritor?.textContent).toContain("em dólares");
  });
});
