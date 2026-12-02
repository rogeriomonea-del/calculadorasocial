import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { SECOES_GRAFICOS } from "../../app/%5Fdesign/indice";

const PASTA = resolve(__dirname, "../../../docs/screenshots/fase-4");
const BLOCOS = SECOES_GRAFICOS[0].itens.map(([id]) => id);

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
] as const;

/** Abre /_design e espera os gráficos desenharem (canvas do ECharts e as duas malhas). */
async function abrirGraficos(page: Page) {
  await page.goto("/_design");
  await page.locator("[inert]").first().waitFor({ state: "attached" });
  await page.evaluate(() => document.fonts.ready);
  for (const id of ["grafico-curva", "grafico-mapa-br", "grafico-mapa-mundo", "grafico-serie"]) {
    await page.locator(`#${id} [role="img"] canvas`).first().waitFor({ state: "attached" });
  }
}

for (const vp of VIEWPORTS) {
  test.describe(`gráficos em ${vp.width}×${vp.height}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2, reducedMotion: "reduce" });

    test("desenham sem rolagem horizontal e salvam um screenshot por gráfico", async ({ page }) => {
      await abrirGraficos(page);
      await expect(page.getByRole("heading", { level: 2, name: "Gráficos" })).toBeVisible();
      const larguraDoc = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(larguraDoc, "a página não pode rolar na horizontal").toBeLessThanOrEqual(vp.width);

      await page.addStyleTag({ content: "header.sticky { position: static !important; }" });
      mkdirSync(PASTA, { recursive: true });
      for (const id of BLOCOS) {
        const bloco = page.locator(`#${id}`);
        await bloco.scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        // Recorte em coordenadas da página inteira: o screenshot por elemento rolava a página no meio
        // da captura e cortava o pé de alguns cartões.
        const caixa = await bloco.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.left + window.scrollX, y: r.top + window.scrollY, width: r.width, height: r.height };
        });
        await page.screenshot({
          path: resolve(PASTA, `graficos-${id.replace(/^grafico-/, "")}-${vp.width}.png`),
          fullPage: true,
          clip: caixa,
          animations: "disabled",
        });
      }
    });
  });
}

test.describe("interações dos gráficos", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

  test("Ver dados mostra a tabela alternativa, que já existe para leitores de tela", async ({ page }) => {
    await abrirGraficos(page);
    const moldura = page.locator("#grafico-curva figure").first();
    // Oculta, a tabela existe para leitor de tela mas não é landmark (evita regiões repetidas).
    const tabela = moldura.getByRole("table", { name: /Dados do gráfico: Onde sua renda está no Brasil/ });
    await expect(tabela).toContainText("P99");
    await expect(moldura.getByRole("region", { name: /^Dados:/ })).toHaveCount(0);
    const botao = moldura.getByRole("button", { name: "Ver dados" });
    await botao.click();
    await expect(moldura.getByRole("button", { name: "Ocultar dados" })).toHaveAttribute("aria-expanded", "true");
    const regiao = moldura.getByRole("region", { name: /Dados: Onde sua renda está no Brasil/ });
    await expect(regiao).not.toHaveClass(/sr-only/);
    await expect(regiao.getByRole("row").last()).toContainText("você");
  });

  test("exporta CSV com os dados e PNG válido", async ({ page }) => {
    await abrirGraficos(page);
    const moldura = page.locator("#grafico-curva figure").first();

    await moldura.getByRole("button", { name: "Exportar" }).click();
    const [csv] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Dados em CSV" }).click()]);
    expect(csv.suggestedFilename()).toBe("onde-sua-renda-esta-no-brasil.csv");
    const texto = readFileSync((await csv.path()) ?? "", "utf8");
    expect(texto.startsWith("﻿Ponto;Percentil;Valor (R$/mês por pessoa)\r\n")).toBe(true);
    expect(texto).toContain("limiar publicado;99;15214\r\n");

    await moldura.getByRole("button", { name: "Exportar" }).click();
    const [png] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Imagem PNG" }).click()]);
    expect(png.suggestedFilename()).toBe("onde-sua-renda-esta-no-brasil.png");
    const bytes = readFileSync((await png.path()) ?? "");
    expect([...bytes.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(bytes.length).toBeGreaterThan(5_000);
  });

  test("o pictograma exporta PNG (SVG rasterizado)", async ({ page }) => {
    await abrirGraficos(page);
    const moldura = page.locator("#grafico-cem figure").first();
    await moldura.getByRole("button", { name: "Exportar" }).click();
    const [png] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Imagem PNG" }).click()]);
    const bytes = readFileSync((await png.path()) ?? "");
    expect([...bytes.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  test("mapa do Brasil alterna para ranking e volta", async ({ page }) => {
    await abrirGraficos(page);
    const moldura = page.locator("#grafico-mapa-br figure").first();
    const grupo = moldura.getByRole("radiogroup", { name: "Visualização" });
    await grupo.getByRole("radio", { name: "Ranking" }).click();
    await expect(moldura.getByRole("img", { name: /^Mapa coroplético/ })).toHaveCount(1);
    await expect(moldura.getByText("sem dado", { exact: true })).toHaveCount(0);
    await grupo.getByRole("radio", { name: "Mapa" }).click();
    await expect(moldura.locator('[role="img"] canvas')).toHaveCount(1);
  });

  test("os módulos de mapa só são baixados quando há mapa na tela", async ({ page }) => {
    const malhas: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/maps/")) malhas.push(r.url());
    });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    expect(malhas, "a página inicial não pede malha").toEqual([]);
    await abrirGraficos(page);
    expect(malhas.some((u) => u.endsWith("/maps/br_ufs.geojson"))).toBe(true);
  });
});
