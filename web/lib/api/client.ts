import createClient from "openapi-fetch";

import type { paths } from "./schema";

/**
 * Cliente tipado da API. O navegador chama a mesma origem (`/api/v1/...`); o middleware do Next
 * encaminha para API_URL, uma variável de servidor. Nenhuma URL de API vai no bundle.
 * Todos os tipos vêm de `schema.d.ts`, gerado de `api/openapi.json` por `pnpm gen:api`.
 */
export const api = createClient<paths>({ baseUrl: "" });

export type { paths, components, operations } from "./schema";
