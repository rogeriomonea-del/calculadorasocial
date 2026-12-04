/** Apoio comum aos e2e do produto: perfil de referência, vigia de privacidade, axe e screenshots. */

import { resolve } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, type Request } from "@playwright/test";

export const PASTA = resolve(__dirname, "../../../docs/screenshots/fase-5");

/** Perfil de referência da fase 5. */
export const PERFIL = {
  rendaFamiliar: "10000",
  rendaPessoal: "6000",
  pessoas: "3",
  idade: "35",
  bens: "800000",
  investimentos: "150000",
  dividas: "100000",
};

/** Valores digitados que nunca podem aparecer numa URL (como número cru, com ou sem casas). */
export const VALORES_PROIBIDOS = [PERFIL.rendaFamiliar, PERFIL.rendaPessoal, PERFIL.bens, PERFIL.investimentos, PERFIL.dividas];
export const CAMPOS_PROIBIDOS = [
  "renda_familiar_mensal",
  "renda_pessoal_mensal",
  "pessoas_na_familia",
  "idade",
  "bens",
  "investimentos",
  "dividas",
  "perfil",
];

export const ABAS = [
  ["/", "Resumo"],
  ["/brasil", "Brasil"],
  ["/por-uf", "Por UF"],
  ["/declarantes-ir", "Declarantes de IR"],
  ["/patrimonio", "Patrimônio"],
  ["/investimentos", "Investimentos"],
  ["/idade-e-perfil", "Idade e perfil"],
  ["/eua", "EUA"],
  ["/mundo", "Mundo"],
  ["/grandes-fortunas", "Grandes fortunas"],
  ["/comparar", "Comparar"],
  ["/metodologia", "Metodologia e fontes"],
] as const;


/** Falha se a query string de alguma URL trouxer um valor ou um campo do perfil. */
export function valoresNaUrl(url: string): string[] {
  const u = new URL(url);
  const achados: string[] = [];
  for (const [chave, valor] of u.searchParams) {
    if (CAMPOS_PROIBIDOS.includes(chave)) achados.push(`${chave} em ${u.pathname}`);
    const numero = valor.replace(/[.,]0+$/, "");
    if (VALORES_PROIBIDOS.some((v) => numero === v || valor.includes(v))) achados.push(`${chave}=${valor} em ${u.pathname}`);
  }
  return achados;
}

/** Recorte que pode vir do perfil: nas chamadas à API vai no corpo de um POST, nunca na query. */
export const RECORTE_PROIBIDO_NA_API = ["uf", "sexo", "faixa_etaria"];

/** Falha se uma chamada à API levar na query o recorte que pode vir do perfil (UF, sexo, faixa etária). */
export function recorteNaApi(url: string): string[] {
  const u = new URL(url);
  if (!u.pathname.includes("/api/v1/")) return [];
  return [...u.searchParams.keys()].filter((k) => RECORTE_PROIBIDO_NA_API.includes(k)).map((k) => `${k} na query de ${u.pathname}`);
}

export function vigiarRequisicoes(page: Page) {
  const vazamentos: string[] = [];
  const posts: Request[] = [];
  page.on("request", (req) => {
    vazamentos.push(...valoresNaUrl(req.url()), ...recorteNaApi(req.url()));
    if (req.method() === "POST" && req.url().includes("/api/v1/")) posts.push(req);
  });
  page.on("framenavigated", (frame) => vazamentos.push(...valoresNaUrl(frame.url())));
  return { vazamentos, posts };
}

/** Preenche o perfil de referência dentro do escopo (painel lateral ou sheet). */
export async function preencherPerfil(page: Page, escopo: Locator) {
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
  await escopo.getByLabel("Investimentos").fill(PERFIL.investimentos);
  await escopo.getByLabel("Dívidas").fill(PERFIL.dividas);
}

/** Para o screenshot: tira o foco e rola o painel (sheet ou lateral) e a página para o topo. */
export async function topoSemFoco(page: Page, painel: string) {
  await page.evaluate((seletor) => {
    (document.activeElement as HTMLElement | null)?.blur();
    document.querySelectorAll(seletor).forEach((el) => el.scrollTo(0, 0));
    window.scrollTo(0, 0);
  }, painel);
}

export function filtrosDaUrl(page: Page): Record<string, string> {
  return Object.fromEntries(new URL(page.url()).searchParams);
}

export async function semRolagemHorizontal(page: Page) {
  const larguras = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    janela: window.innerWidth,
  }));
  expect(larguras.documento, "rolagem horizontal").toBeLessThanOrEqual(larguras.janela);
}

export async function semViolacoesAxe(page: Page, contexto: string) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const resumo = r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
  expect(resumo, `violações axe em ${contexto}`).toEqual([]);
}

/** Espera a aba Comparar calcular os cenários (e, no desktop, o resumo de camadas do painel). */
export async function esperarComparacao(page: Page, comResumo = true) {
  if (comResumo) await expect(page.getByText(/\d de 9 camadas com resultado/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("heading", { name: "Posição e diferença por camada" })).toBeVisible({ timeout: 15_000 });
}


/** Perfil de referência já gravado no sessionStorage (como o app o grava), antes de cada navegação. */
export const PERFIL_SESSAO: {
  renda_familiar_mensal: number;
  renda_pessoal_mensal: number;
  pessoas_na_familia: number;
  idade: number;
  sexo: string;
  uf: string;
  escolaridade: string | null;
  bens: number;
  dividas: number;
  investimentos?: number;
} = {
  renda_familiar_mensal: 10000,
  renda_pessoal_mensal: 6000,
  pessoas_na_familia: 3,
  idade: 35,
  sexo: "masculino",
  uf: "SP",
  escolaridade: null,
  bens: 800000,
  dividas: 100000,
};

/** Grava um perfil no sessionStorage da página antes do primeiro carregamento (só se ainda não há). */
export async function comPerfil(page: Page, perfil: Partial<typeof PERFIL_SESSAO> = PERFIL_SESSAO) {
  await page.addInitScript((p) => {
    const chave = "calculadora-social:perfil:v1";
    if (!sessionStorage.getItem(chave)) sessionStorage.setItem(chave, JSON.stringify(p));
  }, perfil);
}

/** Posição do perfil de referência direto na API (pelo mesmo proxy da página), para conferir a tela. */
export async function posicaoNaApi(page: Page, filtros: Record<string, unknown> = {}) {
  const r = await page.request.post("/api/v1/posicao", { data: { perfil: PERFIL_SESSAO, filtros } });
  expect(r.ok()).toBe(true);
  return (await r.json()) as {
    camadas: { camada: string; resultados: { rotulo: string; resultado: { percentil: number | null; motivo: string | null } }[] }[];
  };
}

/** "P81,5" como a interface formata uma posição (uma casa abaixo de 99, duas a partir de 99, vírgula). */
export function rotuloP(percentil: number): string {
  return `P${percentil.toLocaleString("pt-BR", { maximumFractionDigits: percentil >= 99 ? 2 : 1, useGrouping: false })}`;
}
