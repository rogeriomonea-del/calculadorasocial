import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PASTA = resolve(__dirname, "../../../docs/screenshots/fase-4");

const VIEWPORTS = [
  { nome: "fundacao-1440.png", width: 1440, height: 900 },
  { nome: "fundacao-390.png", width: 390, height: 844 },
] as const;

for (const vp of VIEWPORTS) {
  test.describe(`/_design em ${vp.width}×${vp.height}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2 });

    test("mostra as fundações, sem rolagem horizontal, e salva o screenshot", async ({ page }) => {
      await page.goto("/_design");
      await expect(page.getByRole("heading", { level: 1, name: "Fundações" })).toBeVisible();
      for (const secao of ["Cores", "Contraste", "Tipografia", "Raios", "Espaçamento", "Sombras", "Foco e estados"]) {
        await expect(page.getByRole("heading", { level: 2, name: secao })).toBeVisible();
      }
      await expect(page.getByText("#0f172a").first()).toBeVisible();

      const larguraDoc = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(larguraDoc, "a página não pode rolar na horizontal").toBeLessThanOrEqual(vp.width);

      await page.evaluate(() => document.fonts.ready);
      mkdirSync(PASTA, { recursive: true });
      await page.screenshot({ path: resolve(PASTA, vp.nome), fullPage: true, animations: "disabled" });
    });
  });
}

test("/_design não tem violações WCAG A/AA detectáveis pelo axe", async ({ page }) => {
  await page.goto("/_design");
  const resultado = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(
    resultado.violations.map((v) => `${v.id}: ${v.help} — ${v.nodes.map((n) => n.failureSummary ? `${n.target.join(" ")} (${n.failureSummary})` : n.target.join(" ")).join("; ")}`),
  ).toEqual([]);
});

test("o anel de foco aparece ao navegar por teclado", async ({ page }) => {
  await page.goto("/_design");
  await page.keyboard.press("Tab");
  const pular = page.getByRole("link", { name: "Pular para o conteúdo" });
  await expect(pular).toBeFocused();
  await expect(pular).toBeVisible();
  const botao = page.getByRole("button", { name: "Calcular posição" });
  await botao.focus();
  const sombra = await botao.evaluate((el) => getComputedStyle(el).boxShadow);
  expect(sombra, "o botão focado deve ter anel (box-shadow) visível").not.toBe("none");
});
