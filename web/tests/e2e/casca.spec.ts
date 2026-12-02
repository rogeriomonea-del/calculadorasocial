import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page, type Request } from "@playwright/test";

const PASTA = resolve(__dirname, "../../../docs/screenshots/fase-5");

/** Perfil de referência da fase 5. */
const PERFIL = {
  rendaFamiliar: "10000",
  rendaPessoal: "6000",
  pessoas: "3",
  idade: "35",
  bens: "800000",
  dividas: "100000",
};

/** Valores digitados que nunca podem aparecer numa URL (como número cru, com ou sem casas). */
const VALORES_PROIBIDOS = [PERFIL.rendaFamiliar, PERFIL.rendaPessoal, PERFIL.bens, PERFIL.dividas];
const CAMPOS_PROIBIDOS = [
  "renda_familiar_mensal",
  "renda_pessoal_mensal",
  "pessoas_na_familia",
  "idade",
  "bens",
  "dividas",
  "perfil",
];

const ABAS = [
  ["/", "Resumo"],
  ["/brasil", "Brasil"],
  ["/por-uf", "Por UF"],
  ["/declarantes-ir", "Declarantes de IR"],
  ["/patrimonio", "Patrimônio"],
  ["/idade-e-perfil", "Idade e perfil"],
  ["/eua", "EUA"],
  ["/mundo", "Mundo"],
  ["/comparar", "Comparar"],
  ["/metodologia", "Metodologia e fontes"],
] as const;

/** Falha se a query string de alguma URL trouxer um valor ou um campo do perfil. */
function valoresNaUrl(url: string): string[] {
  const u = new URL(url);
  const achados: string[] = [];
  for (const [chave, valor] of u.searchParams) {
    if (CAMPOS_PROIBIDOS.includes(chave)) achados.push(`${chave} em ${u.pathname}`);
    const numero = valor.replace(/[.,]0+$/, "");
    if (VALORES_PROIBIDOS.some((v) => numero === v || valor.includes(v))) achados.push(`${chave}=${valor} em ${u.pathname}`);
  }
  return achados;
}

function vigiarRequisicoes(page: Page) {
  const vazamentos: string[] = [];
  const posts: Request[] = [];
  page.on("request", (req) => {
    vazamentos.push(...valoresNaUrl(req.url()));
    if (req.method() === "POST" && req.url().includes("/api/v1/")) posts.push(req);
  });
  page.on("framenavigated", (frame) => vazamentos.push(...valoresNaUrl(frame.url())));
  return { vazamentos, posts };
}

/** Preenche o perfil de referência dentro do escopo (painel lateral ou sheet). */
async function preencherPerfil(page: Page, escopo: Locator) {
  await escopo.getByLabel("Renda familiar mensal").fill(PERFIL.rendaFamiliar);
  await escopo.getByLabel("Sua renda pessoal mensal").fill(PERFIL.rendaPessoal);
  await escopo.getByRole("button", { name: "Informar pessoas na família" }).click();
  const pessoas = escopo.getByRole("spinbutton", { name: "Pessoas na família" });
  await expect(pessoas).toBeFocused();
  await pessoas.fill(PERFIL.pessoas);
  await pessoas.press("Enter");
  await escopo.getByRole("button", { name: "Informar idade" }).click();
  const idade = escopo.getByLabel("Idade em anos");
  await expect(idade).toBeFocused();
  await idade.fill(PERFIL.idade);
  await idade.press("Enter");
  await expect(escopo.getByRole("slider", { name: "Idade" })).toHaveAttribute("aria-valuenow", PERFIL.idade);
  await escopo.getByRole("radio", { name: "Masculino" }).click();
  await escopo.getByRole("button", { name: /UF onde mora/ }).click();
  await page.getByPlaceholder("Busque por nome ou sigla").fill("São Paulo");
  await page.keyboard.press("Enter");
  await expect(escopo.getByRole("button", { name: /UF onde mora/ })).toContainText("São Paulo");
  await escopo.getByLabel("Bens e direitos").fill(PERFIL.bens);
  await escopo.getByLabel("Dívidas").fill(PERFIL.dividas);
}

/** Para o screenshot: tira o foco e rola o painel (sheet ou lateral) e a página para o topo. */
async function topoSemFoco(page: Page, painel: string) {
  await page.evaluate((seletor) => {
    (document.activeElement as HTMLElement | null)?.blur();
    document.querySelectorAll(seletor).forEach((el) => el.scrollTo(0, 0));
    window.scrollTo(0, 0);
  }, painel);
}

function filtrosDaUrl(page: Page): Record<string, string> {
  return Object.fromEntries(new URL(page.url()).searchParams);
}

async function semRolagemHorizontal(page: Page) {
  const larguras = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    janela: window.innerWidth,
  }));
  expect(larguras.documento, "rolagem horizontal").toBeLessThanOrEqual(larguras.janela);
}

async function semViolacoesAxe(page: Page, contexto: string) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const resumo = r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
  expect(resumo, `violações axe em ${contexto}`).toEqual([]);
}

async function esperarCamadas(page: Page, comResumo = true) {
  if (comResumo) await expect(page.getByText(/\d de 9 camadas com resultado/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("list").filter({ hasText: "Com resultado" }).first()).toBeVisible({ timeout: 15_000 });
}

test.describe("casca em 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

  test("preencher o perfil e percorrer as 10 abas pelo teclado, sem valores em URL nenhuma", async ({ page }) => {
    const vigia = vigiarRequisicoes(page);
    await page.goto("/");
    const painel = page.getByRole("complementary", { name: "Seu perfil", exact: true });
    await preencherPerfil(page, painel);
    await esperarCamadas(page);
    await expect(painel.getByText("9 de 9 camadas com resultado")).toBeVisible();

    // A posição foi pedida por POST, com os valores no corpo.
    expect(vigia.posts.some((r) => r.url().endsWith("/api/v1/posicao") && (r.postData() ?? "").includes('"renda_familiar_mensal":10000'))).toBe(true);

    const nav = page.getByRole("navigation", { name: "Abas" });
    await nav.getByRole("link", { name: "Resumo" }).focus();
    for (let i = 0; i < ABAS.length; i++) {
      const [caminho, titulo] = ABAS[i]!;
      if (i > 0) {
        await page.keyboard.press("Tab");
        await expect(nav.getByRole("link", { name: titulo, exact: true })).toBeFocused();
        await page.keyboard.press("Enter");
      }
      await expect(page).toHaveURL(new RegExp(`${caminho === "/" ? "/$" : `${caminho}$`}`));
      await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
      await expect(nav.getByRole("link", { name: titulo, exact: true })).toHaveAttribute("aria-current", "page");
      await expect(page.getByText("Em construção")).toBeVisible();
      // o foco continua na aba aberta, e o próximo Tab vai para a seguinte
      await nav.getByRole("link", { name: titulo, exact: true }).focus();
    }
    // O perfil sobreviveu à navegação.
    await expect(painel.getByLabel("Renda familiar mensal")).toHaveValue("10.000");
    expect(vigia.vazamentos).toEqual([]);
    expect(page.url()).not.toMatch(/10000|6000|800000|100000/);
  });

  test("recarregar mantém o perfil (sessionStorage) e a URL não leva valores", async ({ page }) => {
    const vigia = vigiarRequisicoes(page);
    await page.goto("/brasil");
    const painel = page.getByRole("complementary", { name: "Seu perfil", exact: true });
    await preencherPerfil(page, painel);
    await esperarCamadas(page);
    await page.reload();
    await expect(painel.getByLabel("Renda familiar mensal")).toHaveValue("10.000");
    await expect(painel.getByLabel("Sua renda pessoal mensal")).toHaveValue("6.000");
    await expect(painel.getByRole("spinbutton", { name: "Pessoas na família" })).toHaveValue("3");
    await expect(painel.getByLabel("Idade em anos")).toHaveValue("35");
    await expect(painel.getByRole("radio", { name: "Masculino" })).toBeChecked();
    await expect(painel.getByRole("button", { name: /UF onde mora/ })).toContainText("São Paulo");
    await expect(painel.getByLabel("Bens e direitos")).toHaveValue("800.000");
    await expect(painel.getByLabel("Dívidas")).toHaveValue("100.000");
    expect(new URL(page.url()).search).toBe("");
    const salvo = await page.evaluate(() => Object.keys(sessionStorage));
    expect(salvo).toEqual(["calculadora-social:perfil:v1"]);
    const local = await page.evaluate(() => Object.keys(localStorage));
    expect(local).toEqual([]);
    expect(vigia.vazamentos).toEqual([]);

    // Limpar o perfil apaga o sessionStorage.
    await painel.getByRole("button", { name: "Limpar o perfil" }).click();
    await expect(painel.getByLabel("Renda familiar mensal")).toHaveValue("");
    expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual([]);
  });

  test("filtros vão para a URL, voltam dela e somem no padrão", async ({ page }) => {
    await page.goto("/brasil");
    const filtros = page.getByRole("group", { name: "Filtros da aba" });
    const ano = filtros.getByRole("combobox", { name: "Ano" });
    await expect(ano).toBeEnabled();
    await expect(ano.locator("option").first()).toHaveText("Mais recente (2025)");
    await ano.selectOption("2019");
    await filtros.getByRole("radio", { name: "Se fossem 100" }).click();
    await filtros.getByRole("radio", { name: "Log" }).click();
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ ano: "2019", escala: "log", modo: "cem" });

    await page.reload();
    await expect(filtros.getByRole("combobox", { name: "Ano" })).toHaveValue("2019");
    await expect(filtros.getByRole("radio", { name: "Se fossem 100" })).toBeChecked();
    await expect(filtros.getByRole("radio", { name: "Log" })).toBeChecked();

    // Os filtros seguem para a próxima aba; a barra mostra só os filtros dela.
    await page.getByRole("navigation", { name: "Abas" }).getByRole("link", { name: "Declarantes de IR" }).click();
    await expect(page).toHaveURL(/\/declarantes-ir\?/);
    expect(filtrosDaUrl(page)).toEqual({ ano: "2019", escala: "log", modo: "cem" });
    await expect(filtros.getByRole("combobox", { name: "Conceito de renda (IR)" })).toHaveValue("RB4");
    await expect(filtros.getByRole("radiogroup", { name: "Unidade de renda" })).toHaveCount(0);
    // 2019 não existe nas camadas de IR: a lista mostra o mais recente.
    await expect(filtros.getByRole("combobox", { name: "Ano" })).toHaveValue("");
    await filtros.getByRole("combobox", { name: "Conceito de renda (IR)" }).selectOption("RTB");
    await expect(page).toHaveURL(/conceito=RTB/);

    // Voltar ao padrão tira o parâmetro da URL.
    await filtros.getByRole("radio", { name: "Percentil" }).click();
    await filtros.getByRole("radio", { name: "Linear" }).click();
    await filtros.getByRole("combobox", { name: "Conceito de renda (IR)" }).selectOption("RB4");
    await expect.poll(() => filtrosDaUrl(page)).toEqual({ ano: "2019" });

    // Abrir uma URL com filtros aplica os filtros; valores inválidos caem no padrão.
    await page.goto("/por-uf?recorte=comparar&ufs=SP,PE&unidade=pessoal&modo=tudo");
    await expect(filtros.getByRole("radio", { name: "Comparar UFs" })).toBeChecked();
    await expect(filtros.getByRole("combobox", { name: "UF 1 da comparação" })).toHaveValue("SP");
    await expect(filtros.getByRole("combobox", { name: "UF 2 da comparação" })).toHaveValue("PE");
    await expect(filtros.getByRole("radio", { name: "Pessoal" })).toBeChecked();
    await expect(filtros.getByRole("radio", { name: "Percentil" })).toBeChecked();
  });

  test("API fora: erro total com tentar de novo, sem perder o que foi digitado", async ({ page }) => {
    await page.route("**/api/v1/**", (rota) => rota.abort("connectionrefused"));
    await page.goto("/brasil");
    const painel = page.getByRole("complementary", { name: "Seu perfil", exact: true });
    await painel.getByLabel("Renda familiar mensal").fill("10000");
    const alerta = page.getByRole("alert").filter({ hasText: "sem conexão com os dados" });
    await expect(alerta).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Em construção")).toHaveCount(0);
    await semViolacoesAxe(page, "API fora");

    await page.unroute("**/api/v1/**");
    await alerta.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(page.getByText("Em construção")).toBeVisible({ timeout: 15_000 });
    await expect(alerta).toHaveCount(0);
    await expect(painel.getByLabel("Renda familiar mensal")).toHaveValue("10.000");
  });

  test("perfil incompleto: as camadas dizem o que preencher", async ({ page }) => {
    await page.goto("/patrimonio");
    const painel = page.getByRole("complementary", { name: "Seu perfil", exact: true });
    await painel.getByLabel("Sua renda pessoal mensal").fill("6000");
    await expect(painel.getByText(/\d de 9 camadas com resultado/)).toBeVisible({ timeout: 15_000 });
    // br_patrimonio_fiscal e eua_patrimonio dependem de bens; benchmarks, de idade e sexo
    await expect(page.getByRole("main").getByText("Preencha bens e direitos para ver isto.", { exact: true })).toHaveCount(2);
    await expect(page.getByRole("main").getByText("Preencha idade e sexo para ver isto.", { exact: true })).toBeVisible();
  });

  test("painel recolhível", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Recolher o perfil" }).click();
    await expect(page.getByRole("complementary", { name: "Seu perfil", exact: true })).toHaveCount(0);
    // O foco segue o botão que troca de lugar, nunca cai no body.
    const abrir = page.getByRole("button", { name: "Mostrar o perfil" });
    await expect(abrir).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("complementary", { name: "Seu perfil", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Recolher o perfil" })).toBeFocused();
  });
});

for (const vp of [
  { width: 1440, height: 900, escala: 2 },
  { width: 390, height: 844, escala: 1 },
] as const) {
  test.describe(`acessibilidade e screenshots em ${vp.width}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.escala, reducedMotion: "reduce" });

    test("perfil preenchido, aba em construção: axe A/AA, sem rolagem horizontal, screenshot", async ({ page }) => {
      mkdirSync(PASTA, { recursive: true });
      await page.goto("/brasil");
      if (vp.width < 1024) {
        await page.getByRole("button", { name: "Preencher" }).click();
        const sheet = page.getByRole("dialog", { name: "Seu perfil" });
        await preencherPerfil(page, sheet);
        await expect(sheet.getByText("9 de 9 camadas com resultado")).toBeVisible({ timeout: 15_000 });
        await semViolacoesAxe(page, `sheet do perfil em ${vp.width}`);
        await topoSemFoco(page, '[role="dialog"]');
        await page.screenshot({ path: resolve(PASTA, `casca-perfil-${vp.width}.png`), animations: "disabled" });
        await page.keyboard.press("Escape");
        await expect(sheet).toHaveCount(0);
        await page.getByRole("button", { name: "Filtros" }).click();
        await expect(page.getByRole("dialog", { name: /Filtros/ })).toBeVisible();
        await semViolacoesAxe(page, `sheet de filtros em ${vp.width}`);
        await page.keyboard.press("Escape");
      } else {
        await preencherPerfil(page, page.getByRole("complementary", { name: "Seu perfil", exact: true }));
      }
      await esperarCamadas(page, vp.width >= 1024);
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(() => window.scrollTo(0, 0));
      await semRolagemHorizontal(page);
      await semViolacoesAxe(page, `/brasil em ${vp.width}`);
      await topoSemFoco(page, "aside");
      await page.screenshot({ path: resolve(PASTA, `casca-${vp.width}.png`), animations: "disabled" });

      for (const [caminho] of ABAS) {
        await page.goto(caminho);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await semRolagemHorizontal(page);
      }
      await page.goto("/");
      await semViolacoesAxe(page, `/ em ${vp.width}`);
    });
  });
}
