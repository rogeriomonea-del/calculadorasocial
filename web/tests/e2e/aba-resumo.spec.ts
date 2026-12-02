import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { comPerfil, filtrosDaUrl, PASTA, posicaoNaApi, rotuloP, semRolagemHorizontal, semViolacoesAxe, topoSemFoco, vigiarRequisicoes } from "./apoio";

test.describe("aba Resumo em 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

  test("perfil de referência: posição principal, um resultado por camada, comparação, resumo e modos", async ({ page }) => {
    const vigia = vigiarRequisicoes(page);
    await comPerfil(page);
    await page.goto("/");
    const main = page.getByRole("main");
    const heroi = main.getByRole("article", { name: "Sua posição principal" });

    // Os números da tela são os da API (perfil de referência, ref. 10/2026).
    const api = await posicaoNaApi(page);
    const p = (camada: string, rotulo?: string) => {
      const c = api.camadas.find((x) => x.camada === camada)!;
      return (rotulo ? c.resultados.find((r) => r.rotulo === rotulo) : c.resultados[0])!.resultado.percentil!;
    };
    expect(rotuloP(p("br_populacao_pc"))).toBe("P81,5");
    await expect(heroi.getByText("P81,5", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(heroi).toContainText("acima de 81,5% dos residentes (Brasil, 2025)");
    await expect(heroi).toContainText("74,7% dos residentes (São Paulo, 2025)");
    for (const [titulo, camada, esperado] of [
      ["Renda pessoal na população de 14 anos ou mais", "br_populacao_pessoal", "P89,5"],
      ["Renda entre declarantes de IRPF", "br_irpf", "P49,4"],
      ["Bens e direitos declarados ao IRPF", "br_patrimonio_fiscal", "P85,2"],
      ["Renda familiar nos Estados Unidos", "eua_renda", "P25,8"],
      ["Bem-estar no mundo", "mundo_bem_estar", "P82,8"],
    ] as const) {
      expect(rotuloP(p(camada))).toBe(esperado);
      await expect(main.getByRole("article", { name: titulo }).getByText(esperado, { exact: true }).first()).toBeVisible();
    }
    // Avisos junto do resultado; benchmark é referência, não percentil.
    await expect(main.getByRole("article", { name: "Bens e direitos declarados ao IRPF" })).toContainText("Dado de 2021, valor fiscal declarado.");
    await expect(main.getByRole("article", { name: "Valores de referência" })).toContainText("não são percentis");
    // Resumo textual e comparação entre universos.
    await expect(main.getByRole("region", { name: "Em resumo" })).toContainText("9 de 9 camadas têm resultado com o seu perfil.");
    await expect(main.getByRole("region", { name: "Em resumo" })).toContainText("São universos diferentes");
    await expect(main.getByRole("region", { name: "Em resumo" })).not.toContainText("Sua renda domiciliar per capita está acima de");
    const compara = main.getByRole("figure", { name: /Os seus percentis em cada universo/ });
    await expect(compara).toContainText("universos diferentes");
    await expect(compara.getByRole("button", { name: "Ver dados" })).toBeVisible();

    // Fonte do número, com dataset_id e órgão.
    await heroi.getByRole("button", { name: "Fonte" }).click();
    const fonte = page.getByRole("dialog", { name: /Fonte/ });
    await expect(fonte).toContainText("IBGE_SIDRA_7438");
    await expect(fonte).toContainText("IBGE");
    await page.keyboard.press("Escape");

    // Os três modos de exibição, na URL.
    const filtros = page.getByRole("group", { name: "Filtros da aba" });
    await filtros.getByRole("radio", { name: "Se fossem 100" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ modo: "cem" });
    await expect(main.getByRole("figure", { name: /Se os residentes do Brasil fossem 100 pessoas/ })).toBeVisible();
    await expect(heroi).toContainText("você estaria à frente de 81 deles");
    await filtros.getByRole("radio", { name: "Acima de N" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ modo: "acima" });
    // A contagem é a da API: total do universo (PNAD Contínua 2025) e quantos ficam abaixo do perfil.
    const pop = (api.camadas.find((c) => c.camada === "br_populacao_pc")!.resultados[0] as unknown as {
      populacao: { total: number; abaixo: number; unidade: string };
    }).populacao;
    expect(pop.unidade).toBe("pessoas");
    const milhoes = (n: number) => `${(Math.round(n / 1e5) / 10).toLocaleString("pt-BR")} milhões`;
    await expect(heroi).toContainText(
      `Você está à frente de ${milhoes(pop.abaixo)} de pessoas em renda domiciliar per capita, de um total de ${milhoes(pop.total)} entre os residentes (Brasil, 2025).`,
    );
    await expect(main.getByText("Como contamos as pessoas")).toBeVisible();
    await filtros.getByRole("radio", { name: "Percentil" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({});
    await expect(main.getByText("Como contamos as pessoas")).toHaveCount(0);

    expect(vigia.vazamentos).toEqual([]);
  });

  test("perfil vazio e perfil incompleto: o que preencher", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("main").getByText("Preencha o perfil para ver a sua posição")).toBeVisible();

    await page.getByRole("complementary", { name: "Seu perfil", exact: true }).getByLabel("Sua renda pessoal mensal").fill("6000");
    const heroi = page.getByRole("main").getByRole("article", { name: "Sua posição principal" });
    await expect(heroi).toContainText("Preencha renda familiar mensal e pessoas na família para ver isto.", { timeout: 15_000 });
    await expect(page.getByRole("main").getByRole("article", { name: "Renda pessoal na população de 14 anos ou mais" })).toContainText("P89,5");
    await expect(page.getByRole("main").getByRole("article", { name: "Bens e direitos declarados ao IRPF" })).toContainText(
      "Preencha bens e direitos para ver isto.",
    );
    await expect(page.getByRole("main").getByRole("region", { name: "Em resumo" })).toContainText("2 de 9 camadas têm resultado");
  });

  test("erro parcial: sem o catálogo de fontes, os resultados aparecem sem alerta e o popover Fonte diz o que faltou", async ({ page }) => {
    await page.route("**/api/v1/metadados/fontes", (rota) => rota.abort("connectionrefused"));
    await comPerfil(page);
    await page.goto("/");
    const main = page.getByRole("main");
    await expect(main.getByRole("article", { name: "Sua posição principal" }).getByText("P81,5", { exact: true }).first()).toBeVisible({
      timeout: 15_000,
    });
    // falha secundária: nada de alerta no topo da página
    await expect(main.getByText("catálogo de fontes", { exact: false })).toHaveCount(0);
    await expect(page.getByText("sem conexão com os dados")).toHaveCount(0);
    // O botão Fonte segue com a referência que veio no resultado e avisa, dentro do popover, que o catálogo faltou.
    await main.getByRole("article", { name: "Sua posição principal" }).getByRole("button", { name: "Fonte" }).click();
    const dialogo = page.getByRole("dialog", { name: /Fonte/ });
    await expect(dialogo).toContainText("IBGE_SIDRA_7438");
    await expect(dialogo).toContainText("O catálogo de fontes não carregou agora");
  });
});

for (const vp of [
  { width: 1440, height: 900, escala: 2 },
  { width: 390, height: 844, escala: 1 },
] as const) {
  test.describe(`aba Resumo em ${vp.width}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.escala, reducedMotion: "reduce" });

    test("axe A/AA, sem rolagem horizontal, screenshot", async ({ page }) => {
      mkdirSync(PASTA, { recursive: true });
      await comPerfil(page);
      await page.goto("/");
      await expect(page.getByRole("main").getByRole("article", { name: "Sua posição principal" }).getByText("P81,5", { exact: true }).first()).toBeVisible({
        timeout: 15_000,
      });
      await expect(page.getByRole("main").getByRole("figure", { name: /Os seus percentis/ }).getByText("P82,8").first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await semRolagemHorizontal(page);
      await semViolacoesAxe(page, `/ em ${vp.width}`);
      await topoSemFoco(page, "aside");
      await page.screenshot({ path: resolve(PASTA, `resumo-${vp.width}.png`), fullPage: true, animations: "disabled" });
    });
  });
}
