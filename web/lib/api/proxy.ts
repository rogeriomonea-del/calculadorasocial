/**
 * Encaminhamento de /api/v1/* para a API. O navegador só fala com a mesma origem; quem sabe onde a API
 * está é o servidor do Next, pela variável de servidor API_URL (lida a cada requisição, nunca embutida no
 * bundle do cliente).
 */

export const API_URL_PADRAO = "http://127.0.0.1:8000";
export const PREFIXO_API = "/api/v1";

/** Base da API sem barra final; API_URL vazia ou inválida cai no padrão local. */
export function baseDaApi(apiUrl: string | undefined): string {
  const bruto = apiUrl?.trim() || API_URL_PADRAO;
  try {
    const url = new URL(bruto);
    if (url.protocol !== "http:" && url.protocol !== "https:") return API_URL_PADRAO;
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return API_URL_PADRAO;
  }
}

/** URL de destino de uma requisição /api/v1/...: mesmo caminho e mesma query, na base da API. */
export function destinoDaApi(caminho: string, busca: string, apiUrl: string | undefined): string | null {
  if (caminho !== PREFIXO_API && !caminho.startsWith(`${PREFIXO_API}/`)) return null;
  return `${baseDaApi(apiUrl)}${caminho}${busca}`;
}
