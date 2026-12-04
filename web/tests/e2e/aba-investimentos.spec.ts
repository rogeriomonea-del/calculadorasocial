import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { comPerfil, PASTA, PERFIL_SESSAO, semRolagemHorizontal, semViolacoesAxe, topoSemFoco, vigiarRequisicoes } from "./apoio";

const PERFIL_INVEST = { ...PERFIL_SESSAO, investimentos: 150000 };
/** A ordem na tela (a API devolve os itens noutra ordem). */
const CODIGOS = ["meses_de_renda", "fatia_liquida", "vs_media_da_sua_renda", "limiar_private", "eua_ativos_financeiros", "vs_media_top1"];
/** O que o usuário lê no número grande de cada item, para o perfil de referência com R$ 150 mil. */
const NUMEROS = ["25 meses", "18,8%", "1,21×", "R$ 4,9 mi", "P54", "1,2%"];
const MARCOS = ["Centil 50", "Centil 90", "Centil 99", "1% de maior renda", "Piso Private"];

interface Item {
  codigo: string;
  disponivel: boolean;
  explicacao: string | null;
}
interface DistEua {
  percentis: { percentil: number; valor_usd: number; valor_brl: Record<string, number> }[];
}
interface Marco {
  codigo: string;
  pessoas: number | null;
  fracao_da_populacao_adulta: number | null;
}

async function respostasDaApi(page: Page) {
  const c = await page.request.post("/api/v1/liquidez/comparacao", { data: { perfil: PERFIL_INVEST } });
  expect(c.ok()).toBe(true);
  const l = await page.request.get("/api/v1/liquidez");
  expect(l.ok()).toBe(true);
  return {
    comparacao: (await c.json()) as { itens: Item[] },
    regua: (await l.json()) as {
      brasil: { marcos: Marco[] };
      eua: { fin: DistEua; liq: DistEua };
      lacunas: { codigo: string; texto: string }[] },
  };
}

const inteiro = (v: number) => Math.round(v).toLocaleString("pt-BR");
const sempre = (s: string) => s.replace(/\s+/g, " ");

test.describe("aba Investimentos em 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

  test("com investimentos: os 6 itens batem com a API, a régua mostra Você e os 5 marcos, os fatos e as lacunas", async ({ page }) => {
    const vigia = vigiarRequisicoes(page);
    await comPerfil(page, PERFIL_INVEST);
    await page.goto("/investimentos");
    const main = page.getByRole("main");
    const { comparacao, regua } = await respostasDaApi(page);
    expect(comparacao.itens.map((i) => i.codigo).sort()).toEqual([...CODIGOS].sort());

    const liquidez = main.getByRole("region", { name: "Sua liquidez" });
    await expect(liquidez.getByRole("listitem").filter({ hasText: comparacao.itens[0]!.explicacao! })).toHaveCount(1, { timeout: 15_000 });
    const linhas = liquidez.locator(":scope > ul > li");
    await expect(linhas).toHaveCount(6);
    for (const [i, codigo] of CODIGOS.entries()) {
      const item = comparacao.itens.find((x) => x.codigo === codigo)!;
      expect(item.disponivel).toBe(true);
      const linha = linhas.nth(i);
      await expect(linha).toContainText(item.explicacao!);
      await expect(linha).toContainText(NUMEROS[i]!);
    }

    const grafico = main.getByRole("figure", { name: /Quanto os brasileiros têm em aplicações/ });
    const svg = grafico.getByRole("img", { name: /Régua em escala logarítmica/ });
    await expect(svg).toBeVisible();
    for (const rotulo of [...MARCOS, "Você"]) await expect(svg.getByText(rotulo, { exact: true })).toBeVisible();
    await expect(grafico).toContainText("Escala logarítmica: cada passo é 10 vezes o anterior.");
    await expect(grafico).toContainText(
      "Os marcos de renda são médias declaradas à Receita por quem tem aquela renda — não são percentis de patrimônio. Não existe no Brasil tabela pública de quantas pessoas têm quanto investido.",
    );
    await grafico.getByRole("button", { name: "Ver dados" }).click();
    const dados = grafico.getByRole("region", { name: /Dados/ });
    await expect(dados).toContainText("Você (seus investimentos)");
    await expect(dados.getByRole("row")).toHaveCount(7);

    const secaoRegua = main.getByRole("region", { name: "A régua brasileira" });
    const investe = regua.brasil.marcos.find((m) => m.codigo === "investe")!;
    const privado = regua.brasil.marcos.find((m) => m.codigo === "private")!;
    await expect(secaoRegua).toContainText(`${Math.round(investe.fracao_da_populacao_adulta! * 100)}% dos brasileiros de 16 anos ou mais investem em algo (cerca de 59 milhões)`);
    await expect(secaoRegua).toContainText("20% só na poupança");
    await expect(secaoRegua).toContainText(`${privado.pessoas!.toLocaleString("pt-BR")} CPFs no segmento Private (0,13% dos adultos)`);

    const lacunas = main.getByRole("region", { name: "O que esta régua não mostra" });
    for (const l of regua.lacunas) await expect(lacunas).toContainText(sempre(l.texto));
    await expect(lacunas.getByRole("button", { name: "Fonte" }).first()).toBeVisible();
    await lacunas.getByRole("button", { name: "Fonte" }).first().click();
    await expect(page.getByRole("dialog", { name: /Fonte/ })).toBeVisible();
    await page.keyboard.press("Escape");

    const eua = main.getByRole("region", { name: "Nos Estados Unidos, onde o dado existe" });
    const itemEua = comparacao.itens.find((i) => i.codigo === "eua_ativos_financeiros")!;
    await expect(eua).toContainText(itemEua.explicacao!);
    await expect(eua).toContainText("São famílias, não pessoas. Ativos financeiros incluem contas de aposentadoria.");
    await expect(eua.getByRole("button", { name: "Fonte" })).toBeVisible();
    const linhasEua = eua.getByRole("row");
    await expect(linhasEua).toHaveCount(8);
    for (const [i, p] of [10, 25, 50, 75, 90, 95, 99].entries()) {
      const fin = regua.eua.fin.percentis.find((x) => x.percentil === p)!;
      const liq = regua.eua.liq.percentis.find((x) => x.percentil === p)!;
      const texto = (await linhasEua.nth(i + 1).innerText()).replace(/\s/g, " ");
      expect(texto).toContain(`P${p}`);
      for (const v of [inteiro(fin.valor_brl["ppc"]!), inteiro(fin.valor_usd), inteiro(liq.valor_brl["ppc"]!), inteiro(liq.valor_usd)]) expect(texto).toContain(v);
    }

    const centis = main.getByRole("region", { name: "Aplicações declaradas por faixa de renda" });
    await expect(centis).toContainText("É a média declarada por quem tem aquela renda; poucos saldos muito altos puxam a média para cima. A tabela ordena por renda, não por patrimônio.");
    const nCentis = centis.locator("tbody tr");
    await expect(nCentis).toHaveCount(10);
    const voce = centis.locator('tr[aria-current="true"]');
    await expect(voce).toHaveCount(1);
    await expect(voce).toContainText("Você");
    await centis.getByRole("button", { name: "Ver todos os centis" }).click();
    await expect(nCentis).toHaveCount(102);
    await expect(centis.locator('tr[aria-current="true"]')).toHaveCount(1);

    expect(vigia.posts.some((r) => r.url().endsWith("/api/v1/liquidez/comparacao") && (r.postData() ?? "").includes('"investimentos":150000'))).toBe(true);
    expect(vigia.vazamentos).toEqual([]);
  });

  test("sem investimentos: o convite, e a régua (sem Você), os fatos e as lacunas aparecem mesmo assim", async ({ page }) => {
    const vigia = vigiarRequisicoes(page);
    await comPerfil(page);
    await page.goto("/investimentos");
    const main = page.getByRole("main");
    await expect(main.getByText("Informe seus investimentos no perfil para ver a sua régua")).toBeVisible({ timeout: 15_000 });
    const svg = main.getByRole("img", { name: /Régua em escala logarítmica/ });
    await expect(svg).toBeVisible({ timeout: 15_000 });
    for (const rotulo of MARCOS) await expect(svg.getByText(rotulo, { exact: true })).toBeVisible();
    await expect(svg.getByText("Você", { exact: true })).toHaveCount(0);
    await expect(main.getByRole("region", { name: "A régua brasileira" }).locator(":scope > ul > li")).toHaveCount(3);
    await expect(main.getByRole("region", { name: "O que esta régua não mostra" })).toContainText("Sem distribuição pública");
    const eua = main.getByRole("region", { name: "Nos Estados Unidos, onde o dado existe" });
    await expect(eua.getByRole("row")).toHaveCount(8, { timeout: 15_000 });
    const centis = main.getByRole("region", { name: "Aplicações declaradas por faixa de renda" });
    await expect(centis.locator("tbody tr")).toHaveCount(10);
    await expect(centis.locator('tr[aria-current="true"]')).toHaveCount(0);
    await centis.getByRole("button", { name: "Ver todos os centis" }).click();
    await expect(centis.locator("tbody tr")).toHaveCount(102);
    expect(vigia.vazamentos).toEqual([]);
  });

  test("digitar o valor no formulário faz a régua aparecer, sem valor em URL", async ({ page }) => {
    const vigia = vigiarRequisicoes(page);
    await comPerfil(page);
    await page.goto("/investimentos");
    const main = page.getByRole("main");
    const painel = page.getByRole("complementary", { name: "Seu perfil", exact: true });
    const svg = main.getByRole("img", { name: /Régua em escala logarítmica/ });
    await expect(svg).toBeVisible({ timeout: 15_000 });
    await expect(svg.getByText("Você", { exact: true })).toHaveCount(0);
    await painel.getByLabel("Investimentos").fill("150000");
    await expect(svg.getByText("Você", { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(main.getByRole("region", { name: "Sua liquidez" })).toContainText("25 meses");
    expect(vigia.vazamentos).toEqual([]);
    expect(page.url()).not.toMatch(/150000/);
  });
});

for (const tema of ["dark", "light"] as const) {
  for (const vp of [
    { width: 1440, height: 900, escala: 2 },
    { width: 390, height: 844, escala: 1 },
  ] as const) {
    test.describe(`aba Investimentos em ${vp.width}, tema ${tema}`, () => {
      test.use({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.escala, reducedMotion: "reduce", colorScheme: tema });

      async function abrir(page: Page) {
        await comPerfil(page, PERFIL_INVEST);
        await page.goto("/investimentos");
        const main = page.getByRole("main");
        await expect(main.getByRole("img", { name: /Régua em escala logarítmica/ }).getByText("Você", { exact: true })).toBeVisible({ timeout: 15_000 });
        await expect(main.getByRole("region", { name: "Sua liquidez" }).locator(":scope > ul > li")).toHaveCount(6);
        await page.evaluate(() => document.fonts.ready);
        return main;
      }

      test("axe A/AA, sem rolagem horizontal, alvos de 44 px no celular", async ({ page }) => {
        const main = await abrir(page);
        await semRolagemHorizontal(page);
        await semViolacoesAxe(page, `/investimentos em ${vp.width} (${tema})`);
        await main.getByRole("button", { name: "Ver dados" }).click();
        await semRolagemHorizontal(page);
        await semViolacoesAxe(page, `/investimentos com dados em ${vp.width} (${tema})`);
        if (vp.width < 600) {
          const caixa = await main.getByRole("button", { name: "Ocultar dados" }).boundingBox();
          expect(caixa?.height ?? 0).toBeGreaterThanOrEqual(44);
          const todos = main.getByRole("button", { name: "Ver todos os centis" });
          expect((await todos.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
        }
        await main.getByRole("button", { name: "Ver todos os centis" }).click();
        await semRolagemHorizontal(page);
        await semViolacoesAxe(page, `/investimentos com todos os centis em ${vp.width} (${tema})`);
      });

      if (tema === "dark") {
        test("screenshot", async ({ page }) => {
          mkdirSync(PASTA, { recursive: true });
          await abrir(page);
          await topoSemFoco(page, "aside");
          await page.screenshot({ path: resolve(PASTA, `investimentos-${vp.width}.png`), fullPage: true, animations: "disabled" });
        });
      }
    });
  }
}
