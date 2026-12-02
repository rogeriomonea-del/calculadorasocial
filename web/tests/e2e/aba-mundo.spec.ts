import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { comPerfil, filtrosDaUrl, PASTA, posicaoNaApi, rotuloP, semRolagemHorizontal, semViolacoesAxe, topoSemFoco, vigiarRequisicoes } from "./apoio";

const GLOBAL = "Renda per capita entre as pessoas do mundo";
const MAPA_POSICAO = "Sua posição se morasse em cada país";
const MAPA_RENDA = "Renda diária equivalente em cada país";
const CURVA = "Renda per capita no mundo — curva de distribuição";

async function percentilMundo(page: Page, filtros: Record<string, unknown> = {}) {
  const api = await posicaoNaApi(page, filtros);
  return api.camadas.find((c) => c.camada === "mundo_bem_estar")!.resultados.find((i) => i.rotulo === "mundo")!.resultado.percentil!;
}

test.describe("aba Mundo em 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

  test("perfil de referência: percentil global, mapa nos dois modos, países fora da malha e curva, conferidos na API", async ({ page }) => {
    const vigia = vigiarRequisicoes(page);
    await comPerfil(page);
    await page.goto("/mundo");
    const main = page.getByRole("main");
    const p = await percentilMundo(page);
    expect(p.toFixed(3)).toBe("82.756");
    const global = main.getByRole("article", { name: GLOBAL });
    await expect(global.getByText(rotuloP(p), { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(global).toContainText("2024");
    await expect(global).toContainText("no mundo, no Brasil e nos Estados Unidos");
    await expect(main.getByRole("region", { name: "Em resumo" })).toContainText("você estaria na metade de cima em");
    // o valor em dólares que a API usou e os passos da conversão ficam à vista, não só em "Ver dados"
    // US$ 33,83: o valor_usado do item "mundo" de POST /posicao para o perfil de referência (33,827…)
    await expect(main.getByRole("definition").filter({ hasText: "US$ 33,83 (PPC de 2021) por dia por pessoa" })).toBeVisible();
    await expect(main.getByRole("definition").getByRole("listitem").filter({ hasText: "2,4499 R$ por US$ PPC" })).toBeVisible();
    await expect(main.getByRole("region", { name: "Em resumo" })).toContainText("Em dólares, a sua renda per capita entra como US$ 33,83 (PPC de 2021) por dia por pessoa");

    const posicao = main.getByRole("figure", { name: MAPA_POSICAO });
    await posicao.getByRole("button", { name: "Ver dados" }).click();
    const dados = posicao.getByRole("region", { name: /Dados/ });
    await expect(dados).toContainText("Brasil (destaque)"); // nome em português, não o da malha
    await expect(dados).toContainText("Aruba (fora do mapa)"); // sem nome na API: Intl pelo código

    await main.getByRole("radio", { name: "Renda diária de cada país" }).click();
    const renda = main.getByRole("figure", { name: MAPA_RENDA });
    await expect(renda).toContainText("US$ PPC 2021/dia por pessoa", { timeout: 15_000 });
    await renda.getByRole("button", { name: "Fonte" }).click();
    await expect(page.getByRole("dialog", { name: /Fonte/ })).toContainText("WB_PIP_1000BIN_2021PPP");
    await page.keyboard.press("Escape");
    await renda.getByRole("radio", { name: "Ranking" }).click();
    await expect(renda.getByRole("img").first()).toBeVisible();

    await expect(main.getByRole("figure", { name: CURVA }).getByRole("button", { name: "Ver dados" })).toBeVisible();
    expect(vigia.vazamentos).toEqual([]);
  });

  test("cada filtro da aba muda a URL e o conteúdo", async ({ page }) => {
    await comPerfil(page);
    await page.goto("/mundo");
    const main = page.getByRole("main");
    const filtros = page.getByRole("group", { name: "Filtros da aba" });
    const global = main.getByRole("article", { name: GLOBAL });
    const p = await percentilMundo(page);
    await expect(global.getByText(rotuloP(p), { exact: true }).first()).toBeVisible({ timeout: 15_000 });

    // 2025 e 2026 são projeções: o padrão da API é o último ano observado, e o rótulo não promete outro ano.
    const ano = filtros.getByRole("combobox", { name: "Ano" });
    await expect(ano.locator("option").first()).toHaveText("Último ano observado (2024)");
    // os anos que a API marca como projeção aparecem com a marca, e 2026 também pode ser escolhido
    await expect(ano.locator("option", { hasText: "2026 (projeção)" })).toHaveCount(1);
    await expect(ano.locator("option", { hasText: "2025 (projeção)" })).toHaveCount(1);
    await expect(ano.locator("option", { hasText: /^2024$/ })).toHaveCount(0);
    const p2010 = await percentilMundo(page, { ano: 2010 });
    await filtros.getByRole("combobox", { name: "Ano" }).selectOption("2010");
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ ano: "2010" });
    await expect(global.getByText(rotuloP(p2010), { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(main.getByRole("figure", { name: CURVA })).toContainText("2010");
    await filtros.getByRole("combobox", { name: "Ano" }).selectOption("");

    await filtros.getByRole("radio", { name: "Linear" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ escala: "linear" });
    await expect(main.getByRole("figure", { name: CURVA }).getByRole("radio", { name: "Linear" })).toBeChecked();
    await filtros.getByRole("radio", { name: "Log" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({});

    await filtros.getByRole("radio", { name: "Se fossem 100" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ modo: "cem" });
    await expect(global).toContainText(`você estaria à frente de ${Math.floor(p)} delas`);
  });

  test("perfil incompleto: sem pessoas na família, a posição e o mapa dizem o que preencher", async ({ page }) => {
    await comPerfil(page, { renda_familiar_mensal: 10000 });
    await page.goto("/mundo");
    const main = page.getByRole("main");
    await expect(main.getByRole("article", { name: GLOBAL })).toContainText("Preencha pessoas na família para ver isto.", { timeout: 15_000 });
    // Sem posição, o mapa abre na renda diária de cada país (não depende do perfil).
    await expect(main.getByRole("figure", { name: MAPA_RENDA }).getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
    await main.getByRole("radio", { name: "Sua posição em cada país" }).click();
    await expect(main.getByRole("figure", { name: MAPA_POSICAO })).toContainText("Preencha pessoas na família para ver isto.");
  });

  test("erro parcial: sem /mapa, o mapa oferece tentar de novo e a posição aparece", async ({ page }) => {
    await page.route("**/api/v1/mapa/**", (rota) => rota.abort("connectionrefused"));
    await comPerfil(page);
    await page.goto("/mundo");
    const main = page.getByRole("main");
    const mapa = main.getByRole("figure", { name: MAPA_POSICAO });
    await expect(mapa.getByRole("button", { name: "Tentar de novo" })).toBeVisible({ timeout: 15_000 });
    await expect(main.getByRole("article", { name: GLOBAL }).getByText(rotuloP(await percentilMundo(page)), { exact: true }).first()).toBeVisible();
    await expect(main.getByRole("figure", { name: CURVA }).getByRole("button", { name: "Ver dados" })).toBeVisible();
    await page.unroute("**/api/v1/mapa/**");
    await mapa.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(mapa.getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
  });
});

for (const vp of [
  { width: 1440, height: 900, escala: 2 },
  { width: 390, height: 844, escala: 1 },
] as const) {
  test.describe(`aba Mundo em ${vp.width}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.escala, reducedMotion: "reduce" });

    test("axe A/AA, sem rolagem horizontal, screenshot (ranking no celular)", async ({ page }) => {
      mkdirSync(PASTA, { recursive: true });
      await comPerfil(page);
      await page.goto("/mundo");
      const main = page.getByRole("main");
      const mapa = main.getByRole("figure", { name: MAPA_POSICAO });
      await expect(mapa.getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
      await expect(mapa.getByRole("radio", { name: vp.width < 640 ? "Ranking" : "Mapa" })).toBeChecked();
      await expect(main.getByRole("figure", { name: CURVA }).getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
      await page.waitForTimeout(500);
      await page.evaluate(() => document.fonts.ready);
      await semRolagemHorizontal(page);
      await semViolacoesAxe(page, `/mundo em ${vp.width}`);
      await topoSemFoco(page, "aside");
      await page.screenshot({ path: resolve(PASTA, `mundo-${vp.width}.png`), fullPage: true, animations: "disabled" });
    });
  });
}

for (const largura of [320, 360] as const) {
  test.describe(`aba Mundo em ${largura}`, () => {
    test.use({ viewport: { width: largura, height: 740 }, reducedMotion: "reduce" });

    test("sem rolagem horizontal (controle \"O que o mapa mostra\" cabe na tela)", async ({ page }) => {
      await comPerfil(page);
      await page.goto("/mundo");
      const main = page.getByRole("main");
      const controle = main.getByRole("radiogroup", { name: "O que o mapa mostra" });
      await expect(controle.getByRole("radio", { name: "Sua posição em cada país" })).toBeChecked({ timeout: 15_000 });
      await expect(controle.getByRole("radio", { name: "Renda diária de cada país" })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect((await controle.boundingBox())!.width).toBeLessThanOrEqual(largura - 32);
      await semRolagemHorizontal(page);
    });
  });
}
