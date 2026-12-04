#!/usr/bin/env node
/**
 * Copia as malhas GeoJSON do release ativo (data/release/<ACTIVE>/malhas/) para public/maps/,
 * de onde os mapas as carregam sob demanda (fetch), fora do bundle JS.
 * Uso: node scripts/copiar-malhas.mjs [--check]   (--check falha se public/maps divergir)
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const releases = resolve(raiz, "../data/release");
const ativo = (await readFile(resolve(releases, "ACTIVE"), "utf8")).trim();
const origem = resolve(releases, ativo, "malhas");
const destino = resolve(raiz, "public/maps");
const ARQUIVOS = ["br_ufs.geojson", "mundo.geojson"];
const verificar = process.argv.includes("--check");

await mkdir(destino, { recursive: true });
let divergente = false;
for (const nome of ARQUIVOS) {
  // Reserializa sem espaços: o mesmo conteúdo em menos bytes.
  const texto = `${JSON.stringify(JSON.parse(await readFile(resolve(origem, nome), "utf8")))}\n`;
  const alvo = resolve(destino, nome);
  if (verificar) {
    const atual = await readFile(alvo, "utf8").catch(() => "");
    if (atual !== texto) {
      console.error(`public/maps/${nome} difere do release ${ativo}; rode pnpm gen:maps`);
      divergente = true;
    }
  } else {
    await writeFile(alvo, texto);
    console.log(`public/maps/${nome}  ${(texto.length / 1024).toFixed(1)} KiB (release ${ativo})`);
  }
}
if (divergente) process.exit(1);
