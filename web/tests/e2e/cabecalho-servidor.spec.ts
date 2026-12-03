/** O título e a introdução de cada aba com dados chegam no HTML do servidor, sem depender do JavaScript. */

import { expect, test } from "@playwright/test";

import { ABAS } from "./apoio";

const COM_DADOS = ABAS.filter(([caminho]) => caminho !== "/metodologia");

test("as 10 abas com dados estão na lista", () => {
  expect(COM_DADOS).toHaveLength(10);
});

for (const [caminho, titulo] of COM_DADOS) {
  test(`${caminho}: o HTML bruto traz o h1 "${titulo}" e a introdução dentro do main`, async ({ page }) => {
    const resposta = await page.request.get(caminho);
    expect(resposta.status()).toBe(200);
    const html = await resposta.text();
    const main = html.match(/<main\b[\s\S]*?<\/main>/)?.[0] ?? "";
    expect(main).not.toBe("");
    expect(main).toMatch(new RegExp(`<header[^>]*><h1[^>]*id="titulo-aba"[^>]*>${titulo}</h1><p[^>]*>[^<]{40,}</p></header>`));
  });
}
