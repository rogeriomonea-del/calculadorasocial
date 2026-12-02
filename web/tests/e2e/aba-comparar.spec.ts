import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { comPerfil, filtrosDaUrl, PASTA, PERFIL_SESSAO, rotuloP, semRolagemHorizontal, semViolacoesAxe, topoSemFoco, vigiarRequisicoes } from "./apoio";

type Resposta = { camadas: { camada: string; resultados: { rotulo: string; resultado: { percentil: number | null } }[] }[] };

/** Posição de um perfil direto na API (pelo proxy da página). */
async function naApi(page: Page, perfil: Record<string, unknown>, filtros: Record<string, unknown> = {}) {
  const r = await page.request.post("/api/v1/posicao", { data: { perfil, filtros } });
  expect(r.ok()).toBe(true);
  const json = (await r.json()) as Resposta;
  return (camada: string, i = 0) => json.camadas.find((c) => c.camada === camada)!.resultados[i]!.resultado.percentil!;
}

/** "+5,92 pontos" como a tela escreve (NBSP antes da unidade). */
function rotuloDelta(delta: number): RegExp {
  const abs = (Math.round(Math.abs(delta) * 100) / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  return new RegExp(`${delta > 0 ? "\\+" : "−"}${abs}\\s+pontos?`);
}

function linha(page: Page, titulo: string) {
  return page.getByRole("region", { name: "Tabela de cenários por camada" }).locator("tr").filter({ hasText: titulo }).first();
}

test.describe("aba Comparar em 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

  test("perfil de referência: três cenários calculados pela API, diferença por camada, resumo, edição e filtros", async ({ page }) => {
    const vigia = vigiarRequisicoes(page);
    await comPerfil(page);
    await page.goto("/comparar");
    const main = page.getByRole("main");

    // Os números da tela são os da API: o perfil e os dois cenários derivados dele.
    const hoje = await naApi(page, PERFIL_SESSAO);
    const mais = await naApi(page, { ...PERFIL_SESSAO, renda_familiar_mensal: 13000, renda_pessoal_mensal: 7800 });
    const casal = await naApi(page, { ...PERFIL_SESSAO, pessoas_na_familia: 2 });
    expect(rotuloP(hoje("br_populacao_pc"))).toBe("P81,47");

    const pc = linha(page, "Renda domiciliar per capita na população");
    await expect(pc.locator("td").nth(0)).toContainText("P81,47", { timeout: 15_000 });
    await expect(pc.locator("td").nth(1)).toContainText(rotuloP(mais("br_populacao_pc")));
    await expect(pc.locator("td").nth(1)).toContainText(rotuloDelta(mais("br_populacao_pc") - hoje("br_populacao_pc")));
    await expect(pc.locator("td").nth(2)).toContainText(rotuloP(casal("br_populacao_pc")));
    await expect(pc.locator("td").nth(2)).toContainText(rotuloDelta(casal("br_populacao_pc") - hoje("br_populacao_pc")));
    // Os cabeçalhos dizem quem é quem; o universo e o ano vão junto da linha.
    const cabecalho = page.getByRole("region", { name: "Tabela de cenários por camada" }).locator("thead");
    await expect(cabecalho).toContainText("Eu hoje");
    await expect(cabecalho).toContainText("Eu com +30% de renda");
    await expect(cabecalho).toContainText("Casal");
    await expect(pc.getByRole("rowheader")).toContainText("Brasil · 2025");
    await expect(pc.getByRole("rowheader")).toContainText("entre residentes no Brasil e na UF");
    // Aviso junto do resultado (bens de 2021), e o mesmo valor nos três cenários.
    const bens = linha(page, "Bens e direitos declarados ao IRPF");
    await expect(bens.getByRole("rowheader")).toContainText("Dado de 2021, valor fiscal declarado.");
    await expect(bens.locator("td").nth(1)).toContainText("sem mudança");

    // Fonte do número, com dataset_id.
    await pc.getByRole("button", { name: "Fonte" }).click();
    await expect(page.getByRole("dialog", { name: /Fonte/ })).toContainText("IBGE_SIDRA_7438");
    await page.keyboard.press("Escape");

    // Resumo por template e gráfico com Ver dados.
    const resumo = main.getByRole("region", { name: "Em resumo" });
    await expect(resumo).toContainText("No cenário “Eu com +30% de renda”, a sua posição sobe em");
    await expect(resumo).toContainText("mesmo universo e do mesmo ano");
    const grafico = main.getByRole("figure", { name: /Percentil de cada cenário, por camada/ });
    await expect(grafico.getByRole("button", { name: "Ver dados" })).toBeVisible();

    // Editar um cenário: nova consulta à API, valores só no corpo do POST e no sessionStorage.
    await main.getByRole("button", { name: "Editar o cenário Eu com +30% de renda" }).click();
    const nome = main.getByLabel("Nome do cenário");
    await nome.fill("Promoção");
    const variacao = main.getByRole("spinbutton", { name: "Variação da renda (%)" });
    await variacao.fill("50");
    await variacao.press("Enter");
    const promo = await naApi(page, { ...PERFIL_SESSAO, renda_familiar_mensal: 15000, renda_pessoal_mensal: 9000 });
    await expect(cabecalho).toContainText("Promoção");
    await expect(pc.locator("td").nth(1)).toContainText(rotuloP(promo("br_populacao_pc")), { timeout: 15_000 });
    expect(vigia.posts.some((r) => (r.postData() ?? "").includes('"renda_familiar_mensal":15000'))).toBe(true);
    const salvo = await page.evaluate(() => sessionStorage.getItem("calculadora-social:cenarios:v1"));
    expect(JSON.parse(salvo!)[0]).toMatchObject({ nome: "Promoção", variacaoRenda: 50 });
    await page.reload();
    await expect(page.getByRole("region", { name: "Tabela de cenários por camada" }).locator("thead")).toContainText("Promoção", { timeout: 15_000 });

    // Filtros da aba: conceito de IR e modo de exibição, na URL.
    const filtros = page.getByRole("group", { name: "Filtros da aba" });
    const ir = linha(page, "Renda entre declarantes de IRPF");
    await expect(ir.locator("td").nth(0)).toContainText("P49,42");
    await filtros.getByRole("combobox", { name: "Conceito de renda (IR)" }).selectOption("RB1");
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ conceito: "RB1" });
    const rb1 = await naApi(page, PERFIL_SESSAO, { conceito_ir: "RB1" });
    await expect(ir.locator("td").nth(0)).toContainText(rotuloP(rb1("br_irpf")), { timeout: 15_000 });
    await filtros.getByRole("radio", { name: "Se fossem 100" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ conceito: "RB1", modo: "cem" });
    await expect(pc.locator("td").nth(0)).toContainText("à frente de 81 em 100");
    await filtros.getByRole("radio", { name: "Acima de N pessoas" }).click();
    await expect(main.getByText("Como contamos as pessoas")).toBeVisible();
    // declarantes da RFB (RB1): a contagem da API, não "em 100"
    await expect(ir.locator("td").nth(0)).toContainText(/à frente de [\d.,]+ (?:milhões de )?declarantes/);
    await filtros.getByRole("radio", { name: "Percentil" }).click();
    await filtros.getByRole("combobox", { name: "Conceito de renda (IR)" }).selectOption("RB4");
    await expect.poll(() => filtrosDaUrl(page)).toEqual({});

    // Remover e adicionar: até 3 cenários ao todo.
    await main.getByRole("button", { name: "Remover o cenário Casal" }).click();
    await expect(cabecalho).not.toContainText("Casal");
    await main.getByRole("button", { name: "Adicionar cenário" }).click();
    await expect(cabecalho).toContainText("Cenário 3");
    await expect(main.getByRole("button", { name: "Adicionar cenário" })).toHaveCount(0);

    expect(vigia.vazamentos).toEqual([]);
    expect(page.url()).not.toMatch(/10000|6000|800000|100000|15000/);
  });

  test("perfil vazio e perfil incompleto: o que preencher", async ({ page }) => {
    await page.goto("/comparar");
    await expect(page.getByRole("main").getByText("Preencha o perfil para comparar cenários")).toBeVisible();

    await page.getByRole("complementary", { name: "Seu perfil", exact: true }).getByLabel("Sua renda pessoal mensal").fill("6000");
    const pc = linha(page, "Renda domiciliar per capita na população");
    await expect(pc.locator("td").nth(0)).toContainText("Preencha renda familiar mensal e pessoas na família para ver isto.", { timeout: 15_000 });
    const pessoal = linha(page, "Renda pessoal na população de 14 anos ou mais");
    await expect(pessoal.locator("td").nth(0)).toContainText("P89,47");
  });

  test("erro parcial: um cenário falha, os outros aparecem e o erro diz o que faltou", async ({ page }) => {
    await page.route("**/api/v1/posicao", (rota) =>
      (rota.request().postData() ?? "").includes('"pessoas_na_familia":2') ? rota.abort("connectionrefused") : rota.continue(),
    );
    await comPerfil(page);
    await page.goto("/comparar");
    const main = page.getByRole("main");
    const casal = main.getByRole("region", { name: "Cenário: Casal" });
    await expect(casal.getByText("Não foi possível calcular este cenário", { exact: false })).toBeVisible({ timeout: 15_000 });
    const pc = linha(page, "Renda domiciliar per capita na população");
    await expect(pc.locator("td").nth(0)).toContainText("P81,47");
    await expect(pc.locator("td").nth(2)).toContainText("sem resultado");
    await expect(page.getByText("sem conexão com os dados")).toHaveCount(0);

    // Tentar de novo, com a rota de volta.
    await page.unroute("**/api/v1/posicao");
    await casal.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(pc.locator("td").nth(2)).toContainText("P90,34", { timeout: 15_000 });
  });
});

for (const vp of [
  { width: 1440, height: 900, escala: 2 },
  { width: 390, height: 844, escala: 1 },
] as const) {
  test.describe(`aba Comparar em ${vp.width}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.escala, reducedMotion: "reduce" });

    test("axe A/AA, sem rolagem horizontal, screenshot", async ({ page }) => {
      mkdirSync(PASTA, { recursive: true });
      await comPerfil(page);
      await page.goto("/comparar");
      await expect(page.getByRole("main").getByRole("region", { name: "Em resumo" })).toContainText("No cenário", { timeout: 15_000 });
      if (vp.width < 768) {
        // No celular, a tabela vira um bloco por linha.
        await expect(page.getByRole("main").getByText("P81,47").first()).toBeVisible();
      }
      await page.evaluate(() => document.fonts.ready);
      await semRolagemHorizontal(page);
      await semViolacoesAxe(page, `/comparar em ${vp.width}`);
      await page.getByRole("main").getByRole("button", { name: "Editar o cenário Casal" }).click();
      await semViolacoesAxe(page, `/comparar editando um cenário em ${vp.width}`);
      await page.getByRole("main").getByRole("button", { name: "Editar o cenário Casal" }).click();
      await page.mouse.move(0, 0);
      await topoSemFoco(page, "aside");
      await page.screenshot({ path: resolve(PASTA, `comparar-${vp.width}.png`), fullPage: true, animations: "disabled" });
    });
  });
}
