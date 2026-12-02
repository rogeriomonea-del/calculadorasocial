import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { SECOES_COMPONENTES, SECOES_FUNDACAO, SECOES_GRAFICOS } from "../../app/%5Fdesign/indice";

const PASTA = resolve(__dirname, "../../../docs/screenshots/fase-4");

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
] as const;

async function abrir(page: Page) {
  await page.goto("/_design");
  // O atributo inert das vitrines é posto no cliente: sua presença indica que a página hidratou.
  await page.locator("[inert]").first().waitFor({ state: "attached" });
  await page.evaluate(() => document.fonts.ready);
}

for (const vp of VIEWPORTS) {
  test.describe(`/_design em ${vp.width}×${vp.height}`, () => {
    // Movimento reduzido: o percentil aparece pronto (sem contar) e o screenshot é determinístico.
    test.use({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2, reducedMotion: "reduce" });

    test("mostra fundações e componentes, sem rolagem horizontal, e salva um screenshot por seção", async ({ page }) => {
      await abrir(page);
      await expect(page.getByRole("heading", { level: 1, name: "Fundações" })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Índice da página" })).toBeVisible();
      for (const secao of [...SECOES_FUNDACAO, ...SECOES_COMPONENTES]) {
        await expect(page.getByRole("heading", { level: 2, name: secao.titulo })).toBeVisible();
      }
      await expect(page.getByText("#0f172a").first()).toBeVisible();

      const larguraDoc = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(larguraDoc, "a página não pode rolar na horizontal").toBeLessThanOrEqual(vp.width);

      // O header fixo cobriria o topo de cada seção no screenshot por elemento.
      await page.addStyleTag({ content: "header.sticky { position: static !important; }" });
      mkdirSync(PASTA, { recursive: true });
      const lotes = [
        ...SECOES_FUNDACAO.map((s) => ({ id: s.id, prefixo: "fundacao" })),
        ...SECOES_COMPONENTES.map((s) => ({ id: s.id, prefixo: "componentes" })),
      ];
      for (const { id, prefixo } of lotes) {
        await page.locator(`#${id}`).screenshot({ path: resolve(PASTA, `${prefixo}-${id}-${vp.width}.png`), animations: "disabled" });
      }
    });

    test("não tem violações WCAG A/AA detectáveis pelo axe", async ({ page }) => {
      await abrir(page);
      const resultado = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const graves = resultado.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      const descrever = (vs: typeof resultado.violations) =>
        vs.map((v) => `${v.impact} ${v.id}: ${v.help} — ${v.nodes.map((n) => `${n.target.join(" ")} (${n.failureSummary ?? ""})`).join("; ")}`);
      expect(descrever(graves), "violações serious/critical").toEqual([]);
      expect(descrever(resultado.violations), "demais violações").toEqual([]);
    });
  });
}

test.describe("alvos de toque no celular", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("todo controle das seções de componentes e gráficos tem ao menos 44 px de altura", async ({ page }) => {
    await abrir(page);
    const pequenos = await page.evaluate((ids) => {
      const seletor = 'button, a[href], input, [role="combobox"], [role="tab"], [role="radio"]';
      return ids.flatMap((id) =>
        [...document.querySelectorAll<HTMLElement>(`#${id} :is(${seletor})`)]
          .filter((el) => !el.closest('[inert], [aria-hidden="true"]') && el.getClientRects().length > 0)
          // offsetHeight: tamanho de layout, sem o scale do estado "pressionado" forçado.
          .filter((el) => el.offsetHeight < 44)
          .map((el) => `#${id}: ${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30)}" ${el.offsetHeight} px`),
      );
    }, [...SECOES_COMPONENTES, ...SECOES_GRAFICOS].map((s) => s.id));
    expect(pequenos).toEqual([]);
  });
});

test.describe("teclado", () => {
  test("o anel de foco aparece ao navegar por teclado", async ({ page }) => {
    await abrir(page);
    await page.keyboard.press("Tab");
    const pular = page.getByRole("link", { name: "Pular para o conteúdo" });
    await expect(pular).toBeFocused();
    await expect(pular).toBeVisible();
    const botao = page.getByRole("button", { name: "Calcular posição" }).first();
    await botao.focus();
    const sombra = await botao.evaluate((el) => getComputedStyle(el).boxShadow);
    expect(sombra, "o botão focado deve ter anel (box-shadow) visível").not.toBe("none");
  });

  test("SegmentedControl troca com as setas", async ({ page }) => {
    await abrir(page);
    const grupo = page.getByRole("radiogroup", { name: "Escala do eixo" });
    await grupo.getByRole("radio", { name: "Linear" }).focus();
    // O Radix move o foco num setTimeout e só marca se a seta ainda estiver pressionada, como
    // acontece com uma pessoa; press() solta a tecla rápido demais.
    await page.keyboard.down("ArrowRight");
    await expect(grupo.getByRole("radio", { name: "Log" })).toBeChecked();
    await page.keyboard.up("ArrowRight");
    await expect(grupo.getByRole("radio", { name: "Log" })).toBeFocused();
  });

  test("UfSelect abre por teclado, filtra sem acento e escolhe com Enter", async ({ page }) => {
    await abrir(page);
    // O gatilho é um botão que abre um diálogo (popover); o combobox é a busca lá dentro.
    const combo = page.getByRole("button", { name: /^UF \(vazio\)/ });
    await expect(combo).toHaveAccessibleName("UF (vazio) Selecione a UF");
    await expect(combo).toHaveAttribute("aria-haspopup", "dialog");
    await combo.focus();
    await page.keyboard.press("Enter");
    await expect(combo).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("dialog", { name: "Escolher UF" })).toBeVisible();
    await page.keyboard.type("sao");
    await page.keyboard.press("Enter");
    await expect(combo).toHaveAttribute("aria-expanded", "false");
    await expect(combo).toContainText("São Paulo");
    await expect(combo).toHaveAccessibleName("UF (vazio) São Paulo SP");
    await expect(combo).toBeFocused();
    // Ao reabrir, a escolhida é anunciada como tal.
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "Escolher UF" }).getByRole("option", { name: /São Paulo \(selecionada\)/ })).toBeVisible();
  });

  test("Dialog prende o foco, fecha com Esc e devolve o foco ao gatilho", async ({ page }) => {
    await abrir(page);
    const gatilho = page.getByRole("button", { name: "Abrir diálogo" });
    await gatilho.click();
    const dialogo = page.getByRole("dialog", { name: "Limpar os dados preenchidos?" });
    await expect(dialogo).toBeVisible();
    await page.keyboard.press("Tab");
    expect(await dialogo.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialogo).toBeHidden();
    await expect(gatilho).toBeFocused();
  });

  test("MoneyInput aplica a máscara no navegador", async ({ page }) => {
    await abrir(page);
    const campo = page.getByLabel("Vazio", { exact: true });
    await campo.pressSequentially("1234567");
    await expect(campo).toHaveValue("1.234.567");
  });
});
