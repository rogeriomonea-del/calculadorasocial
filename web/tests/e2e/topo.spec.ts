import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { comPerfil, PASTA, PERFIL_SESSAO, semRolagemHorizontal, semViolacoesAxe, topoSemFoco, vigiarRequisicoes } from "./apoio";

/** Perfil de renda muito alta: R$ 3,6 milhões por ano de renda pessoal, no topo do IRPF. */
const PERFIL_TOPO = { ...PERFIL_SESSAO, renda_pessoal_mensal: 300000, renda_familiar_mensal: 400000, bens: 80000000, dividas: 0, idade: 50 };

const VIEWPORTS = [
  { width: 1440, height: 900, escala: 1 },
  { width: 390, height: 844, escala: 2 },
];

for (const vp of VIEWPORTS) {
  test.describe(`topo do IRPF em ${vp.width}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.escala, reducedMotion: "reduce" });

    test("perfil de renda muito alta: contagem, analogias e o que o número não mostra", async ({ page }) => {
      mkdirSync(PASTA, { recursive: true });
      const vigia = vigiarRequisicoes(page);
      await comPerfil(page, PERFIL_TOPO);
      await page.goto("/declarantes-ir");
      const main = page.getByRole("main");
      const cartao = main.getByRole("article", { name: "Brasil · conceito RB4" });

      // frase de contagem como parágrafo de apoio, logo abaixo da frase principal
      await expect(cartao.getByText(/declarantes de IRPF .* têm renda pessoal anual maior que a sua; .* têm menor\./)).toBeVisible({ timeout: 15_000 });
      // analogias: kicker e dois itens separados
      await expect(cartao.getByText("Para ter a dimensão")).toBeVisible();
      await expect(cartao.getByRole("listitem")).toHaveCount(2);

      // bloco de lacunas, com a linha "Você" na tabela
      const bloco = main.getByRole("region", { name: "O que este número não mostra" });
      await expect(bloco.getByRole("heading", { level: 2, name: "O que este número não mostra" })).toBeVisible();
      await expect(bloco.getByText(/A Receita publica esta parte da distribuição em faixas largas/)).toBeVisible();
      const linhaVoce = bloco.getByRole("row").filter({ hasText: "Você" });
      await expect(linhaVoce).toHaveCount(1);
      await expect(linhaVoce).toHaveAttribute("aria-current", "true");
      await expect(linhaVoce).toContainText("De 160 a 240");
      await expect(bloco.getByRole("row")).toHaveCount(9);

      await semRolagemHorizontal(page);
      await semViolacoesAxe(page, `/declarantes-ir (topo) em ${vp.width}`);
      await topoSemFoco(page, "aside");
      await page.screenshot({ path: resolve(PASTA, `topo-declarantes-ir-${vp.width}.png`), fullPage: true, animations: "disabled" });
      expect(vigia.vazamentos).toEqual([]);
    });

    test("perfil de referência: sem analogias e sem o bloco", async ({ page }) => {
      await comPerfil(page);
      await page.goto("/declarantes-ir");
      const main = page.getByRole("main");
      const cartao = main.getByRole("article", { name: "Brasil · conceito RB4" });
      await expect(cartao.getByText(/têm renda pessoal anual maior que a sua/)).toBeVisible({ timeout: 15_000 });
      await expect(main.getByText("Para ter a dimensão")).toHaveCount(0);
      await expect(main.getByRole("heading", { name: "O que este número não mostra" })).toHaveCount(0);
      await semRolagemHorizontal(page);
    });
  });
}

test.describe("topo do IRPF na aba Patrimônio", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

  test("patrimônio fiscal no topo: nota curta com link para Declarantes de IR, sem o bloco", async ({ page }) => {
    await comPerfil(page, PERFIL_TOPO);
    await page.goto("/patrimonio");
    const main = page.getByRole("main");
    const nota = main.getByText(/As faixas do topo da Receita são largas/);
    await expect(nota).toBeVisible({ timeout: 15_000 });
    await expect(main.getByRole("heading", { name: "O que este número não mostra" })).toHaveCount(0);
    await nota.getByRole("link", { name: "Declarantes de IR" }).click();
    await expect(page).toHaveURL(/\/declarantes-ir/);
  });
});
