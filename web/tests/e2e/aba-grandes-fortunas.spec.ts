import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { comPerfil, PASTA, PERFIL_SESSAO, semRolagemHorizontal, semViolacoesAxe, topoSemFoco, vigiarRequisicoes } from "./apoio";
import { formatarBilhoesUsd, formatarInteiro } from "../../lib/format";

const CODIGOS = [
  "patrimonio_vs_menor_brasil",
  "patrimonio_vs_maior_brasil",
  "patrimonio_vs_maior_mundo",
  "anos_de_renda_para_1bi",
  "anos_de_renda_para_maior_brasil",
  "distancia_para_o_corte",
];

interface Item {
  codigo: string;
  disponivel: boolean;
  valor: number | null;
  unidade: string | null;
  explicacao: string | null;
}
interface Pessoa {
  rank: number;
  nome: string;
  patrimonio_usd: number;
}

async function respostasDaApi(page: Page) {
  const c = await page.request.post("/api/v1/grandes-fortunas/comparacao", { data: { perfil: PERFIL_SESSAO } });
  expect(c.ok()).toBe(true);
  const l = await page.request.get("/api/v1/grandes-fortunas");
  expect(l.ok()).toBe(true);
  return {
    comparacao: (await c.json()) as { itens: Item[]; avisos: string[]; conversao: { taxa: number; data: string; fonte: string } },
    lista: (await l.json()) as {
      mundo: { top: Pessoa[]; total_pessoas: number };
      brasil: { top: Pessoa[]; total_pessoas: number; patrimonio_total_usd: number };
      avisos: string[];
      data_corte: string;
    },
  };
}

function numeroEsperado(i: Item): string {
  if (i.unidade === "vezes") return `${formatarInteiro(i.valor!)}×`;
  if (i.unidade === "anos") return `${formatarInteiro(i.valor!)} anos`;
  return "";
}

const GRAFICO = /O maior patrimônio do mundo equivale a/;

test.describe("aba Grandes fortunas em 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

  test("perfil de referência: os 6 itens com os números da API, gráfico com você, tabelas e notas", async ({ page }) => {
    const vigia = vigiarRequisicoes(page);
    await comPerfil(page);
    await page.goto("/grandes-fortunas");
    const main = page.getByRole("main");
    const { comparacao, lista } = await respostasDaApi(page);
    expect(comparacao.itens.map((i) => i.codigo)).toEqual(CODIGOS);

    const abertura = main.getByRole("region", { name: "Você e as grandes fortunas" });
    const linhas = abertura.getByRole("listitem");
    await expect(linhas).toHaveCount(6, { timeout: 15_000 });
    for (const item of comparacao.itens) {
      expect(item.disponivel).toBe(true);
      const linha = abertura.getByRole("listitem").filter({ hasText: item.explicacao! });
      await expect(linha).toHaveCount(1);
      if (item.unidade === "R$") await expect(linha).toContainText("R$");
      else await expect(linha).toContainText(numeroEsperado(item));
    }
    await expect(abertura).toContainText("7.979×");
    await expect(abertura).toContainText("77.576 anos");

    // gráfico em escala log, com "Você" e a nota
    const grafico = main.getByRole("figure", { name: GRAFICO });
    await expect(grafico).toContainText(`${formatarInteiro(comparacao.itens.find((i) => i.codigo === "patrimonio_vs_maior_mundo")!.valor!)} vezes o seu`);
    await expect(grafico).toContainText("Escala logarítmica: cada passo é 10 vezes o anterior");
    await grafico.getByRole("button", { name: "Ver dados" }).click();
    const dados = grafico.getByRole("region", { name: /Dados/ });
    await expect(dados).toContainText("Você (patrimônio líquido convertido em US$) (destaque)");
    await expect(dados).toContainText(`Maior do mundo (${lista.mundo.top[0]!.nome})`);
    await expect(dados).toContainText(`Maior do Brasil (${lista.brasil.top[0]!.nome})`);
    await expect(dados).toContainText("Corte da lista");
    await grafico.getByRole("button", { name: "Fonte" }).click();
    await expect(page.getByRole("dialog", { name: /Fonte/ })).toContainText("FORBES_BILIONARIOS_2026");
    await page.keyboard.press("Escape");

    // brasileiros: total e soma em destaque, 10 linhas, "Ver todos" abre as 70
    const brasil = main.getByRole("region", { name: "Bilionários do Brasil" });
    await expect(brasil).toContainText(String(lista.brasil.total_pessoas));
    await expect(brasil).toContainText(formatarBilhoesUsd(lista.brasil.patrimonio_total_usd));
    await expect(brasil.getByRole("row")).toHaveCount(11);
    await expect(brasil.getByRole("row").nth(1)).toContainText(lista.brasil.top[0]!.nome);
    await brasil.getByRole("button", { name: `Ver todos os ${lista.brasil.total_pessoas}` }).click();
    await expect(brasil.getByRole("row")).toHaveCount(lista.brasil.top.length + 1);
    expect(lista.brasil.top).toHaveLength(70);
    await expect(brasil.getByRole("button", { name: /Mostrar só os 10 primeiros/ })).toHaveAttribute("aria-expanded", "true");

    const mundo = main.getByRole("region", { name: "Os dez maiores do mundo" });
    await expect(mundo.getByRole("row")).toHaveCount(11);
    await expect(mundo).toContainText(lista.mundo.top[0]!.nome);

    // notas de fonte
    const notas = main.getByRole("region", { name: "O que esta lista é e o que não é" });
    await expect(notas).toContainText("O patrimônio é estimado, não declarado.");
    await expect(notas).toContainText("Só entra quem passa de US$ 1 bilhão.");
    await expect(notas).toContainText("10 de março de 2026");
    await expect(notas).toContainText(`${comparacao.conversao.data}`);
    await expect(notas).toContainText(comparacao.conversao.fonte);
    await expect(notas).toContainText(
      "Aqui não há percentil: a lista não é uma distribuição, e a sua posição entre declarantes e residentes está nas outras abas.",
    );
    for (const aviso of lista.avisos) await expect(notas).toContainText(aviso);
    await expect(notas.getByRole("button", { name: "Fonte" })).toBeVisible();

    // o perfil vai só no corpo do POST
    expect(vigia.posts.some((r) => r.url().endsWith("/api/v1/grandes-fortunas/comparacao") && (r.postData() ?? "").includes('"renda_pessoal_mensal":6000'))).toBe(true);
    expect(vigia.vazamentos).toEqual([]);
  });

  test("sem perfil: convite a preencher, e o gráfico, as tabelas e as notas aparecem", async ({ page }) => {
    const vigia = vigiarRequisicoes(page);
    await page.goto("/grandes-fortunas");
    const main = page.getByRole("main");
    await expect(main.getByText("Preencha o perfil para se comparar às grandes fortunas")).toBeVisible({ timeout: 15_000 });
    const grafico = main.getByRole("figure", { name: /O maior patrimônio do mundo equivale a .* vezes o corte da lista/ });
    await expect(grafico).toBeVisible();
    await grafico.getByRole("button", { name: "Ver dados" }).click();
    await expect(grafico.getByRole("region", { name: /Dados/ })).not.toContainText("Você");
    const brasil = main.getByRole("region", { name: "Bilionários do Brasil" });
    await expect(brasil.getByRole("row")).toHaveCount(11);
    await brasil.getByRole("button", { name: "Ver todos os 70" }).click();
    await expect(brasil.getByRole("row")).toHaveCount(71);
    await expect(main.getByRole("region", { name: "Os dez maiores do mundo" }).getByRole("row")).toHaveCount(11);
    const notas = main.getByRole("region", { name: "O que esta lista é e o que não é" });
    await expect(notas).toContainText("Aqui não há percentil");
    await expect(notas).toContainText("a taxa, o período e a fonte do câmbio aparecem aqui");
    expect(vigia.posts.filter((r) => r.url().includes("/grandes-fortunas/comparacao"))).toEqual([]);
  });

  test("perfil sem bens: os itens de patrimônio mostram o motivo, os de renda mostram o número", async ({ page }) => {
    await comPerfil(page, { renda_pessoal_mensal: 6000, idade: 35 });
    await page.goto("/grandes-fortunas");
    const abertura = page.getByRole("main").getByRole("region", { name: "Você e as grandes fortunas" });
    await expect(abertura).toContainText("Preencha bens para ver isto", { timeout: 15_000 });
    await expect(abertura).toContainText("77.576 anos");
    await expect(abertura).not.toContainText("7.979×");
  });
});

for (const tema of ["dark", "light"] as const) {
  for (const vp of [
    { width: 1440, height: 900, escala: 2 },
    { width: 390, height: 844, escala: 1 },
  ] as const) {
    test.describe(`aba Grandes fortunas em ${vp.width}, tema ${tema}`, () => {
      test.use({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.escala, reducedMotion: "reduce", colorScheme: tema });

      test("axe A/AA, sem rolagem horizontal, alvos de 44 px no celular", async ({ page }) => {
        await comPerfil(page);
        await page.goto("/grandes-fortunas");
        const main = page.getByRole("main");
        await expect(main.getByRole("figure", { name: GRAFICO }).getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
        await expect(main.getByRole("region", { name: "Você e as grandes fortunas" }).getByRole("listitem")).toHaveCount(6);
        await page.evaluate(() => document.fonts.ready);
        await semRolagemHorizontal(page);
        await semViolacoesAxe(page, `/grandes-fortunas em ${vp.width} (${tema})`);
        await main.getByRole("button", { name: "Ver todos os 70" }).click();
        await semRolagemHorizontal(page);
        await semViolacoesAxe(page, `/grandes-fortunas expandida em ${vp.width} (${tema})`);
        if (vp.width < 600) {
          const caixa = await main.getByRole("button", { name: /Mostrar só os 10 primeiros/ }).boundingBox();
          expect(caixa?.height ?? 0).toBeGreaterThanOrEqual(44);
        }
      });

      if (tema === "dark") {
        test("screenshot", async ({ page }) => {
          mkdirSync(PASTA, { recursive: true });
          await comPerfil(page);
          await page.goto("/grandes-fortunas");
          const main = page.getByRole("main");
          await expect(main.getByRole("figure", { name: GRAFICO }).getByRole("button", { name: "Ver dados" })).toBeVisible({ timeout: 15_000 });
          await expect(main.getByRole("region", { name: "Você e as grandes fortunas" }).getByRole("listitem")).toHaveCount(6);
          await page.evaluate(() => document.fonts.ready);
          await topoSemFoco(page, "aside");
          await page.screenshot({ path: resolve(PASTA, `grandes-fortunas-${vp.width}.png`), fullPage: true, animations: "disabled" });
        });
      }
    });
  }
}
