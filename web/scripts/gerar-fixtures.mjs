#!/usr/bin/env node
/**
 * Grava em lib/fixtures/ respostas pequenas e REAIS da API local, usadas pela página /_design
 * (que não faz rede). Suba a API antes:
 *   cd ../api && uv run uvicorn app.main:app --port 8000 --no-access-log
 * Uso: node scripts/gerar-fixtures.mjs [--api http://localhost:8000]
 *
 * Para manter os arquivos pequenos, a `fonte` repetida em cada item  de mapa e de série vira null,
 * e as `conversoes` da série ficam só no primeiro ano (são iguais em todos)
 * (o schema aceita null; a fonte da resposta continua no topo).
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const destino = resolve(raiz, "lib/fixtures");
const iApi = process.argv.indexOf("--api");
const api = (iApi > 0 ? process.argv[iApi + 1] : undefined) ?? "http://localhost:8000";

/** Perfil de exemplo usado em /_design (o mesmo dos cartões da fase 4). */
const PERFIL = {
  renda_pessoal_mensal: 4500,
  renda_familiar_mensal: 9000,
  pessoas_na_familia: 3,
  idade: 34,
  sexo: "feminino",
  uf: "PE",
  bens: 250000,
};
const FILTROS = { conceito_ir: "RB4", conversao_eua: "ppc" };
/** Perfil com renda acima do P99 da população, para mostrar a cauda aberta. */
const PERFIL_CAUDA = { renda_familiar_mensal: 150000, pessoas_na_familia: 2, uf: "PE" };

async function pedir(caminho, corpo) {
  const resp = await fetch(`${api}/api/v1${caminho}`, {
    method: corpo ? "POST" : "GET",
    headers: corpo ? { "content-type": "application/json" } : undefined,
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  if (!resp.ok) throw new Error(`${caminho}: HTTP ${resp.status} ${await resp.text()}`);
  return resp.json();
}

const semFonteNosItens = (mapa) => ({ ...mapa, itens: mapa.itens.map((i) => ({ ...i, fonte: null })) });
const serieSemFonteNosItens = (serie) => ({
  ...serie,
  pontos: serie.pontos.map((p, n) => ({
    ...p,
    itens: p.itens.map((i) => ({ ...i, fonte: null, conversoes: n === 0 ? i.conversoes : [] })),
  })),
});

const arquivos = {
  "distribuicao-br-populacao-pc.json": await pedir("/distribuicoes/br_populacao_pc"),
  "concentracao-br-irpf.json": await pedir("/concentracao/br_irpf"),
  "mapa-br-p50.json": semFonteNosItens(await pedir("/mapa/br_populacao_pc?metrica=p50")),
  "mapa-mundo.json": semFonteNosItens(await pedir("/mapa/mundo_bem_estar?metrica=media_bin_p50")),
  "serie-mundo-bem-estar.json": serieSemFonteNosItens(
    await pedir("/serie/mundo_bem_estar", { perfil: PERFIL, filtros: { ...FILTROS, ano: null } }),
  ),
  "serie-br-populacao-pc.json": serieSemFonteNosItens(
    await pedir("/serie/br_populacao_pc", { perfil: PERFIL, filtros: { ...FILTROS, ano: null } }),
  ),
  "posicao-perfil.json": await pedir("/posicao", { perfil: PERFIL, filtros: FILTROS }),
  "posicao-cauda-aberta.json": await (async () => {
    const r = await pedir("/posicao", { perfil: PERFIL_CAUDA, filtros: FILTROS });
    return { ...r, camadas: r.camadas.filter((c) => c.camada === "br_populacao_pc") };
  })(),
};

await mkdir(destino, { recursive: true });
for (const [nome, dados] of Object.entries(arquivos)) {
  const texto = `${JSON.stringify(dados)}\n`; // compacto: são arquivos gerados
  await writeFile(resolve(destino, nome), texto);
  console.log(`lib/fixtures/${nome}  ${(texto.length / 1024).toFixed(1)} KiB`);
}
