import { expect, test } from "@playwright/test";

import { comPerfil, semViolacoesAxe } from "./apoio";

test.use({ colorScheme: "light" });

for (const vp of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
] as const) {
  test.describe(`tema claro em ${vp.width}`, () => {
    test.use({ viewport: vp, reducedMotion: "reduce" });

    for (const caminho of ["/", "/brasil", "/mundo"]) {
      test(`axe A/AA em ${caminho} com perfil`, async ({ page }) => {
        await comPerfil(page);
        await page.goto(caminho);
        await page.evaluate(() => document.fonts.ready);
        const fundo = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
        expect(fundo).toBe("rgb(245, 240, 228)");
        await semViolacoesAxe(page, `${caminho} claro ${vp.width}`);
      });
    }

    test("o seletor troca o tema e a escolha persiste após recarregar", async ({ page }) => {
      await page.goto("/");
      const botao = page.getByRole("button", { name: /^Tema:/ });
      const caixa = await botao.boundingBox();
      expect(caixa?.width ?? 0).toBeGreaterThanOrEqual(vp.width < 640 ? 44 : 36);
      await expect(botao).toHaveAccessibleName("Tema: sistema. Mudar para claro");
      await botao.click();
      await botao.click();
      await expect(page.locator("html")).toHaveAttribute("data-tema", "escuro");
      await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(14, 26, 31)");
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("data-tema", "escuro");
      await expect(page.getByRole("button", { name: "Tema: escuro. Mudar para sistema" })).toBeVisible();
    });
  });
}
