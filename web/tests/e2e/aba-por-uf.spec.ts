import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { comPerfil, filtrosDaUrl, PASTA, PERFIL_SESSAO, rotuloP, semRolagemHorizontal, semViolacoesAxe, topoSemFoco, vigiarRequisicoes } from "./apoio";

const CARTAO = "Renda domiciliar per capita";
const MAPA_POSICAO = "Sua posição se morasse em cada UF";
const MAPA_P50 = "P50 da renda domiciliar per capita em cada UF";

/** Percentil do perfil de referência numa UF, direto do POST /mapa (pelo mesmo proxy da página). */
async function posicaoNaUf(page: Page, sigla: string, filtros: Record<string, unknown> = {}) {
  const r = await page.request.post("/api/v1/mapa/br_populacao_pc", { data: { perfil: PERFIL_SESSAO, filtros } });
  expect(r.ok()).toBe(true);
  const mapa = (await r.json()) as { itens: { sigla: string; resultado: { percentil: number } }[] };
  return mapa.itens.find((i) => i.sigla === sigla)!.resultado.percentil;
}

test.describe("aba Por UF em 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

  test("perfil de referência: posição em SP, mapa nos dois modos, ranking e fonte, conferidos na API", async ({ page }) => {
    const vigia = vigiarRequisicoes(page);
    await comPerfil(page);
    await page.goto("/por-uf");
    const main = page.getByRole("main");
    const sp = await posicaoNaUf(page, "SP");
    expect(rotuloP(sp)).toBe("P74,74");
    await expect(main.getByRole("article", { name: CARTAO }).getByText("P74,74", { exact: true }).first()).toBeVisible({ timeout: 15_000 });

    const mapa = main.getByRole("figure", { name: MAPA_POSICAO });
    await expect(mapa.getByRole("button", { name: "Ver dados" })).toBeVisible();
    await expect(mapa).toContainText("entre residentes de cada UF · 2025");
    await mapa.getByRole("radio", { name: "Ranking" }).click();
    await mapa.getByRole("button", { name: "Ver dados" }).click();
    await expect(mapa.getByRole("region", { name: /Dados/ })).toContainText("São Paulo (destaque)");
    await mapa.getByRole("button", { name: "Fonte" }).click();
    await expect(page.getByRole("dialog", { name: /Fonte/ })).toContainText("IBGE_SIDRA_7438");
    await page.keyboard.press("Escape");

    // P50 de cada UF (GET /mapa): o número de SP na tela é o da API.
    const p50 = (await (await page.request.get("/api/v1/mapa/br_populacao_pc?metrica=p50")).json()) as { itens: { sigla: string; valor: number }[] };
    const p50Sp = p50.itens.find((i) => i.sigla === "SP")!.valor.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
    await main.getByRole("radio", { name: "P50 de cada UF" }).click();
    // o mesmo quadro troca de título; a tabela aberta continua aberta
    await expect(main.getByRole("figure", { name: MAPA_P50 }).getByRole("region", { name: /Dados/ })).toContainText("São Paulo (destaque)");
    await expect(main.getByRole("region", { name: "Em resumo" })).toContainText(`Em São Paulo, o P50 é R$ ${p50Sp} por mês por pessoa`);
    expect(vigia.vazamentos).toEqual([]);
  });

  test("cada filtro da aba muda a URL e o conteúdo", async ({ page }) => {
    await comPerfil(page);
    await page.goto("/por-uf");
    const main = page.getByRole("main");
    const filtros = page.getByRole("group", { name: "Filtros da aba" });
    const cartao = main.getByRole("article", { name: CARTAO });
    await expect(cartao.getByText("P74,74", { exact: true }).first()).toBeVisible({ timeout: 15_000 });

    const sp2019 = await posicaoNaUf(page, "SP", { ano: 2019 });
    await filtros.getByRole("combobox", { name: "Ano" }).selectOption("2019");
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ ano: "2019" });
    await expect(cartao.getByText(rotuloP(sp2019), { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(main.getByRole("figure", { name: MAPA_POSICAO })).toContainText("2019");
    await filtros.getByRole("combobox", { name: "Ano" }).selectOption("");

    await filtros.getByRole("radio", { name: "UF", exact: true }).click();
    await filtros.getByRole("combobox", { name: "UF do recorte" }).selectOption("RJ");
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ recorte: "uf", uf: "RJ" });
    await expect(main.getByRole("heading", { name: "Sua posição em Rio de Janeiro" })).toBeVisible();
    await expect(cartao).toContainText("(Rio de Janeiro, 2025)", { timeout: 15_000 });

    await filtros.getByRole("radio", { name: "Comparar UFs" }).click();
    await filtros.getByRole("combobox", { name: "UF 1 da comparação" }).selectOption("SP");
    await filtros.getByRole("combobox", { name: "UF 2 da comparação" }).selectOption("PE");
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ recorte: "comparar", uf: "RJ", ufs: "SP,PE" });
    const lado = main.getByRole("list", { name: "UFs comparadas" });
    await expect(lado).toContainText("Pernambuco");
    await expect(lado).toContainText("P74,74", { timeout: 15_000 });
    await expect(main.getByRole("figure", { name: /nas UFs comparadas/ }).getByRole("button", { name: "Ver dados" })).toBeVisible();
    await filtros.getByRole("radio", { name: "Brasil", exact: true }).click();
    await expect(main.getByRole("button", { name: "Comparar UFs" })).toBeVisible();

    await filtros.getByRole("radio", { name: "Pessoal" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toMatchObject({ unidade: "pessoal" });
    await expect(main.getByRole("article", { name: "Renda pessoal (14 anos ou mais)" })).toContainText("(São Paulo, 2025)", { timeout: 15_000 });
    await expect(main.getByRole("figure", { name: MAPA_POSICAO })).toContainText("renda pessoal ·");
    await filtros.getByRole("radio", { name: "Domiciliar" }).click();
    // sem a renda domiciliar total por UF não há posição a mostrar: o mapa cai no P50, também indisponível
    await expect(main.getByRole("figure", { name: MAPA_P50 })).toContainText("Sem distribuição da renda domiciliar total por UF");
    await filtros.getByRole("radio", { name: "Per capita" }).click();

    await filtros.getByRole("radio", { name: "Se fossem 100" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toMatchObject({ modo: "cem" });
    await expect(cartao).toContainText("você estaria à frente de 74 deles");
  });

  test("perfil incompleto: a posição diz o que preencher e o mapa mostra o P50", async ({ page }) => {
    await comPerfil(page, { renda_pessoal_mensal: 6000, uf: "SP" });
    await page.goto("/por-uf");
    const main = page.getByRole("main");
    await expect(main.getByRole("article", { name: CARTAO })).toContainText("Preencha renda familiar mensal e pessoas na família para ver isto.", {
      timeout: 15_000,
    });
    await expect(main.getByRole("figure", { name: MAPA_P50 }).getByRole("button", { name: "Ver dados" })).toBeVisible();
    await main.getByRole("radio", { name: "Sua posição em cada UF" }).click();
    await expect(main.getByRole("figure", { name: MAPA_POSICAO })).toContainText("Preencha renda familiar mensal e pessoas na família");
  });

  test("erro parcial: sem o GET /mapa, o mapa do P50 oferece tentar de novo e a posição aparece", async ({ page }) => {
    await page.route("**/api/v1/mapa/**", (rota) => (rota.request().method() === "GET" ? rota.abort("connectionrefused") : rota.continue()));
    await comPerfil(page);
    await page.goto("/por-uf");
    const main = page.getByRole("main");
    await expect(main.getByRole("article", { name: CARTAO }).getByText("P74,74", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await main.getByRole("radio", { name: "P50 de cada UF" }).click();
    const mapa = main.getByRole("figure", { name: MAPA_P50 });
    await expect(mapa.getByRole("button", { name: "Tentar de novo" })).toBeVisible();
    await expect(page.getByText("sem conexão com os dados")).toHaveCount(0);
    await page.unroute("**/api/v1/mapa/**");
    await mapa.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(mapa.getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
  });
});

for (const vp of [
  { width: 1440, height: 900, escala: 2 },
  { width: 390, height: 844, escala: 1 },
] as const) {
  test.describe(`aba Por UF em ${vp.width}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.escala, reducedMotion: "reduce" });

    test("axe A/AA, sem rolagem horizontal, screenshot", async ({ page }) => {
      mkdirSync(PASTA, { recursive: true });
      await comPerfil(page);
      await page.goto("/por-uf?recorte=comparar&ufs=SP,PE,RS");
      const main = page.getByRole("main");
      await expect(main.getByRole("article", { name: CARTAO }).getByText("P74,74", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
      await expect(main.getByRole("figure", { name: MAPA_POSICAO }).getByRole("button", { name: "Ver dados" })).toBeVisible();
      await expect(main.getByRole("figure", { name: /nas UFs comparadas/ }).getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
      await page.waitForTimeout(500); // malha do mapa
      await page.evaluate(() => document.fonts.ready);
      await semRolagemHorizontal(page);
      await semViolacoesAxe(page, `/por-uf em ${vp.width}`);
      await topoSemFoco(page, "aside");
      await page.screenshot({ path: resolve(PASTA, `por-uf-${vp.width}.png`), fullPage: true, animations: "disabled" });
    });
  });
}
