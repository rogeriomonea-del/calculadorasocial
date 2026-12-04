import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MoneyInput } from "@/components/ui/money-input";
import { lerMoedaColada, mascararMoedaDigitada, textoDeValor } from "@/lib/format/mascara-moeda";

afterEach(cleanup);

describe("mascararMoedaDigitada", () => {
  it.each([
    ["1234567", "1.234.567", 1234567],
    // Os pontos que chegam aqui são os da própria máscara ("1.234" + "5"); o ponto digitado
    // pela pessoa é tratado antes, em normalizarPontoDigitado.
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
    ["1234", "1.234", 1234],
  ])("%s → %s", (entrada, texto, valor) => {
    expect(lerMoedaColada(entrada)).toEqual({ texto, valor });
  });

  it("aceita o prefixo da própria moeda", () => {
    expect(lerMoedaColada("US$ 99,90", "USD")).toEqual({ texto: "99,90", valor: 99.9 });
  });

  it.each(["abc", "12.34", "1,234.56", "-10,00", "1.234,567", "US$ 10", "$ 10"])("rejeita %s", (entrada) => {
    expect(lerMoedaColada(entrada)).toBeNull();
  });

  it("rejeita prefixo de outra moeda", () => {
    expect(lerMoedaColada("R$ 10", "USD")).toBeNull();
  });

  it("formata valor inicial", () => {
    expect(textoDeValor(1234.5)).toBe("1.234,50");
    expect(textoDeValor(1000)).toBe("1.000");
    expect(textoDeValor(null)).toBe("");
    // O campo não aceita negativos: um valor inicial negativo não vira o positivo em silêncio.
    expect(textoDeValor(-5)).toBe("");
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

  it("ponto digitado como decimal (teclado do celular ou numérico US) vira vírgula", async () => {
    const { campo, onValueChange, user } = montar();
    await user.type(campo, "1500.50");
    // Até sair do campo, "1.500.50" ainda pode virar 1.500.500: nada sai como valor.
    expect(onValueChange).toHaveBeenLastCalledWith(null);
    await user.tab();
    expect(campo.value).toBe("1.500,50");
    expect(onValueChange).toHaveBeenLastCalledWith(1500.5);
  });

  it("apagar o último dígito depois de um ponto da máscara não cria decimal", async () => {
    const { campo, onValueChange, user } = montar();
    await user.type(campo, "1500{Backspace}");
    expect(campo.value).toBe("150");
    expect(onValueChange).toHaveBeenLastCalledWith(150);
  });

  it("formato americano digitado não vira outro número em silêncio", async () => {
    const { campo, onValueChange, user } = montar();
    await user.type(campo, "1,234.56");
    expect(campo.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(/Valor inválido/)).toBeTruthy();
    expect(onValueChange).toHaveBeenLastCalledWith(null);
  });

  it("começar pela vírgula deixa o cursor depois dela", async () => {
    const { campo, onValueChange, user } = montar();
    await user.type(campo, ",5");
    expect(campo.value).toBe("0,5");
    expect(onValueChange).toHaveBeenLastCalledWith(0.5);
  });

  it("colar valor de outra moeda mostra erro em vez de trocar a moeda", async () => {
    const { campo, onValueChange, user } = montar();
    await user.click(campo);
    await user.paste("US$ 10");
    expect(campo.getAttribute("aria-invalid")).toBe("true");
    expect(onValueChange).toHaveBeenLastCalledWith(null);
  });

  it("colar número longo demais avisa do máximo", async () => {
    const { campo, user } = montar();
    await user.click(campo);
    await user.paste("12345678901234");
    expect(screen.getByText(/O máximo é/)).toBeTruthy();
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

  // Achado 3 da revisão: o formato que a mensagem de erro recomenda tem de ser aceito ao digitar.
  it.each([
    ["10.000", "10.000", 10000],
    ["2.500,50", "2.500,50", 2500.5],
    ["1.234", "1.234", 1234],
    ["1.234,56", "1.234,56", 1234.56],
    ["1.234.567,89", "1.234.567,89", 1234567.89],
  ])("digitar %s no formato brasileiro dá o mesmo que colar", async (entrada, texto, valor) => {
    expect(lerMoedaColada(entrada)).toEqual({ texto, valor });
    const { campo, onValueChange, user } = montar();
    await user.type(campo, entrada);
    expect(campo.value).toBe(texto);
    expect(campo.getAttribute("aria-invalid")).toBeNull();
    expect(onValueChange).toHaveBeenLastCalledWith(valor);
  });

  it("no meio de 10.000 nenhum valor intermediário errado sai como válido", async () => {
    const { campo, onValueChange, user } = montar();
    await user.type(campo, "10.00");
    expect(campo.value).toBe("10.00");
    expect(campo.getAttribute("aria-invalid")).toBeNull();
    await user.type(campo, "0");
    expect(onValueChange.mock.calls.map(([v]) => v)).toEqual([1, 10, null, null, null, 10000]);
  });

  it("Enter decide o ponto pendente como vírgula", async () => {
    const { campo, onValueChange, user } = montar();
    await user.type(campo, "12.5{Enter}");
    expect(campo.value).toBe("12,5");
    expect(onValueChange).toHaveBeenLastCalledWith(12.5);
  });

  it("vírgula depois de um ponto que não fecha milhar é inválida, não outro número", async () => {
    const { campo, onValueChange, user } = montar();
    await user.type(campo, "10.5,");
    expect(campo.getAttribute("aria-invalid")).toBe("true");
    expect(onValueChange).toHaveBeenLastCalledWith(null);
    // Apagar a vírgula volta ao ponto pendente, sem virar 105.
    await user.type(campo, "{Backspace}");
    expect(campo.value).toBe("10.5");
    expect(onValueChange).toHaveBeenLastCalledWith(null);
  });
});
