import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { comPerfil, filtrosDaUrl, PASTA, posicaoNaApi, rotuloP, semRolagemHorizontal, semViolacoesAxe, topoSemFoco, vigiarRequisicoes } from "./apoio";
import { formatarInteiroCompacto } from "../../lib/format";

const BENS = "Bens e direitos declarados";
const EUA = "Patrimônio líquido entre famílias americanas";
const CURVA = "Bens e direitos declarados — curva de distribuição";
const IDADE = "Patrimônio líquido mediano por idade nos EUA, e o seu";

async function percentil(page: Page, camada: string, filtros: Record<string, unknown> = {}) {
  const api = await posicaoNaApi(page, filtros);
  return api.camadas.find((c) => c.camada === camada)!.resultados[0]!.resultado.percentil!;
}

test.describe("aba Patrimônio em 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

  test("perfil de referência: bens 2021 com aviso, bens/dívidas/líquido, SCF por idade, conferidos na API", async ({ page }) => {
    const vigia = vigiarRequisicoes(page);
    const porFaixa: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/distribuicoes/eua_patrimonio")) porFaixa.push(r.url());
    });
    await comPerfil(page);
    await page.goto("/patrimonio");
    const main = page.getByRole("main");
    expect(rotuloP(await percentil(page, "br_patrimonio_fiscal"))).toBe("P85,2");
    const bens = main.getByRole("article", { name: BENS });
    await expect(bens.getByText("P85,2", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(bens).toContainText("Dado de 2021, valor fiscal declarado.");
    await expect(main.getByText("Bens declarados ao IRPF em 2021: valor fiscal")).toBeVisible();

    const valores = main.getByRole("region", { name: "Bens, dívidas e patrimônio líquido" });
    await expect(valores).toContainText("R$ 800.000");
    await expect(valores).toContainText("R$ 100.000");
    await expect(valores).toContainText("R$ 700.000");
    const eua = await percentil(page, "eua_patrimonio");
    await expect(valores).toContainText(`Nos EUA, em dólares: ${rotuloP(eua)} (2025)`);
    await expect(main.getByRole("article", { name: EUA }).getByText(rotuloP(eua), { exact: true }).first()).toBeVisible();
    await expect(main.getByText("Outro país, outro conceito, outra moeda")).toBeVisible();
    await expect(main.getByRole("article", { name: "Médias de bens e dívidas dos declarantes" })).toContainText("não são percentis");

    const curva = main.getByRole("figure", { name: CURVA });
    await expect(curva).toContainText("entre declarantes de IRPF com bens > 0 (ano-calendário 2021)");
    await curva.getByRole("button", { name: "Fonte" }).click();
    await expect(page.getByRole("dialog", { name: /Fonte/ })).toContainText("RFB_BENS_CENTIS_T3");
    await page.keyboard.press("Escape");
    const idade = main.getByRole("figure", { name: IDADE });
    await idade.getByRole("button", { name: "Ver dados" }).click();
    const dados = idade.getByRole("region", { name: /Dados/ });
    await expect(dados).toContainText("Você (bens menos dívidas, em US$ PPC) (destaque)");
    // as seis medianas vêm de uma chamada só a /referencias (a mediana publicada), não de seis /distribuicoes
    const r = await page.request.get("/api/v1/referencias/eua_patrimonio");
    expect(r.ok()).toBe(true);
    const ref = (await r.json()) as { series: { estatistica: string; pontos: { faixa_idade: string; valor: number }[] }[] };
    const mediana = ref.series.find((s) => s.estatistica === "mediana")!;
    for (const faixa of ["<35", "35-44", "75+"]) {
      const valor = mediana.pontos.find((p) => p.faixa_idade === faixa)!.valor;
      await expect(dados).toContainText(formatarInteiroCompacto(valor));
    }
    await expect(dados).toContainText("Mediana, famílias com chefe de 35 a 44 anos");
    await expect(idade).toContainText("Mediana publicada de cada faixa etária");
    expect(porFaixa.filter((u) => u.includes("faixa_etaria"))).toEqual([]);
    expect(vigia.vazamentos).toEqual([]);
  });

  test("cada filtro da aba muda a URL e o conteúdo", async ({ page }) => {
    await comPerfil(page);
    await page.goto("/patrimonio");
    const main = page.getByRole("main");
    const filtros = page.getByRole("group", { name: "Filtros da aba" });
    const bens = main.getByRole("article", { name: BENS });
    await expect(bens.getByText("P85,2", { exact: true }).first()).toBeVisible({ timeout: 15_000 });

    const p2015 = await percentil(page, "br_patrimonio_fiscal", { ano: 2015 });
    await filtros.getByRole("combobox", { name: "Ano" }).selectOption("2015");
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ ano: "2015" });
    await expect(bens.getByText(rotuloP(p2015), { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(bens).toContainText("Dado de 2015, valor fiscal declarado.");
    // O SCF não depende do ano dos bens.
    await expect(main.getByRole("article", { name: EUA })).toContainText("(2025)");
    await filtros.getByRole("combobox", { name: "Ano" }).selectOption("");

    await filtros.getByRole("combobox", { name: "Faixa etária (EUA)" }).selectOption("45-54");
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ faixa: "45-54" });
    await expect(main.getByRole("figure", { name: IDADE })).toContainText("faixa escolhida: 45 a 54 anos");
    await expect(main.getByRole("region", { name: "Em resumo" })).toContainText("famílias americanas com chefe de 45 a 54 anos");
    // o resumo não repete as posições que os cartões já mostram
    await expect(main.getByRole("region", { name: "Em resumo" })).not.toContainText("Seus bens e direitos estão");
    await expect(main.getByRole("region", { name: "Em resumo" })).not.toContainText("Seu patrimônio líquido, convertido");
    // a posição do SCF sai na faixa escolhida (filtros.recorte.faixa_etaria), não na da idade do perfil
    const scf = (await posicaoNaApi(page, { recorte: { faixa_etaria: "45-54" } })).camadas.find((c) => c.camada === "eua_patrimonio")!.resultados[1]!;
    expect(scf.rotulo).toBe("famílias com chefe de 45-54 anos");
    const pct = `${(Math.round(scf.resultado.percentil! * 10) / 10).toLocaleString("pt-BR")}%`;
    await expect(main.getByRole("article", { name: EUA })).toContainText(`acima de ${pct} das famílias americanas com chefe de 45-54 anos`, { timeout: 15_000 });

    await filtros.getByRole("radio", { name: "Linear" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toMatchObject({ escala: "linear" });
    await expect(main.getByRole("figure", { name: CURVA }).getByRole("radio", { name: "Linear" })).toBeChecked();

    await filtros.getByRole("radio", { name: "Se fossem 100" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toMatchObject({ modo: "cem" });
    await expect(bens).toContainText("você estaria à frente de 85 deles");
  });

  test("perfil incompleto: sem bens, as posições dizem o que preencher", async ({ page }) => {
    await comPerfil(page, { renda_pessoal_mensal: 6000, idade: 35, sexo: "masculino" });
    await page.goto("/patrimonio");
    const main = page.getByRole("main");
    await expect(main.getByRole("article", { name: BENS })).toContainText("Preencha bens e direitos para ver isto.", { timeout: 15_000 });
    await expect(main.getByRole("figure", { name: CURVA }).getByRole("button", { name: "Ver dados" })).toBeVisible();
  });

  test("erro parcial: sem /distribuicoes e /referencias, curva e idades oferecem tentar de novo e a posição aparece", async ({ page }) => {
    await page.route("**/api/v1/distribuicoes/**", (rota) => rota.abort("connectionrefused"));
    await page.route("**/api/v1/referencias/**", (rota) => rota.abort("connectionrefused"));
    await comPerfil(page);
    await page.goto("/patrimonio");
    const main = page.getByRole("main");
    await expect(main.getByRole("figure", { name: CURVA }).getByRole("button", { name: "Tentar de novo" })).toBeVisible({ timeout: 15_000 });
    await expect(main.getByRole("figure", { name: IDADE }).getByRole("button", { name: "Tentar de novo" })).toBeVisible();
    await expect(main.getByRole("article", { name: BENS }).getByText("P85,2", { exact: true }).first()).toBeVisible();
    await page.unroute("**/api/v1/distribuicoes/**");
    await page.unroute("**/api/v1/referencias/**");
    await main.getByRole("figure", { name: IDADE }).getByRole("button", { name: "Tentar de novo" }).click();
    await expect(main.getByRole("figure", { name: IDADE }).getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
  });
});

for (const vp of [
  { width: 1440, height: 900, escala: 2 },
  { width: 390, height: 844, escala: 1 },
] as const) {
  test.describe(`aba Patrimônio em ${vp.width}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.escala, reducedMotion: "reduce" });

    test("axe A/AA, sem rolagem horizontal, screenshot", async ({ page }) => {
      mkdirSync(PASTA, { recursive: true });
      await comPerfil(page);
      await page.goto("/patrimonio");
      const main = page.getByRole("main");
      await expect(main.getByRole("article", { name: BENS }).getByText("P85,2", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
      await expect(main.getByRole("figure", { name: IDADE }).getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
      await expect(main.getByRole("figure", { name: CURVA }).getByRole("button", { name: "Ver dados" })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await semRolagemHorizontal(page);
      await semViolacoesAxe(page, `/patrimonio em ${vp.width}`);
      await topoSemFoco(page, "aside");
      await page.screenshot({ path: resolve(PASTA, `patrimonio-${vp.width}.png`), fullPage: true, animations: "disabled" });
    });
  });
}
