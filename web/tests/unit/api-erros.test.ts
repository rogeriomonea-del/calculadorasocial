import { describe, expect, it } from "vitest";

import { chamar, ErroApi, erroDaResposta } from "@/lib/api/erros";
import { chaveDoCorpo } from "@/lib/api/hooks";
import { baseDaApi, destinoDaApi } from "@/lib/api/proxy";

function resposta(status: number) {
  return new Response(null, { status });
}

describe("erros da API", () => {
  it("corpo no formato único vira ErroApi com código, mensagem, detalhe e camada", () => {
    const e = erroDaResposta(422, {
      codigo: "entrada_incompativel",
      mensagem: "entrada incompatível com a camada",
      detalhe: { erros: [{ campo: "perfil.uf", mensagem: "obrigatório nesta camada" }] },
      camada: "br_condicional",
    });
    expect(e).toBeInstanceOf(ErroApi);
    expect(e).toMatchObject({ tipo: "http", status: 422, codigo: "entrada_incompativel", camada: "br_condicional" });
    expect(e.detalhe?.erros[0]?.campo).toBe("perfil.uf");
    expect(e.apiFora).toBe(false);
  });

  it("5xx sem o formato único (proxy sem API) conta como API fora", () => {
    const e = erroDaResposta(500, "Internal Server Error");
    expect(e).toMatchObject({ codigo: "api_indisponivel", status: 500 });
    expect(e.apiFora).toBe(true);
    expect(erroDaResposta(503, { codigo: "release_indisponivel", mensagem: "x", detalhe: null, camada: null }).apiFora).toBe(true);
  });

  it("falha de rede vira ErroApi de rede; cancelamento passa adiante", async () => {
    await expect(chamar(Promise.reject(new TypeError("Failed to fetch")))).rejects.toMatchObject({ tipo: "rede", apiFora: true });
    const abortado = new DOMException("abortado", "AbortError");
    await expect(chamar(Promise.reject(abortado))).rejects.toBe(abortado);
  });

  it("resposta 2xx devolve os dados; não-2xx lança", async () => {
    await expect(chamar(Promise.resolve({ data: { ok: 1 }, response: resposta(200) }))).resolves.toEqual({ ok: 1 });
    await expect(
      chamar(Promise.resolve({ error: { codigo: "camada_inexistente", mensagem: "camada inexistente", detalhe: null, camada: "x" }, response: resposta(404) })),
    ).rejects.toMatchObject({ codigo: "camada_inexistente", status: 404 });
  });

  it("chave de cache de um corpo com perfil não contém os valores", () => {
    const chave = chaveDoCorpo({ perfil: { renda_familiar_mensal: 10000, bens: 800000 }, filtros: {} });
    expect(chave).toMatch(/^h[0-9a-z]+$/);
    expect(chave).not.toMatch(/10000|800000/);
  });
});

describe("encaminhamento /api/v1 → API_URL", () => {
  it("mantém caminho e query, na base configurada", () => {
    expect(destinoDaApi("/api/v1/distribuicoes/br_irpf", "?ano=2024", "http://api:8000/")).toBe(
      "http://api:8000/api/v1/distribuicoes/br_irpf?ano=2024",
    );
    expect(destinoDaApi("/api/v1/posicao", "", undefined)).toBe("http://127.0.0.1:8000/api/v1/posicao");
  });

  it("fora de /api/v1 não encaminha", () => {
    expect(destinoDaApi("/api/v10/x", "", undefined)).toBeNull();
    expect(destinoDaApi("/brasil", "", undefined)).toBeNull();
  });

  it("API_URL vazia, inválida ou sem http(s) cai no padrão local", () => {
    expect(baseDaApi("")).toBe("http://127.0.0.1:8000");
    expect(baseDaApi("não é url")).toBe("http://127.0.0.1:8000");
    expect(baseDaApi("file:///etc/passwd")).toBe("http://127.0.0.1:8000");
    expect(baseDaApi("https://api.exemplo.org/base/")).toBe("https://api.exemplo.org/base");
  });
});
