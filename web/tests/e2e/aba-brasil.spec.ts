import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { comPerfil, filtrosDaUrl, PASTA, posicaoNaApi, rotuloP, semRolagemHorizontal, semViolacoesAxe, topoSemFoco, vigiarRequisicoes } from "./apoio";

const CARTAO_PC = "Renda domiciliar per capita";
const CARTAO_PESSOAL = "Renda pessoal (14 anos ou mais)";

function cartao(page: Page, nome: string) {
  return page.getByRole("main").getByRole("article", { name: nome });
}

test.describe("aba Brasil em 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

  test("perfil de referência: posições, curva, quanto falta, Lorenz e série, conferidos na API", async ({ page }) => {
    const vigia = vigiarRequisicoes(page);
    await comPerfil(page);
    await page.goto("/brasil");
    const main = page.getByRole("main");

    const api = await posicaoNaApi(page);
    const pc = api.camadas.find((c) => c.camada === "br_populacao_pc")!.resultados[0]!.resultado.percentil!;
    const pessoal = api.camadas.find((c) => c.camada === "br_populacao_pessoal")!.resultados[0]!.resultado.percentil!;
    expect([rotuloP(pc), rotuloP(pessoal)]).toEqual(["P81,5", "P89,5"]);
    await expect(cartao(page, CARTAO_PC).getByText("P81,5", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(cartao(page, CARTAO_PESSOAL).getByText("P89,5", { exact: true }).first()).toBeVisible();

    // Limiar do P90 direto da API menos o valor que a API usou (a renda per capita deflacionada até a
    // média de 2025): a diferença na tela é essa conta, sobre dois números da API.
    const dist = await (await page.request.get("/api/v1/distribuicoes/br_populacao_pc")).json();
    const p90 = dist.series[0].pontos.find((x: { percentil: number }) => x.percentil === 90).valor as number;
    const usado = (api.camadas.find((c) => c.camada === "br_populacao_pc")!.resultados[0] as unknown as { valor_usado: number }).valor_usado;
    const falta = Math.round(p90 - usado).toLocaleString("pt-BR");
    expect(falta).toBe("1.451");
    // P81,5: a meta do P75 já foi alcançada e não aparece
    const secaoFalta = main.getByRole("region", { name: "Quanto falta para P90 e P99" });
    await expect(secaoFalta).toContainText(`faltam R$ ${falta} por mês por pessoa`);
    await expect(secaoFalta).not.toContainText("P75");
    // o "Em resumo" não repete o "quanto falta"
    await expect(main.getByRole("region", { name: "Em resumo" })).not.toContainText("faltam");

    const curva = main.getByRole("figure", { name: "Curva de distribuição — Brasil" });
    await expect(curva).toContainText("entre residentes no Brasil · 2025");
    await expect(curva.getByRole("button", { name: "Ver dados" })).toBeVisible();
    await expect(curva.getByRole("button", { name: "Exportar" })).toBeVisible();
    // a PNAD Contínua não publica somas por faixa: sem seção de Lorenz só para dizer "indisponível"
    await expect(main.getByRole("figure", { name: /curva de Lorenz/ })).toHaveCount(0);
    const serie = main.getByRole("figure", { name: /A sua renda de hoje em cada ano/ });
    await expect(serie.getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
    await expect(main.getByRole("region", { name: "Em resumo" })).toContainText("Com o mesmo poder de compra, sua renda domiciliar per capita ficaria no");

    // Fonte da curva, com dataset_id.
    await curva.getByRole("button", { name: "Fonte" }).click();
    await expect(page.getByRole("dialog", { name: /Fonte/ })).toContainText("IBGE_SIDRA_7438");
    await page.keyboard.press("Escape");
    expect(vigia.vazamentos).toEqual([]);
  });

  test("cada filtro da aba muda a URL e o conteúdo", async ({ page }) => {
    await comPerfil(page);
    await page.goto("/brasil");
    const main = page.getByRole("main");
    const filtros = page.getByRole("group", { name: "Filtros da aba" });
    await expect(cartao(page, CARTAO_PC).getByText("P81,5", { exact: true }).first()).toBeVisible({ timeout: 15_000 });

    // Ano: posição em 2019 (a renda pessoal só tem 2025).
    const api2019 = await posicaoNaApi(page, { ano: 2019 });
    const pc2019 = api2019.camadas.find((c) => c.camada === "br_populacao_pc")!.resultados[0]!.resultado.percentil!;
    await filtros.getByRole("combobox", { name: "Ano" }).selectOption("2019");
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ ano: "2019" });
    await expect(cartao(page, CARTAO_PC).getByText(rotuloP(pc2019), { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(cartao(page, CARTAO_PESSOAL)).toContainText("Sem dados de 2019");
    await expect(main.getByRole("figure", { name: "Curva de distribuição — Brasil" })).toContainText("2019");
    await filtros.getByRole("combobox", { name: "Ano" }).selectOption("");
    await expect.poll(() => filtrosDaUrl(page)).toEqual({});

    // Recorte: UF (a do perfil, depois outra) e comparar UFs.
    await filtros.getByRole("radio", { name: "UF", exact: true }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ recorte: "uf" });
    await expect(main.getByRole("figure", { name: "Curva de distribuição — São Paulo" })).toBeVisible({ timeout: 15_000 });
    await filtros.getByRole("combobox", { name: "UF do recorte" }).selectOption("RJ");
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ recorte: "uf", uf: "RJ" });
    await expect(main.getByRole("figure", { name: "Curva de distribuição — Rio de Janeiro" })).toBeVisible({ timeout: 15_000 });
    await expect(cartao(page, CARTAO_PC)).toContainText("(Rio de Janeiro, 2025)");
    await filtros.getByRole("radio", { name: "Comparar UFs" }).click();
    await filtros.getByRole("combobox", { name: "UF 1 da comparação" }).selectOption("SP");
    await filtros.getByRole("combobox", { name: "UF 2 da comparação" }).selectOption("PE");
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ recorte: "comparar", uf: "RJ", ufs: "SP,PE" });
    await expect(cartao(page, CARTAO_PC)).toContainText("(Pernambuco, 2025)", { timeout: 15_000 });
    await expect(cartao(page, CARTAO_PC)).toContainText("(São Paulo, 2025)");
    await expect(main.getByText("A curva mostra o Brasil")).toBeVisible();
    await filtros.getByRole("radio", { name: "Brasil", exact: true }).click();

    // Unidade: pessoal (sem série histórica) e domiciliar (sem distribuição na API).
    await filtros.getByRole("radio", { name: "Pessoal" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toMatchObject({ unidade: "pessoal" });
    await expect(main.getByRole("heading", { name: "Distribuição da renda pessoal" })).toBeVisible();
    await expect(main.getByRole("figure", { name: /A sua renda de hoje em cada ano/ })).toContainText("Esta camada não tem série histórica", {
      timeout: 15_000,
    });
    await filtros.getByRole("radio", { name: "Domiciliar" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toMatchObject({ unidade: "domiciliar" });
    await expect(main.getByRole("figure", { name: /Curva de distribuição/ })).toContainText("Sem distribuição da renda domiciliar total");
    await filtros.getByRole("radio", { name: "Per capita" }).click();

    // Escala: o filtro da URL e o seletor do gráfico andam juntos.
    const curva = main.getByRole("figure", { name: "Curva de distribuição — Brasil" });
    await filtros.getByRole("radio", { name: "Log" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toMatchObject({ escala: "log" });
    await expect(curva.getByRole("radio", { name: "Log" })).toBeChecked();
    await curva.getByRole("radio", { name: "Linear" }).click();
    await expect.poll(() => filtrosDaUrl(page).escala).toBeUndefined();

    // Densidade e modo "100 pessoas".
    await main.getByRole("radio", { name: "Densidade" }).click();
    await expect(main.getByRole("figure", { name: "Densidade por faixas — Brasil" })).toBeVisible();
    await filtros.getByRole("radio", { name: "Se fossem 100" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toMatchObject({ modo: "cem" });
    await expect(main.getByRole("figure", { name: "Se os residentes fossem 100 pessoas — Brasil" })).toBeVisible();
    await expect(cartao(page, CARTAO_PC)).toContainText("você estaria à frente de 81 deles");
  });

  test("sem perfil: as distribuições aparecem sem o \"Você\", com um convite, e o PDF fica desligado", async ({ page }) => {
    await page.goto("/brasil");
    const main = page.getByRole("main");
    await expect(main.getByText("Preencha a renda para se ver na curva")).toBeVisible();
    const curva = main.getByRole("figure", { name: "Curva de distribuição — Brasil" });
    await expect(curva.getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
    await expect(curva).not.toContainText("Você");
    await expect(main.getByRole("heading", { name: "Sua posição na população" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Exportar PDF" })).toBeDisabled();
  });

  test("perfil incompleto: a camada que falta diz o que preencher", async ({ page }) => {
    await comPerfil(page, { renda_pessoal_mensal: 6000 });
    await page.goto("/brasil");
    await expect(cartao(page, CARTAO_PC)).toContainText("Preencha renda familiar mensal e pessoas na família para ver isto.", { timeout: 15_000 });
    await expect(cartao(page, CARTAO_PESSOAL).getByText("P89,5", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("main").getByRole("region", { name: "Quanto falta para P75, P90 e P99" })).toContainText(
      "Preencha renda familiar mensal e pessoas na família",
    );
  });

  test("erro parcial: sem /distribuicoes, a curva oferece tentar de novo e o resto aparece", async ({ page }) => {
    await page.route("**/api/v1/distribuicoes/**", (rota) => rota.abort("connectionrefused"));
    await comPerfil(page);
    await page.goto("/brasil");
    const main = page.getByRole("main");
    const curva = main.getByRole("figure", { name: /Curva de distribuição/ });
    await expect(curva.getByRole("button", { name: "Tentar de novo" })).toBeVisible({ timeout: 15_000 });
    await expect(cartao(page, CARTAO_PC).getByText("P81,5", { exact: true }).first()).toBeVisible();
    await expect(main.getByRole("figure", { name: /A sua renda de hoje em cada ano/ }).getByRole("button", { name: "Ver dados" })).toBeVisible();
    await expect(page.getByText("sem conexão com os dados")).toHaveCount(0);

    await page.unroute("**/api/v1/distribuicoes/**");
    await curva.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(main.getByRole("figure", { name: "Curva de distribuição — Brasil" }).getByRole("button", { name: "Ver dados" })).toBeVisible({
      timeout: 15_000,
    });
  });
});

for (const vp of [
  { width: 1440, height: 900, escala: 2 },
  { width: 390, height: 844, escala: 1 },
] as const) {
  test.describe(`aba Brasil em ${vp.width}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.escala, reducedMotion: "reduce" });

    test("axe A/AA, sem rolagem horizontal, screenshot", async ({ page }) => {
      mkdirSync(PASTA, { recursive: true });
      await comPerfil(page);
      await page.goto("/brasil");
      const main = page.getByRole("main");
      await expect(main.getByRole("article", { name: CARTAO_PC }).getByText("P81,5", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
      await expect(main.getByRole("figure", { name: "Curva de distribuição — Brasil" }).getByRole("button", { name: "Ver dados" })).toBeVisible();
      await expect(main.getByRole("figure", { name: /A sua renda de hoje em cada ano/ }).getByRole("button", { name: "Ver dados" })).toBeVisible({
        timeout: 15_000,
      });
      await page.evaluate(() => document.fonts.ready);
      await semRolagemHorizontal(page);
      await semViolacoesAxe(page, `/brasil em ${vp.width}`);
      await topoSemFoco(page, "aside");
      await page.screenshot({ path: resolve(PASTA, `brasil-${vp.width}.png`), fullPage: true, animations: "disabled" });
    });
  });
}
