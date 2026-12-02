import { expect, test, type Page } from "@playwright/test";

/**
 * O ECharts e as malhas só são pedidos quando um gráfico chega perto da tela: a primeira pintura
 * de /mundo não disputa CPU nem rede com eles.
 */

/** Marca do núcleo do ECharts no chunk (nome de método, preservado pela minificação). */
const MARCA_ECHARTS = "registerTheme";

function registrarPedidos(page: Page) {
  const chunksEcharts: string[] = [];
  const malhas: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/maps/")) malhas.push(r.url());
  });
  page.on("response", async (r) => {
    if (!r.url().includes("/_next/static/chunks/")) return;
    const corpo = await r.text().catch(() => "");
    if (corpo.includes(MARCA_ECHARTS)) chunksEcharts.push(r.url());
  });
  return { chunksEcharts, malhas };
}

test.describe("carregamento dos gráficos em /mundo", () => {
  test.use({ viewport: { width: 800, height: 500 }, reducedMotion: "reduce" });

  test("nada do ECharts nem a malha antes de o mapa entrar na tela; ao rolar, o mapa desenha", async ({ page }) => {
    const pedidos = registrarPedidos(page);
    await page.goto("/mundo");
    const mapa = page.locator("figure").filter({ has: page.getByRole("heading", { level: 3, name: /em cada país/ }) });
    // Os dados do mapa chegaram (a tabela alternativa existe sem o gráfico) e a página assentou.
    await expect(mapa.getByRole("table")).toBeAttached();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2000);
    expect(pedidos.chunksEcharts, "nenhum chunk do ECharts antes de rolar").toEqual([]);
    expect(pedidos.malhas, "nenhuma malha antes de rolar").toEqual([]);
    await expect(mapa.locator("canvas")).toHaveCount(0);

    await mapa.scrollIntoViewIfNeeded();
    await expect(mapa.locator('[role="img"] canvas')).toHaveCount(1, { timeout: 15_000 });
    expect(pedidos.malhas.some((u) => u.endsWith("/maps/mundo.geojson"))).toBe(true);
    expect(pedidos.chunksEcharts.length).toBeGreaterThan(0);
  });
});
