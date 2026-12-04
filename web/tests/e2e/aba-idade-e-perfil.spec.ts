import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { comPerfil, filtrosDaUrl, PASTA, PERFIL_SESSAO, posicaoNaApi, rotuloP, semRolagemHorizontal, semViolacoesAxe, topoSemFoco, vigiarRequisicoes } from "./apoio";
import { formatarInteiroCompacto } from "../../lib/format";

const PC = "Renda domiciliar per capita";
const PESSOAL = "Renda pessoal";
const REFERENCIA = "Médias de renda por idade e sexo (referência)";
const CICLO = "Sua posição ao longo do ciclo de vida";
const REF_IDADE = "Rendimento total médio dos declarantes por faixa etária";
const CURVA = "Distribuição da renda na sua célula (faixa etária, sexo e UF)";

/** Percentil condicional do perfil de referência (com idade/sexo trocados) direto na API. */
async function condicional(page: Page, medida: string, perfil: Partial<typeof PERFIL_SESSAO> = {}, filtros: Record<string, unknown> = {}) {
  const r = await page.request.post("/api/v1/posicao", { data: { perfil: { ...PERFIL_SESSAO, escolaridade: undefined, ...perfil }, filtros } });
  expect(r.ok()).toBe(true);
  const api = (await r.json()) as { camadas: { camada: string; resultados: { rotulo: string; resultado: { percentil: number } }[] }[] };
  const item = api.camadas.find((c) => c.camada === "br_condicional")!.resultados.find((i) => i.rotulo.startsWith(medida))!;
  return { rotulo: item.rotulo, percentil: item.resultado.percentil };
}

test.describe("aba Idade e perfil em 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

  test("perfil de referência: percentil condicional, referências, ciclo de vida e curva da célula, conferidos na API", async ({ page }) => {
    const vigia = vigiarRequisicoes(page);
    await comPerfil(page);
    await page.goto("/idade-e-perfil");
    const main = page.getByRole("main");
    const api = await condicional(page, "renda domiciliar per capita");
    expect(api.rotulo).toBe("renda domiciliar per capita — 35-44 anos, masculino, São Paulo");
    const pc = main.getByRole("article", { name: PC });
    await expect(pc.getByText(rotuloP(api.percentil), { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(pc).toContainText("entre residentes da mesma faixa etária, sexo e UF · renda domiciliar per capita — 35-44 anos, masculino, São Paulo");
    await expect(pc).toContainText("2025");
    await pc.getByRole("button", { name: "Fonte" }).click();
    await expect(page.getByRole("dialog", { name: /Fonte/ })).toContainText("IBGE_PNADC_2025_RDPC");
    await page.keyboard.press("Escape");
    // tamanho da célula: entrevistas e população expandida, como a API os devolve
    const cel = (await posicaoNaApi(page)).camadas
      .find((c) => c.camada === "br_condicional")!
      .resultados.find((r) => r.rotulo.startsWith("renda domiciliar per capita")) as unknown as { populacao: { n_amostra: number; total: number } };
    expect(cel.populacao.n_amostra).toBeGreaterThan(100);
    await expect(main.getByTestId("tamanho-celula")).toContainText(
      `Tamanho da célula: ${cel.populacao.n_amostra.toLocaleString("pt-BR")} pessoas entrevistadas na PNAD Contínua 2025, que representam ${(Math.round(cel.populacao.total / 1e5) / 10).toLocaleString("pt-BR")} milh`,
    );

    const ref = main.getByRole("article", { name: REFERENCIA });
    await expect(ref).toContainText("não são percentis");
    await expect(ref).toContainText("média de rendimento total, Brasil, 31-40 anos, masculino");
    await expect(ref).toContainText("mediana do rendimento anual dos adultos, Brasil, masculino");
    await expect(ref).not.toContainText("bens e direitos");

    const ciclo = main.getByRole("figure", { name: CICLO });
    await expect(ciclo).toContainText("35 a 44 anos (a sua)", { timeout: 15_000 });
    await expect(ciclo).toContainText(rotuloP(api.percentil));
    await ciclo.getByRole("button", { name: "Ver dados" }).click();
    await expect(ciclo.getByRole("region", { name: /Dados/ }).getByRole("row")).toHaveCount(8);
    await expect(main.getByRole("region", { name: "Em resumo" })).toContainText("Com a mesma renda domiciliar per capita, a sua posição seria mais alta");

    const curva = main.getByRole("figure", { name: CURVA });
    await expect(curva).toContainText("entre homens de 35 a 44 anos residentes da UF São Paulo", { timeout: 15_000 });
    await expect(curva.getByRole("button", { name: "Ver dados" })).toBeVisible();
    expect(vigia.vazamentos).toEqual([]);
  });

  test("cada filtro da aba muda a URL e o conteúdo", async ({ page }) => {
    await comPerfil(page);
    await page.goto("/idade-e-perfil");
    const main = page.getByRole("main");
    const filtros = page.getByRole("group", { name: "Filtros da aba" });
    const pc = main.getByRole("article", { name: PC });
    const p = await condicional(page, "renda domiciliar per capita");
    await expect(pc.getByText(rotuloP(p.percentil), { exact: true }).first()).toBeVisible({ timeout: 15_000 });

    const pessoal = await condicional(page, "renda pessoal");
    await filtros.getByRole("radio", { name: "Pessoal" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ unidade: "pessoal" });
    await expect(main.getByRole("article", { name: PESSOAL }).getByText(rotuloP(pessoal.percentil), { exact: true }).first()).toBeVisible({ timeout: 15_000 });

    await filtros.getByRole("radio", { name: "Domiciliar" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ unidade: "domiciliar" });
    await expect(main.getByRole("article", { name: "Renda domiciliar total" })).toContainText("sem a renda domiciliar total");
    await expect(main.getByRole("figure", { name: CICLO })).toContainText("Sem renda domiciliar total por idade");
    await filtros.getByRole("radio", { name: "Per capita" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({});

    // A faixa escolhida vai como recorte direto (filtros.recorte.faixa_etaria), não como uma idade inventada.
    const p45 = await condicional(page, "renda domiciliar per capita", {}, { recorte: { faixa_etaria: "45-54" } });
    expect(p45.rotulo).toBe("renda domiciliar per capita — 45-54 anos, masculino, São Paulo");
    await filtros.getByRole("combobox", { name: "Faixa etária" }).selectOption("45-54");
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ faixa: "45-54" });
    await expect(pc.getByText(rotuloP(p45.percentil), { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(pc).toContainText("45-54 anos, masculino, São Paulo");
    await expect(main.getByText("Perfil hipotético")).toBeVisible();
    await expect(main.getByRole("figure", { name: CICLO })).toContainText("45 a 54 anos (a escolhida)");
    // as referências da Receita seguem o perfil (31-40 anos), e o aviso diz isso
    await expect(main.getByRole("article", { name: REFERENCIA })).toContainText("31-40 anos");
    await expect(main.getByText("As médias de referência da Receita continuam as da idade e do sexo do seu perfil.")).toBeVisible();
    await filtros.getByRole("combobox", { name: "Faixa etária" }).selectOption("");

    const fem = await condicional(page, "renda domiciliar per capita", { sexo: "feminino" });
    await filtros.getByRole("radio", { name: "Feminino" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ sexo: "feminino" });
    await expect(pc.getByText(rotuloP(fem.percentil), { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(pc).toContainText("35-44 anos, feminino, São Paulo");
    await expect(main.getByRole("article", { name: REFERENCIA })).toContainText("31-40 anos, masculino");
    await filtros.getByRole("radio", { name: "O do perfil" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({});

    // Ambos os sexos: a célula publicada da PNADC com homens e mulheres, pedida com recorte.sexo = "total".
    const ambos = await condicional(page, "renda domiciliar per capita", {}, { recorte: { sexo: "total" } });
    expect(ambos.rotulo).toBe("renda domiciliar per capita — 35-44 anos, ambos os sexos, São Paulo");
    expect(ambos.percentil).not.toBe(p.percentil);
    await filtros.getByRole("radio", { name: "Ambos" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ sexo: "total" });
    await expect(pc.getByText(rotuloP(ambos.percentil), { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(pc).toContainText("35-44 anos, ambos os sexos, São Paulo");
    await expect(main.getByText("homens e mulheres juntos da sua faixa etária")).toBeVisible();
    await expect(main.getByRole("figure", { name: CURVA })).toContainText("entre pessoas de 35 a 44 anos residentes da UF São Paulo", { timeout: 15_000 });
    await expect(main.getByRole("figure", { name: CICLO })).toContainText("ambos os sexos, São Paulo");
    await filtros.getByRole("radio", { name: "O do perfil" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({});

    await filtros.getByRole("radio", { name: "Se fossem 100" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ modo: "cem" });
    await expect(pc).toContainText(`você estaria à frente de ${Math.floor(p.percentil)} deles`);
  });

  test("médias de todas as faixas etárias numa chamada a /referencias, conferidas na API, com a faixa do perfil marcada", async ({ page }) => {
    const pedidos: { url: string; metodo: string; corpo: string | null }[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/v1/referencias/")) pedidos.push({ url: r.url(), metodo: r.method(), corpo: r.postData() });
    });
    await comPerfil(page);
    await page.goto("/idade-e-perfil");
    const figura = page.getByRole("main").getByRole("figure", { name: REF_IDADE });
    await figura.getByRole("button", { name: "Ver dados" }).click({ timeout: 15_000 });
    const dados = figura.getByRole("region", { name: /Dados/ });
    const r = await page.request.get("/api/v1/referencias/benchmarks?sexo=masculino");
    expect(r.ok()).toBe(true);
    const ref = (await r.json()) as { series: { variavel: string; recorte_geo: string; pontos: { faixa_idade: string; valor: number }[] }[] };
    const renda = ref.series.find((s) => s.variavel === "rendimento_total" && s.recorte_geo === "Brasil")!;
    expect(renda.pontos.map((p) => p.faixa_idade)).toEqual(["0-18", "19-30", "31-40", "41-50", "51-60", "61-70", "71-80", "81+"]);
    for (const p of renda.pontos) await expect(dados).toContainText(formatarInteiroCompacto(p.valor));
    await expect(dados).toContainText("Média, declarantes de 31 a 40 anos, masculino (faixa do seu perfil)");
    await expect(figura).toContainText("faixa do seu perfil: 31 a 40 anos");
    await expect(figura).toContainText("não é percentil");
    expect(pedidos.length).toBe(1);
    // o sexo vem do perfil: vai no corpo de um POST, não na query
    expect(pedidos[0]?.metodo).toBe("POST");
    expect(new URL(pedidos[0]!.url).pathname).toBe("/api/v1/referencias/benchmarks");
    expect(new URL(pedidos[0]!.url).search).toBe("");
    expect(JSON.parse(pedidos[0]!.corpo ?? "{}")).toEqual({ sexo: "masculino" });
  });

  test("erro parcial: sem /referencias, as médias por idade oferecem tentar de novo e a posição aparece", async ({ page }) => {
    await page.route("**/api/v1/referencias/**", (rota) => rota.abort("connectionrefused"));
    await comPerfil(page);
    await page.goto("/idade-e-perfil");
    const main = page.getByRole("main");
    const figura = main.getByRole("figure", { name: REF_IDADE });
    await expect(figura.getByRole("button", { name: "Tentar de novo" })).toBeVisible({ timeout: 15_000 });
    const p = await condicional(page, "renda domiciliar per capita");
    await expect(main.getByRole("article", { name: PC }).getByText(rotuloP(p.percentil), { exact: true }).first()).toBeVisible();
    await page.unroute("**/api/v1/referencias/**");
    await figura.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(figura.getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
  });

  test("perfil incompleto: sem sexo e UF, a posição diz o que preencher", async ({ page }) => {
    await comPerfil(page, { renda_familiar_mensal: 10000, pessoas_na_familia: 3, idade: 35 });
    await page.goto("/idade-e-perfil");
    const main = page.getByRole("main");
    await expect(main.getByRole("article", { name: PC })).toContainText("Preencha sexo e UF para ver isto.", { timeout: 15_000 });
    await expect(main.getByRole("figure", { name: CICLO })).toContainText("Preencha sexo e UF para ver isto.");
    await expect(main.getByRole("figure", { name: CURVA })).toContainText("Sem célula para desenhar");
  });

  test("erro parcial: sem /distribuicoes, a curva oferece tentar de novo e as posições aparecem", async ({ page }) => {
    await page.route("**/api/v1/distribuicoes/**", (rota) => rota.abort("connectionrefused"));
    await comPerfil(page);
    await page.goto("/idade-e-perfil");
    const main = page.getByRole("main");
    const curva = main.getByRole("figure", { name: CURVA });
    await expect(curva.getByRole("button", { name: "Tentar de novo" })).toBeVisible({ timeout: 15_000 });
    const p = await condicional(page, "renda domiciliar per capita");
    await expect(main.getByRole("article", { name: PC }).getByText(rotuloP(p.percentil), { exact: true }).first()).toBeVisible();
    await expect(main.getByRole("figure", { name: CICLO }).getByRole("button", { name: "Ver dados" })).toBeVisible();
    await page.unroute("**/api/v1/distribuicoes/**");
    await curva.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(curva.getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
  });
});

for (const vp of [
  { width: 1440, height: 900, escala: 2 },
  { width: 390, height: 844, escala: 1 },
] as const) {
  test.describe(`aba Idade e perfil em ${vp.width}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.escala, reducedMotion: "reduce" });

    test("axe A/AA, sem rolagem horizontal, screenshot", async ({ page }) => {
      mkdirSync(PASTA, { recursive: true });
      await comPerfil(page);
      await page.goto("/idade-e-perfil");
      const main = page.getByRole("main");
      await expect(main.getByRole("figure", { name: CICLO }).getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
      await expect(main.getByRole("figure", { name: CURVA }).getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
      await expect(main.getByRole("article", { name: REFERENCIA })).toBeVisible();
      await expect(main.getByRole("figure", { name: REF_IDADE }).getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
      await page.evaluate(() => document.fonts.ready);
      await semRolagemHorizontal(page);
      await semViolacoesAxe(page, `/idade-e-perfil em ${vp.width}`);
      await topoSemFoco(page, "aside");
      await page.screenshot({ path: resolve(PASTA, `idade-e-perfil-${vp.width}.png`), fullPage: true, animations: "disabled" });
    });
  });
}
