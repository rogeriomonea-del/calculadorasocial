import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function abrir(page: Page) {
  await page.goto("/_design");
  await page.locator("[inert]").first().waitFor({ state: "attached" });
  await page.evaluate(() => document.fonts.ready);
}

/** Descreve o elemento focado: posição, tamanho e se está dentro do header. */
async function focado(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return null;
    const r = el.getBoundingClientRect();
    const header = document.querySelector("header.sticky");
    return {
      nome: `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`,
      topo: r.top,
      base: r.bottom,
      largura: r.width,
      altura: r.height,
      noHeader: !!header?.contains(el),
      alturaHeader: header?.getBoundingClientRect().bottom ?? 0,
    };
  });
}

for (const vp of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
] as const) {
  test.describe(`foco em ${vp.width}`, () => {
    test.use({ viewport: vp, reducedMotion: "reduce" });

    test("Shift+Tab por /_design: nenhum foco escondido pelo header fixo nem parada invisível", async ({ page }) => {
      await abrir(page);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.locator("footer, main").last().evaluate((el) => {
        const alvo = document.createElement("span");
        alvo.tabIndex = -1;
        el.appendChild(alvo);
        alvo.focus();
      });
      const escondidos: string[] = [];
      const invisiveis: string[] = [];
      for (let i = 0; i < 600; i++) {
        await page.keyboard.press("Shift+Tab");
        const f = await focado(page);
        if (!f) break;
        if (f.nome.includes("Pular para o conteúdo")) break;
        if (!f.noHeader && f.base <= f.alturaHeader + 1) escondidos.push(f.nome);
        if (f.largura <= 2 || f.altura <= 2) invisiveis.push(f.nome);
        // Fecha o que o foco tenha aberto (tooltip, popover) para seguir pela página.
        if (await page.locator("[data-radix-popper-content-wrapper]").count()) await page.keyboard.press("Escape");
      }
      expect(escondidos, "focos totalmente sob o header").toEqual([]);
      expect(invisiveis, "paradas de Tab sem área visível").toEqual([]);
    });
  });
}

test.describe("teclado: o foco nunca cai no body", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("NumberStepper: Enter no Diminuir até o mínimo mantém o foco no botão", async ({ page }) => {
    await abrir(page);
    const campo = page.getByRole("spinbutton", { name: "Pessoas na família" });
    const id = await campo.getAttribute("id");
    const diminuir = page.locator(`button[aria-label="Diminuir"][aria-controls="${id}"]`);
    await diminuir.focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press("Enter");
    await expect(campo).toHaveAttribute("aria-valuenow", "1");
    await expect(diminuir).toBeFocused();
    await expect(diminuir).toHaveAttribute("aria-disabled", "true");
  });

  test("Paleta: Esc devolve o foco a quem abriu (botão e Ctrl+K)", async ({ page }) => {
    await abrir(page);
    const abrirPaleta = page.getByRole("button", { name: /Abrir paleta/ });
    await abrirPaleta.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "Paleta de comandos" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(abrirPaleta).toBeFocused();

    const outro = page.getByRole("button", { name: "Calcular posição" }).first();
    await outro.focus();
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("dialog", { name: "Paleta de comandos" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(outro).toBeFocused();
  });

  test("Remover um chip leva o foco ao chip vizinho", async ({ page }) => {
    await abrir(page);
    const remover = page.getByRole("button", { name: "Remover filtro 25 a 34 anos" });
    await remover.focus();
    await page.keyboard.press("Enter");
    await expect(remover).toHaveCount(0);
    const nome = await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.tagName);
    expect(nome).toMatch(/^Remover filtro /);
  });

  test("Definição de PPC abre por teclado e continua aberta", async ({ page }) => {
    await abrir(page);
    const gatilho = page.getByRole("button", { name: "O que é PPC?" }).first();
    await gatilho.focus();
    await page.keyboard.press("Enter");
    const painel = page.getByText("Paridade do poder de compra: converte moedas pelo custo de vida, não pelo câmbio.");
    await expect(painel).toBeVisible();
    await page.waitForTimeout(300);
    await expect(painel).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(gatilho).toBeFocused();
  });

  test("Busca do cmdk mostra anel de foco", async ({ page }) => {
    await abrir(page);
    const busca = page.getByRole("combobox", { name: "Buscar comando" }).first();
    await busca.focus();
    const anel = await busca.evaluate((el) => {
      const wrapper = el.closest("[cmdk-input-wrapper]") as HTMLElement;
      return getComputedStyle(wrapper).boxShadow;
    });
    expect(anel).not.toBe("none");
  });
});

test.describe("UfSelect para leitor de tela", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("aria-activedescendant acompanha a opção realçada", async ({ page }) => {
    await abrir(page);
    const gatilho = page.getByRole("button", { name: /^UF \(vazio\)/ });
    await gatilho.click();
    const busca = page.getByRole("combobox", { name: "Buscar UF" }).last();
    await busca.pressSequentially("par");
    const confere = () =>
      busca.evaluate((el) => {
        const realcada = el.closest("[cmdk-root]")?.querySelector('[cmdk-item][data-selected="true"]');
        return { ativo: el.getAttribute("aria-activedescendant"), realcada: realcada?.id ?? null };
      });
    await expect.poll(async () => {
      const c = await confere();
      return c.realcada !== null && c.ativo === c.realcada;
    }).toBe(true);
    await busca.fill("");
    await expect.poll(async () => {
      const c = await confere();
      return c.ativo === c.realcada;
    }).toBe(true);
  });

  test("busca sem resultado é anunciada numa região de status", async ({ page }) => {
    await abrir(page);
    await page.getByRole("button", { name: /^UF \(vazio\)/ }).click();
    await page.getByRole("combobox", { name: "Buscar UF" }).last().pressSequentially("xyz");
    const dialogo = page.getByRole("dialog", { name: "Escolher UF" });
    await expect(dialogo.getByRole("status")).toHaveText(/Nenhuma UF encontrada/);
  });
});

test.describe("axe com sobreposições abertas e regras de boas práticas", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  const REGRAS = ["landmark-unique", "aria-dialog-name", "region"] as const;

  async function semViolacoes(page: Page) {
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
    return r.violations
      .filter((v) => (REGRAS as readonly string[]).includes(v.id) || v.impact === "serious" || v.impact === "critical")
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`);
  }

  test("página fechada", async ({ page }) => {
    await abrir(page);
    expect(await semViolacoes(page)).toEqual([]);
  });

  test("UfSelect aberto", async ({ page }) => {
    await abrir(page);
    await page.getByRole("button", { name: /^UF \(vazio\)/ }).click();
    expect(await semViolacoes(page)).toEqual([]);
  });

  test("Exportar aberto", async ({ page }) => {
    await abrir(page);
    const exportar = page.getByRole("button", { name: "Exportar" }).first();
    await exportar.scrollIntoViewIfNeeded();
    await exportar.click();
    expect(await semViolacoes(page)).toEqual([]);
  });
});

test.describe("reflow", () => {
  test.use({ viewport: { width: 320, height: 700 } });

  test("em 320 px o documento não rola na horizontal", async ({ page }) => {
    await abrir(page);
    const largura = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(largura).toBeLessThanOrEqual(320);
  });
});

test.describe("alvos de toque do header no celular", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("links e botões do header com ao menos 44 px de altura", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("banner").getByRole("button", { name: /Buscar/ })).toBeVisible();
    // o cabeçalho do produto não leva à vitrine interna: só a marca (Resumo) e "Buscar"
    await expect(page.getByRole("navigation", { name: "Principal" })).toHaveCount(0);
    const alturas = await page
      .getByRole("banner")
      .locator("a, button")
      .evaluateAll((els) => els.map((el) => (el as HTMLElement).offsetHeight));
    expect(alturas.length).toBeGreaterThan(1);
    for (const a of alturas) expect(a).toBeGreaterThanOrEqual(44);
  });
});
