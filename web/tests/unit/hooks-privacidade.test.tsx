import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useDistribuicao, useDistribuicoes, useReferencias } from "@/lib/api/hooks";

type Chamada = [string, { params?: unknown; body?: unknown }];

const { GET, POST } = vi.hoisted(() => {
  const resposta = (..._args: Chamada) => Promise.resolve({ data: {}, response: new Response("{}", { status: 200 }) });
  return { GET: vi.fn(resposta), POST: vi.fn(resposta) };
});
vi.mock("@/lib/api/client", () => ({ api: { GET, POST } }));

function envoltorio() {
  const cliente = new QueryClient();
  function Envoltorio({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
  }
  return Envoltorio;
}

afterEach(() => {
  cleanup();
  GET.mockClear();
  POST.mockClear();
});

describe("o recorte que pode vir do perfil não vai na query", () => {
  it("distribuição com UF, sexo e faixa etária vai no corpo de um POST", async () => {
    const params = { faixa_etaria: "45-54", sexo: "feminino" as const, uf: "AC", pontos: 200 };
    renderHook(() => useDistribuicao("br_condicional", params), { wrapper: envoltorio() });
    await waitFor(() => expect(POST).toHaveBeenCalledTimes(1));
    expect(GET).not.toHaveBeenCalled();
    expect(POST.mock.calls[0]?.[0]).toBe("/api/v1/distribuicoes/{camada}");
    expect(POST.mock.calls[0]?.[1]).toMatchObject({ params: { path: { camada: "br_condicional" } }, body: params });
    expect(JSON.stringify(POST.mock.calls[0]?.[1]?.params)).not.toContain("AC");
  });

  it("várias distribuições com UF também; sem recorte continua GET (cache HTTP)", async () => {
    renderHook(() => useDistribuicoes("br_populacao_pc", [{ uf: "SP" }, { pontos: 50 }]), { wrapper: envoltorio() });
    await waitFor(() => expect(POST).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(GET).toHaveBeenCalledTimes(1));
    expect(GET.mock.calls[0]?.[1]).toMatchObject({ params: { query: { pontos: 50 } } });
  });

  it("referências com sexo vão no corpo de um POST", async () => {
    renderHook(() => useReferencias("benchmarks", { sexo: "feminino" }), { wrapper: envoltorio() });
    await waitFor(() => expect(POST).toHaveBeenCalledTimes(1));
    expect(GET).not.toHaveBeenCalled();
    expect(POST.mock.calls[0]?.[0]).toBe("/api/v1/referencias/{camada}");
  });
});
