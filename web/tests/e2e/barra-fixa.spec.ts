import { expect, type Page, test } from "@playwright/test";

import { esperarComparacao, preencherPerfil } from "./apoio";

/**
 * Para cada controle do conteúdo, de baixo para cima com Shift+Tab: o centro do elemento focado não
 * pode ficar sob o header nem sob a barra fixa de abas e filtros (WCAG 2.4.11, foco não encoberto).
 */
async function focoNuncaSobABarra(page: Page) {
  await page.waitForLoadState("networkidle");
  const total = await page.evaluate(() => {
    const seletor = 'a[href], button:not([disabled]), select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focaveis = [...document.querySelectorAll<HTMLElement>(`main#conteudo :is(${seletor})`)].filter((e) => e.offsetParent !== null);
    focaveis.at(-1)?.focus();
    return focaveis.length;
  });
  expect(total).toBeGreaterThan(3);
  const cobertos: string[] = [];
  for (let i = 0; i < total + 5; i++) {
    const r = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || !el.closest("main#conteudo")) return null;
      const barra = document.querySelector("main#conteudo")!.previousElementSibling!.getBoundingClientRect();
      const header = document.querySelector("header")!.getBoundingClientRect();
      const ret = el.getBoundingClientRect();
      const centro = ret.top + ret.height / 2;
      const rotulo = (el.getAttribute("aria-label") ?? el.textContent ?? el.tagName).trim().slice(0, 40);
      return { cobertoPor: centro < Math.max(barra.bottom, header.bottom) ? `${rotulo} (centro ${Math.round(centro)} < ${Math.round(barra.bottom)})` : "" };
    });
    if (r === null) break;
    if (r.cobertoPor) cobertos.push(r.cobertoPor);
    await page.keyboard.press("Shift+Tab");
  }
  expect(cobertos).toEqual([]);
}

test.describe("barra fixa em 1280×720", () => {
  test.use({ viewport: { width: 1280, height: 720 }, reducedMotion: "reduce" });

  test("Shift+Tab em /comparar: nenhum controle focado fica sob o header ou a barra", async ({ page }) => {
    await page.goto("/comparar");
    await preencherPerfil(page, page.getByRole("complementary", { name: "Seu perfil", exact: true }));
    await esperarComparacao(page);
    await focoNuncaSobABarra(page);
  });
});

test.describe("barra fixa em 390×844", () => {
  test.use({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", hasTouch: true });

  test("Shift+Tab em /brasil: nenhum controle focado fica sob o header ou a barra", async ({ page }) => {
    await page.goto("/brasil");
    await focoNuncaSobABarra(page);
  });
});
