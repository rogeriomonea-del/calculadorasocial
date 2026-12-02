import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { comPerfil, filtrosDaUrl, PASTA, posicaoNaApi, rotuloP, semRolagemHorizontal, semViolacoesAxe, topoSemFoco, vigiarRequisicoes } from "./apoio";

const RENDA = "Renda domiciliar entre domicílios americanos";
const PATR = "Patrimônio líquido entre famílias americanas";
const CURVA_RENDA = "Renda domiciliar nos EUA — curva de distribuição";
const CURVA_PATR = "Patrimônio líquido nos EUA — curva de distribuição";

async function percentil(page: Page, camada: string, filtros: Record<string, unknown> = {}) {
  const api = await posicaoNaApi(page, filtros);
  return api.camadas.find((c) => c.camada === camada)!.resultados[0]!.resultado.percentil!;
}

test.describe("aba EUA em 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

  test("perfil de referência: renda e patrimônio, PPC × câmbio com o fator da API, aviso de unidade, conferidos na API", async ({ page }) => {
    const vigia = vigiarRequisicoes(page);
    await comPerfil(page);
    await page.goto("/eua");
    const main = page.getByRole("main");
    const ppc = await percentil(page, "eua_renda", { conversao_eua: "ppc" });
    const cambio = await percentil(page, "eua_renda", { conversao_eua: "cambio" });
    expect(rotuloP(ppc)).toBe("P25,75");
    expect(rotuloP(cambio)).toBe("P10,29");
    const renda = main.getByRole("article", { name: RENDA });
    await expect(renda.getByText("P25,75", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(renda).toContainText("entre domicílios americanos");
    await expect(renda).toContainText("2025");
    const patr = await percentil(page, "eua_patrimonio");
    await expect(main.getByRole("article", { name: PATR }).getByText(rotuloP(patr), { exact: true }).first()).toBeVisible();

    await expect(main.getByText("Domicílio e ano, em dólares")).toBeVisible();
    await expect(main.getByText(/US\$\/ano por domicílio/).first()).toBeVisible();
    const dolares = main.getByRole("region", { name: "Equivalente em dólares: PPC × câmbio" });
    await expect(dolares).toContainText("US$ 44.037");
    await expect(dolares).toContainText("US$ 20.353");
    await expect(dolares).toContainText("2,5815 R$ por US$ internacional");
    await expect(dolares).toContainText("5,5855 R$ por US$");
    await expect(dolares).toContainText("P10,29");
    await expect(main.getByRole("region", { name: "Em resumo" })).toContainText("Pela PPC, os mesmos reais valem mais dólares");

    const curva = main.getByRole("figure", { name: CURVA_RENDA });
    await curva.getByRole("button", { name: "Fonte" }).click();
    await expect(page.getByRole("dialog", { name: /Fonte/ })).toContainText("CENSUS_P60_289_T6");
    await page.keyboard.press("Escape");
    await expect(main.getByRole("figure", { name: CURVA_PATR }).getByRole("button", { name: "Ver dados" })).toBeVisible();
    expect(vigia.vazamentos).toEqual([]);
  });

  test("cada filtro da aba muda a URL e o conteúdo", async ({ page }) => {
    await comPerfil(page);
    await page.goto("/eua");
    const main = page.getByRole("main");
    const filtros = page.getByRole("group", { name: "Filtros da aba" });
    const renda = main.getByRole("article", { name: RENDA });
    await expect(renda.getByText("P25,75", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(main.getByText("Em reais, a aba usa a PPC")).toBeVisible();

    await filtros.getByRole("radio", { name: "US$ PPC" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ moeda: "usd-ppc" });
    await expect(main.getByText("Em reais, a aba usa a PPC")).toHaveCount(0);
    await expect(main.getByText("Pela PPC (em uso nesta aba)").first()).toBeVisible();

    await filtros.getByRole("radio", { name: "US$ câmbio" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ moeda: "usd-cambio" });
    await expect(renda.getByText("P10,29", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(main.getByText("Pelo câmbio (em uso nesta aba)").first()).toBeVisible();
    await expect(main.getByRole("heading", { name: "Sua posição nos EUA (câmbio)" })).toBeVisible();
    await filtros.getByRole("radio", { name: "R$" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({});

    const p2000 = await percentil(page, "eua_renda", { ano: 2000, conversao_eua: "ppc" });
    await filtros.getByRole("combobox", { name: "Ano" }).selectOption("2000");
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ ano: "2000" });
    await expect(renda.getByText(rotuloP(p2000), { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(renda).toContainText("2000");
    // O SCF só tem 2025: o patrimônio não segue o ano da renda.
    await expect(main.getByRole("article", { name: PATR })).toContainText("2025");
    await filtros.getByRole("combobox", { name: "Ano" }).selectOption("");

    await expect(main.getByRole("figure", { name: CURVA_PATR }).getByRole("radio", { name: "Log" })).toBeChecked();
    await filtros.getByRole("radio", { name: "Linear" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ escala: "linear" });
    await expect(main.getByRole("figure", { name: CURVA_RENDA }).getByRole("radio", { name: "Linear" })).toBeChecked();
    await expect(main.getByRole("figure", { name: CURVA_PATR }).getByRole("radio", { name: "Linear" })).toBeChecked();
    await filtros.getByRole("radio", { name: "Log" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({});

    await filtros.getByRole("radio", { name: "Se fossem 100" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ modo: "cem" });
    await expect(renda).toContainText("você estaria à frente de 25 deles");
  });

  test("perfil incompleto: só renda pessoal, as posições dizem o que preencher", async ({ page }) => {
    await comPerfil(page, { renda_pessoal_mensal: 6000 });
    await page.goto("/eua");
    const main = page.getByRole("main");
    await expect(main.getByRole("article", { name: RENDA })).toContainText("Preencha renda familiar mensal para ver isto.", { timeout: 15_000 });
    await expect(main.getByRole("article", { name: PATR })).toContainText("Preencha bens e direitos para ver isto.");
    await expect(main.getByRole("figure", { name: CURVA_RENDA }).getByRole("button", { name: "Ver dados" })).toBeVisible();
  });

  test("erro parcial: sem /distribuicoes, as curvas oferecem tentar de novo e as posições aparecem", async ({ page }) => {
    await page.route("**/api/v1/distribuicoes/**", (rota) => rota.abort("connectionrefused"));
    await comPerfil(page);
    await page.goto("/eua");
    const main = page.getByRole("main");
    const curva = main.getByRole("figure", { name: CURVA_RENDA });
    await expect(curva.getByRole("button", { name: "Tentar de novo" })).toBeVisible({ timeout: 15_000 });
    await expect(main.getByRole("figure", { name: CURVA_PATR }).getByRole("button", { name: "Tentar de novo" })).toBeVisible();
    await expect(main.getByRole("article", { name: RENDA }).getByText("P25,75", { exact: true }).first()).toBeVisible();
    await page.unroute("**/api/v1/distribuicoes/**");
    await curva.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(curva.getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
  });
});

for (const vp of [
  { width: 1440, height: 900, escala: 2 },
  { width: 390, height: 844, escala: 1 },
] as const) {
  test.describe(`aba EUA em ${vp.width}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.escala, reducedMotion: "reduce" });

    test("axe A/AA, sem rolagem horizontal, screenshot", async ({ page }) => {
      mkdirSync(PASTA, { recursive: true });
      await comPerfil(page);
      await page.goto("/eua");
      const main = page.getByRole("main");
      await expect(main.getByRole("article", { name: RENDA }).getByText("P25,75", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
      await expect(main.getByRole("figure", { name: CURVA_RENDA }).getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
      await expect(main.getByRole("figure", { name: CURVA_PATR }).getByRole("button", { name: "Ver dados" })).toBeVisible();
      await expect(main.getByRole("region", { name: "Equivalente em dólares: PPC × câmbio" })).toContainText("US$ 20.353");
      await page.evaluate(() => document.fonts.ready);
      await semRolagemHorizontal(page);
      await semViolacoesAxe(page, `/eua em ${vp.width}`);
      await topoSemFoco(page, "aside");
      await page.screenshot({ path: resolve(PASTA, `eua-${vp.width}.png`), fullPage: true, animations: "disabled" });
    });
  });
}
