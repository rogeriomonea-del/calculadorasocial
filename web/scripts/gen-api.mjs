// Gera lib/api/schema.d.ts a partir de ../api/openapi.json (openapi-typescript).
// Com --check, compara com o arquivo commitado e sai com código 1 se estiver desatualizado.
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import openapiTS, { astToString } from "openapi-typescript";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const especificacao = resolve(raiz, "../api/openapi.json");
const destino = resolve(raiz, "lib/api/schema.d.ts");

const CABECALHO = [
  "/**",
  " * ARQUIVO GERADO — não edite à mão.",
  " * Fonte: api/openapi.json. Regenere com `pnpm gen:api`; `pnpm gen:api:check` acusa divergência.",
  " */",
  "",
  "",
].join("\n");

const ast = await openapiTS(pathToFileURL(especificacao));
const gerado = CABECALHO + astToString(ast);

if (process.argv.includes("--check")) {
  const atual = await readFile(destino, "utf8").catch(() => "");
  if (atual !== gerado) {
    console.error("lib/api/schema.d.ts está desatualizado em relação a api/openapi.json. Rode `pnpm gen:api`.");
    process.exit(1);
  }
  console.log("lib/api/schema.d.ts em dia com api/openapi.json.");
} else {
  await writeFile(destino, gerado);
  console.log(`Gerado ${destino}`);
}
