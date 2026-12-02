import createClient from "openapi-fetch";

import type { paths } from "./schema";

/** URL base da API; em produção vem de NEXT_PUBLIC_API_URL (embutida no build). */
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/**
 * Cliente tipado da API. Todos os tipos vêm de `schema.d.ts`, gerado de `api/openapi.json`
 * por `pnpm gen:api` — nenhum tipo de API é escrito à mão.
 */
export const api = createClient<paths>({ baseUrl: API_BASE_URL });

export type { paths, components, operations } from "./schema";
