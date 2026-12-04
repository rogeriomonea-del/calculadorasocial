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

/**
 * Fração da altura da janela em que se vê o <main>, sem nada fixo ou sticky por cima: amostra a
 * coluna central do <main> de 4 em 4 px com elementFromPoint.
 */
async function fracaoVisivelDoMain(page: Page) {
  return page.evaluate(() => {
    const main = document.querySelector("main#conteudo")!;
    const ret = main.getBoundingClientRect();
    const x = ret.left + ret.width / 2;
    let visiveis = 0;
    let total = 0;
    for (let y = 0; y < window.innerHeight; y += 4, total++) {
      if (main.contains(document.elementFromPoint(x, y))) visiveis++;
    }
    return visiveis / total;
  });
}

test.describe("barra fixa com fonte grande", () => {
  test.use({ viewport: { width: 1280, height: 720 }, reducedMotion: "reduce" });

  test("/brasil com fonte a 200%: depois de rolar, a barra não cobre o conteúdo", async ({ page }) => {
    await page.goto("/brasil");
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    await expect
      .poll(async () => {
        await page.evaluate(() => window.scrollTo(0, 600));
        return fracaoVisivelDoMain(page);
      })
      .toBeGreaterThanOrEqual(0.5);
    expect(await page.evaluate(() => window.scrollY)).toBe(600);
  });
});

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test.describe(`barra fixa com fonte padrão em ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport, reducedMotion: "reduce" });

    test("/brasil: depois de rolar, a barra continua colada sob o header", async ({ page }) => {
      await page.goto("/brasil");
      await page.waitForLoadState("networkidle");
      // Rola o que der (até 600 px): /brasil sem perfil é curta em telas altas.
      await page.evaluate(() => window.scrollTo(0, 600));
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThanOrEqual(200);
      await expect
        .poll(() =>
          page.evaluate(() => {
            const barra = document.querySelector("main#conteudo")!.previousElementSibling!.getBoundingClientRect();
            const header = document.querySelector("header")!.getBoundingClientRect();
            return Math.abs(Math.round(barra.top - header.bottom));
          }),
        )
        .toBeLessThanOrEqual(1);
    });
  });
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
