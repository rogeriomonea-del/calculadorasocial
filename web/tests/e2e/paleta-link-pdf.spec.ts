import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

import { comPerfil, filtrosDaUrl, semViolacoesAxe, valoresNaUrl, vigiarRequisicoes } from "./apoio";

test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

test.describe("paleta de comandos", () => {
  test("Ctrl+K e o botão abrem; só teclado leva a aba, UF, conceito e fonte, mantendo os filtros; o foco volta", async ({ page }) => {
    await page.goto("/brasil?modo=cem");
    const buscar = page.getByRole("banner").getByRole("button", { name: "Buscar" });
    const paleta = page.getByRole("dialog", { name: "Buscar na calculadora" });

    // Pelo botão: abre com o foco na busca; Esc fecha e devolve o foco ao botão.
    await buscar.focus();
    await page.keyboard.press("Enter");
    await expect(paleta).toBeVisible();
    await expect(paleta.getByRole("combobox")).toBeFocused();
    await semViolacoesAxe(page, "paleta aberta");
    await page.keyboard.press("Escape");
    await expect(paleta).toHaveCount(0);
    await expect(buscar).toBeFocused();

    // Aba, com os filtros da página.
    await page.keyboard.press("Control+k");
    await page.keyboard.type("Mundo");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/mundo\?modo=cem$/);
    await expect(paleta).toHaveCount(0);
    await expect(buscar).toBeFocused();

    // UF: abre o recorte da UF na aba Por UF.
    await page.keyboard.press("Control+k");
    await page.keyboard.type("Pernambuco");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/por-uf\?/);
    expect(filtrosDaUrl(page)).toEqual({ modo: "cem", recorte: "uf", uf: "PE" });
    await expect(page.getByRole("group", { name: "Filtros da aba" }).getByRole("combobox", { name: "UF do recorte" })).toHaveValue("PE");

    // Conceito de IR, escolhido com as setas.
    await page.keyboard.press("Control+k");
    await page.keyboard.type("conceito RB");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/declarantes-ir\?/);
    expect(filtrosDaUrl(page)).toMatchObject({ conceito: "RB1" });

    // Fonte: leva à linha dela na Metodologia, focada.
    await page.keyboard.press("Control+k");
    await page.keyboard.type("IBGE_SIDRA_7438");
    await expect(paleta.getByRole("option", { name: /IBGE_SIDRA_7438/ })).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/metodologia.*#fonte-IBGE_SIDRA_7438$/);
    await expect(page.locator('tr[data-fonte="IBGE_SIDRA_7438"]').first()).toBeFocused({ timeout: 15_000 });
  });
});

test.describe("compartilhar", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  test("sem a caixa marcada o link leva só os filtros; quem abre não recebe o perfil", async ({ page, browser }) => {
    await comPerfil(page);
    await page.goto("/declarantes-ir?conceito=RB1");
    await page.getByRole("button", { name: "Compartilhar" }).click();
    const dialogo = page.getByRole("dialog", { name: "Compartilhar esta página" });
    const caixa = dialogo.getByRole("checkbox", { name: "Incluir meus valores" });
    await expect(caixa).not.toBeChecked();
    await expect(dialogo).toContainText("Renda familiar mensal: R$ 10.000");
    await semViolacoesAxe(page, "diálogo de compartilhar");
    const link = await dialogo.getByLabel("Link").inputValue();
    expect(new URL(link).pathname).toBe("/declarantes-ir");
    expect(new URL(link).search).toBe("?conceito=RB1");
    expect(link).not.toContain("#");
    await dialogo.getByRole("button", { name: "Copiar link" }).click();
    await expect(page.getByText("Link copiado")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

    const outro = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p2 = await outro.newPage();
    await p2.goto(link);
    await expect(p2.getByRole("group", { name: "Filtros da aba" }).getByRole("combobox", { name: "Conceito de renda (IR)" })).toHaveValue("RB1");
    await expect(p2.getByRole("complementary", { name: "Seu perfil", exact: true }).getByLabel("Renda familiar mensal")).toHaveValue("");
    await outro.close();
  });

  test("com “incluir meus valores” o link reidrata o perfil, e nenhuma requisição leva os valores", async ({ page, browser }) => {
    await comPerfil(page);
    await page.goto("/comparar?modo=cem");
    await page.getByRole("button", { name: "Compartilhar" }).click();
    const dialogo = page.getByRole("dialog", { name: "Compartilhar esta página" });
    await dialogo.getByRole("checkbox", { name: "Incluir meus valores" }).check();
    const link = await dialogo.getByLabel("Link").inputValue();
    const url = new URL(link);
    expect(url.search).toBe("?modo=cem");
    expect(url.hash).toMatch(/^#valores=/);
    expect(valoresNaUrl(link)).toEqual([]);
    await dialogo.getByRole("button", { name: "Copiar link com os valores" }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

    const outro = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p2 = await outro.newPage();
    const vigia = vigiarRequisicoes(p2);
    const urls: string[] = [];
    p2.on("request", (r) => urls.push(r.url()));
    await p2.goto(link);
    const painel = p2.getByRole("complementary", { name: "Seu perfil", exact: true });
    await expect(painel.getByLabel("Renda familiar mensal")).toHaveValue("10.000");
    await expect(painel.getByLabel("Bens e direitos")).toHaveValue("800.000");
    await expect(p2.getByText("Perfil aberto a partir do link")).toBeVisible();
    // O fragmento sai da barra de endereço; o perfil fica no sessionStorage, como o digitado.
    await expect.poll(() => new URL(p2.url()).hash).toBe("");
    expect(new URL(p2.url()).search).toBe("?modo=cem");
    expect(await p2.evaluate(() => sessionStorage.getItem("calculadora-social:perfil:v1"))).toContain('"renda_familiar_mensal":10000');
    await expect(p2.getByRole("region", { name: "Tabela de cenários por camada" }).getByText("à frente de 81 em 100").first()).toBeVisible({ timeout: 15_000 });
    expect(vigia.vazamentos).toEqual([]);
    expect(urls.filter((u) => u.includes("valores="))).toEqual([]);
    // Os valores só foram à API no corpo do POST.
    expect(vigia.posts.some((r) => (r.postData() ?? "").includes('"renda_familiar_mensal":10000'))).toBe(true);
    await outro.close();
  });
});

test.describe("relatório em PDF", () => {
  test("gerado no navegador sob demanda: PDF válido com resumo, camadas e fontes, sem requisição com os valores", async ({ page }) => {
    const vigia = vigiarRequisicoes(page);
    await comPerfil(page);
    await page.goto("/");
    await expect(page.getByRole("main").getByRole("article", { name: "Sua posição principal" }).getByText("P81,5").first()).toBeVisible({ timeout: 15_000 });

    const depois: { url: string; metodo: string; corpo: string }[] = [];
    page.on("request", (r) => depois.push({ url: r.url(), metodo: r.method(), corpo: r.postData() ?? "" }));
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exportar PDF" }).click()]);
    expect(download.suggestedFilename()).toBe("calculadora-social-relatorio.pdf");
    const pdf = readFileSync((await download.path())!).toString("latin1");
    expect(pdf.startsWith("%PDF-")).toBe(true);
    expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
    for (const trecho of ["Em resumo", "Resultados por camada", "P81,5", "P49,4", "IBGE_SIDRA_7438", "entre residentes no Brasil e na UF", "Dado de 2021"]) {
      expect(pdf, trecho).toContain(trecho);
    }
    await expect(page.getByText("Relatório gerado")).toBeVisible();

    // O gerador chega só agora (código sob demanda), e nada do que foi pedido leva os valores.
    expect(depois.some((r) => /\/_next\/static\/chunks\/.+\.js/.test(r.url))).toBe(true);
    expect(depois.filter((r) => r.metodo !== "GET")).toEqual([]);
    for (const r of depois) {
      expect(valoresNaUrl(r.url)).toEqual([]);
      expect(r.corpo).not.toMatch(/10000|800000/);
    }
    expect(vigia.vazamentos).toEqual([]);
  });

  test("sem perfil, o botão fica desligado e explica o que falta", async ({ page }) => {
    await page.goto("/metodologia");
    const botao = page.getByRole("button", { name: "Exportar PDF" });
    await expect(botao).toBeDisabled();
    await expect(botao).toHaveAttribute("title", "Preencha o perfil para gerar o relatório");
  });
});
