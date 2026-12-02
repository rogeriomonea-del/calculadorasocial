import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { comPerfil, filtrosDaUrl, PASTA, posicaoNaApi, rotuloP, semRolagemHorizontal, semViolacoesAxe, topoSemFoco, vigiarRequisicoes } from "./apoio";

const CURVA = "Curva de distribuição entre declarantes — Brasil";
const TOPO = "Zoom do topo: de P99 a P99,99 — Brasil";
const LORENZ = "Concentração da renda entre declarantes (curva de Lorenz) — Brasil";

/** Fatia do 1% do topo como a nota da Lorenz escreve ("25,1%"), direto da API. */
async function top1NaApi(page: Page, conceito: string): Promise<string> {
  const conc = await (await page.request.get(`/api/v1/concentracao/br_irpf?conceito=${conceito}`)).json();
  return `${(Math.round(conc.participacoes.top_1 * 10) / 10).toLocaleString("pt-BR")}%`;
}

async function irpfNaApi(page: Page, filtros: Record<string, unknown> = {}) {
  const api = await posicaoNaApi(page, filtros);
  return api.camadas.find((c) => c.camada === "br_irpf")!.resultados as unknown as {
    rotulo: string;
    valor_usado: number;
    resultado: { percentil: number | null; motivo: string | null };
  }[];
}

test.describe("aba Declarantes de IR em 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

  test("perfil de referência: Brasil e UF no RB4, renda anual, curva, topo, Lorenz e composição, conferidos na API", async ({ page }) => {
    const vigia = vigiarRequisicoes(page);
    await comPerfil(page);
    await page.goto("/declarantes-ir");
    const main = page.getByRole("main");
    const [brasil, sp] = await irpfNaApi(page);
    expect(rotuloP(brasil!.resultado.percentil!)).toBe("P49,4");
    await expect(main.getByRole("article", { name: "Brasil · conceito RB4" }).getByText("P49,4", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(main.getByRole("article", { name: "São Paulo · conceito RB4" }).getByText(rotuloP(sp!.resultado.percentil!), { exact: true }).first()).toBeVisible();
    await expect(main.getByText("O universo são os declarantes, não a população")).toBeVisible();
    await expect(main.getByRole("heading", { name: "Conceito RB4: Renda total declarada" })).toBeVisible();

    const anual = Math.round(brasil!.valor_usado).toLocaleString("pt-BR");
    await expect(main.getByRole("region", { name: "Renda mensal × anual" })).toContainText(`R$ ${anual} por ano (2024)`);
    await expect(main.getByRole("region", { name: "Renda mensal × anual" })).toContainText("R$ 6.000 por mês");

    const curva = main.getByRole("figure", { name: CURVA });
    await expect(curva).toContainText("Sem dados acima de P99,99");
    await expect(curva.getByRole("radio", { name: "Log" })).toBeChecked();
    await curva.getByRole("button", { name: "Fonte" }).click();
    await expect(page.getByRole("dialog", { name: /Fonte/ })).toContainText("RFB_CENTIS_AC2024_RB4");
    await page.keyboard.press("Escape");

    // Zoom do topo: o limiar do P99,99 na tabela é o da API.
    const dist = await (await page.request.get("/api/v1/distribuicoes/br_irpf?conceito=RB4&pontos=200")).json();
    const ultimo = dist.series[0].pontos.at(-1) as { percentil: number; valor: number };
    expect(ultimo.percentil).toBe(99.99);
    const topo = main.getByRole("figure", { name: TOPO });
    await topo.getByRole("button", { name: "Ver dados" }).click();
    await expect(topo.getByRole("region", { name: /Dados/ })).toContainText("P99,99 (limiar publicado)");
    // Lorenz do conceito escolhido: a fatia do 1% do topo é a da API, com a fonte do RB4.
    const lorenz = main.getByRole("figure", { name: LORENZ });
    await expect(lorenz).toContainText(`o 1% do topo, com ${await top1NaApi(page, "RB4")}`);
    await expect(lorenz).toContainText("conceito RB4");
    await lorenz.getByRole("button", { name: "Fonte" }).click();
    await expect(page.getByRole("dialog", { name: /Fonte/ })).toContainText("RFB_CENTIS_AC2024_RB4");
    await page.keyboard.press("Escape");
    // a calculadora não publica a composição por centil: sem gráfico só para dizer "indisponível"
    await expect(main.getByRole("figure", { name: "Composição da renda por centil" })).toHaveCount(0);
    await expect(main.getByRole("region", { name: "Em resumo" })).toContainText("o do P99,99, o último publicado");
    expect(vigia.vazamentos).toEqual([]);
  });

  test("cada filtro da aba muda a URL e o conteúdo", async ({ page }) => {
    await comPerfil(page);
    await page.goto("/declarantes-ir");
    const main = page.getByRole("main");
    const filtros = page.getByRole("group", { name: "Filtros da aba" });
    await expect(main.getByRole("article", { name: "Brasil · conceito RB4" }).getByText("P49,4", { exact: true }).first()).toBeVisible({ timeout: 15_000 });

    // Ano: só há 2024 nos centis da Receita.
    await expect(filtros.getByRole("combobox", { name: "Ano" }).locator("option")).toHaveText(["Mais recente (2024)"]);

    const [rb1] = await irpfNaApi(page, { conceito_ir: "RB1" });
    await filtros.getByRole("combobox", { name: "Conceito de renda (IR)" }).selectOption("RB1");
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ conceito: "RB1" });
    await expect(main.getByRole("article", { name: "Brasil · conceito RB1" }).getByText(rotuloP(rb1!.resultado.percentil!), { exact: true }).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(main.getByRole("article", { name: "São Paulo · conceito RB1" })).toContainText("A Receita só publica centis por UF no conceito RB4.");
    await expect(main.getByRole("heading", { name: /^Conceito RB1:/ })).toBeVisible();
    await expect(main.getByRole("figure", { name: LORENZ })).toContainText(`o 1% do topo, com ${await top1NaApi(page, "RB1")}`);

    await filtros.getByRole("radio", { name: "UF", exact: true }).click();
    await filtros.getByRole("combobox", { name: "UF do recorte" }).selectOption("RJ");
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ conceito: "RB1", recorte: "uf", uf: "RJ" });
    await expect(main.getByRole("figure", { name: /Curva de distribuição entre declarantes — Rio de Janeiro/ })).toContainText(
      "Sem distribuição para Rio de Janeiro no conceito RB1",
      { timeout: 15_000 },
    );
    await filtros.getByRole("combobox", { name: "Conceito de renda (IR)" }).selectOption("RB4");
    await expect(main.getByRole("article", { name: "Rio de Janeiro · conceito RB4" })).toContainText("(Rio de Janeiro, 2024)", { timeout: 15_000 });

    await filtros.getByRole("radio", { name: "Comparar UFs" }).click();
    await filtros.getByRole("combobox", { name: "UF 1 da comparação" }).selectOption("SP");
    await filtros.getByRole("combobox", { name: "UF 2 da comparação" }).selectOption("PE");
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ recorte: "comparar", uf: "RJ", ufs: "SP,PE" });
    await expect(main.getByRole("article", { name: "Pernambuco · conceito RB4" })).toContainText("(Pernambuco, 2024)", { timeout: 15_000 });
    await filtros.getByRole("radio", { name: "Brasil", exact: true }).click();

    // Escala: o padrão desta aba é log; linear vai para a URL e para o gráfico.
    await filtros.getByRole("radio", { name: "Linear" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toMatchObject({ escala: "linear" });
    await expect(main.getByRole("figure", { name: CURVA }).getByRole("radio", { name: "Linear" })).toBeChecked();

    await filtros.getByRole("radio", { name: "Se fossem 100" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toMatchObject({ modo: "cem" });
    await expect(main.getByRole("article", { name: "Brasil · conceito RB4" })).toContainText("você estaria à frente de 49 deles");
  });

  test("RB10 não é renda: a posição fica indisponível com o motivo; RB8 avisa que a medida não é a renda informada", async ({ page }) => {
    await comPerfil(page);
    await page.goto("/declarantes-ir?conceito=RB10");
    const main = page.getByRole("main");
    const brasil = main.getByRole("article", { name: "Brasil · conceito RB10" });
    await expect(brasil).toContainText("desconto simplificado, não por uma renda", { timeout: 15_000 });
    await expect(brasil).not.toContainText(/P\d/);
    await expect(main).not.toContainText("Sua renda pessoal anual está acima");

    await page.goto("/declarantes-ir?conceito=RB8");
    const rb8 = main.getByRole("article", { name: "Brasil · conceito RB8" });
    await expect(rb8).toContainText("não a renda informada", { timeout: 15_000 });
  });

  test("perfil incompleto: sem renda pessoal, a posição diz o que preencher", async ({ page }) => {
    await comPerfil(page, { renda_familiar_mensal: 10000, pessoas_na_familia: 3, uf: "SP" });
    await page.goto("/declarantes-ir");
    const main = page.getByRole("main");
    await expect(main.getByRole("article", { name: "Brasil · conceito RB4" })).toContainText("Preencha renda pessoal mensal para ver isto.", { timeout: 15_000 });
    await expect(main.getByRole("figure", { name: CURVA }).getByRole("button", { name: "Ver dados" })).toBeVisible();
  });

  test("erro parcial: sem /distribuicoes, curva e topo oferecem tentar de novo; a posição e a Lorenz aparecem", async ({ page }) => {
    await page.route("**/api/v1/distribuicoes/**", (rota) => rota.abort("connectionrefused"));
    await comPerfil(page);
    await page.goto("/declarantes-ir");
    const main = page.getByRole("main");
    await expect(main.getByRole("figure", { name: CURVA }).getByRole("button", { name: "Tentar de novo" })).toBeVisible({ timeout: 15_000 });
    await expect(main.getByRole("figure", { name: TOPO }).getByRole("button", { name: "Tentar de novo" })).toBeVisible();
    await expect(main.getByRole("article", { name: "Brasil · conceito RB4" }).getByText("P49,4", { exact: true }).first()).toBeVisible();
    await expect(main.getByRole("figure", { name: LORENZ }).getByRole("button", { name: "Ver dados" })).toBeVisible();
    await page.unroute("**/api/v1/distribuicoes/**");
    await main.getByRole("figure", { name: CURVA }).getByRole("button", { name: "Tentar de novo" }).click();
    await expect(main.getByRole("figure", { name: TOPO }).getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
  });
});

for (const vp of [
  { width: 1440, height: 900, escala: 2 },
  { width: 390, height: 844, escala: 1 },
] as const) {
  test.describe(`aba Declarantes de IR em ${vp.width}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.escala, reducedMotion: "reduce" });

    test("axe A/AA, sem rolagem horizontal, screenshot", async ({ page }) => {
      mkdirSync(PASTA, { recursive: true });
      await comPerfil(page);
      await page.goto("/declarantes-ir");
      const main = page.getByRole("main");
      await expect(main.getByRole("article", { name: "Brasil · conceito RB4" }).getByText("P49,4", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
      await expect(main.getByRole("figure", { name: TOPO }).getByRole("button", { name: "Ver dados" })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await semRolagemHorizontal(page);
      await semViolacoesAxe(page, `/declarantes-ir em ${vp.width}`);
      await topoSemFoco(page, "aside");
      await page.screenshot({ path: resolve(PASTA, `declarantes-ir-${vp.width}.png`), fullPage: true, animations: "disabled" });
    });
  });
}
