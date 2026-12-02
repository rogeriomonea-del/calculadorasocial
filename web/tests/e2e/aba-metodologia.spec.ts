import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { comPerfil, PASTA, semRolagemHorizontal, semViolacoesAxe, topoSemFoco } from "./apoio";

test.describe("aba Metodologia em 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

  test("release, fontes, regras, correções e privacidade, conferidos na API", async ({ page }) => {
    await comPerfil(page);
    await page.goto("/metodologia");
    const main = page.getByRole("main");
    const release = await (await page.request.get("/api/v1/metadados/release")).json();
    const fontes = (await (await page.request.get("/api/v1/metadados/fontes")).json()) as { dataset_id: string }[];

    const versao = main.getByRole("region", { name: "Versão dos dados" });
    await expect(versao).toContainText(release.versao, { timeout: 15_000 });
    await expect(versao).toContainText(String(Object.keys(release.linhas_por_dataset_id).length));
    await expect(main.getByRole("region", { name: "Em resumo" })).toContainText(`release ${release.versao}`);
    await expect(main.getByRole("region", { name: "Em resumo" })).toContainText(`${fontes.length} conjuntos de dados`);

    const tabela = main.getByRole("table");
    await expect(tabela.getByRole("row").filter({ hasText: "IBGE_SIDRA_7438" })).toContainText("2012–2025");
    await expect(tabela.getByRole("link", { name: /documento de IBGE_SIDRA_7438/ })).toHaveAttribute("href", /apisidra\.ibge\.gov\.br/);
    for (const f of fontes) await expect(tabela.getByText(f.dataset_id, { exact: true }).first()).toBeAttached();

    for (const regra of ["Universos separados", "Só o limite de cada faixa posiciona", "Interpolação entre limites", "Cauda aberta", "Platô", "Moeda e tempo", "Valores de referência não são percentis"]) {
      await expect(main.getByRole("heading", { name: regra })).toBeVisible();
    }
    await expect(main.getByRole("region", { name: "Correções conhecidas" })).toContainText("11 rankings");
    await expect(main.getByRole("region", { name: "Privacidade" })).toContainText("não registra esses valores em log");
    // A aba não tem filtros.
    await expect(page.getByRole("group", { name: "Filtros da aba" })).toHaveCount(0);
  });

  test("sem perfil: a aba aparece inteira (não depende do perfil)", async ({ page }) => {
    await page.goto("/metodologia");
    await expect(page.getByRole("main").getByRole("table")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("main").getByText(/Preencha/)).toHaveCount(0);
  });

  test("erro parcial: sem /metadados/release, a versão oferece tentar de novo e as fontes aparecem", async ({ page }) => {
    await page.route("**/api/v1/metadados/release", (rota) => rota.abort("connectionrefused"));
    await page.goto("/metodologia");
    const main = page.getByRole("main");
    const versao = main.getByRole("region", { name: "Versão dos dados" });
    await expect(versao).toContainText("Não foi possível carregar a versão do release", { timeout: 15_000 });
    await expect(main.getByRole("table").getByText("IBGE_SIDRA_7438", { exact: true }).first()).toBeVisible();
    await page.unroute("**/api/v1/metadados/release");
    await versao.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(versao).toContainText("Gerado em", { timeout: 15_000 });
  });
});

for (const vp of [
  { width: 1440, height: 900, escala: 2 },
  { width: 390, height: 844, escala: 1 },
] as const) {
  test.describe(`aba Metodologia em ${vp.width}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.escala, reducedMotion: "reduce" });

    test("axe A/AA, sem rolagem horizontal, screenshot", async ({ page }) => {
      mkdirSync(PASTA, { recursive: true });
      await comPerfil(page);
      await page.goto("/metodologia");
      await expect(page.getByRole("main").getByText("IBGE_SIDRA_7438").filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 });
      await expect(page.getByRole("main").getByRole("region", { name: "Versão dos dados" })).toContainText("Gerado em");
      await page.evaluate(() => document.fonts.ready);
      await semRolagemHorizontal(page);
      await semViolacoesAxe(page, `/metodologia em ${vp.width}`);
      await topoSemFoco(page, "aside");
      await page.screenshot({ path: resolve(PASTA, `metodologia-${vp.width}.png`), fullPage: true, animations: "disabled" });
    });
  });
}
