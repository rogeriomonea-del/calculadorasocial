import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  useComparacaoFortunas,
  useComparacaoLiquidez,
  useDistribuicao,
  useDistribuicoes,
  useGrandesFortunas,
  useLiquidez,
  useReferencias,
} from "@/lib/api/hooks";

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

describe("grandes fortunas", () => {
  it("a lista é um GET sem parâmetros; a comparação leva o perfil só no corpo de um POST", async () => {
    renderHook(() => useGrandesFortunas(), { wrapper: envoltorio() });
    await waitFor(() => expect(GET).toHaveBeenCalledTimes(1));
    expect(GET.mock.calls[0]?.[0]).toBe("/api/v1/grandes-fortunas");
    expect(JSON.stringify(GET.mock.calls[0]?.[1]?.params ?? {})).toBe("{}");

    const perfil = { bens: 800000, renda_pessoal_mensal: 6000 };
    renderHook(() => useComparacaoFortunas(perfil), { wrapper: envoltorio() });
    await waitFor(() => expect(POST).toHaveBeenCalledTimes(1));
    expect(POST.mock.calls[0]?.[0]).toBe("/api/v1/grandes-fortunas/comparacao");
    expect(POST.mock.calls[0]?.[1]).toMatchObject({ body: { perfil } });
    expect(JSON.stringify(POST.mock.calls[0]?.[1]?.params ?? {})).not.toContain("800000");
  });

  it("com o perfil vazio, não pede nada", async () => {
    renderHook(() => useComparacaoFortunas({}), { wrapper: envoltorio() });
    await new Promise((r) => setTimeout(r, 30));
    expect(POST).not.toHaveBeenCalled();
  });
});

describe("liquidez", () => {
  it("a régua é um GET sem parâmetros; a comparação leva os investimentos só no corpo de um POST", async () => {
    renderHook(() => useLiquidez(), { wrapper: envoltorio() });
    await waitFor(() => expect(GET).toHaveBeenCalledTimes(1));
    expect(GET.mock.calls[0]?.[0]).toBe("/api/v1/liquidez");
    expect(JSON.stringify(GET.mock.calls[0]?.[1]?.params ?? {})).toBe("{}");

    const perfil = { investimentos: 150000, renda_pessoal_mensal: 6000 };
    renderHook(() => useComparacaoLiquidez(perfil), { wrapper: envoltorio() });
    await waitFor(() => expect(POST).toHaveBeenCalledTimes(1));
    expect(POST.mock.calls[0]?.[0]).toBe("/api/v1/liquidez/comparacao");
    expect(POST.mock.calls[0]?.[1]).toMatchObject({ body: { perfil } });
    expect(JSON.stringify(POST.mock.calls[0]?.[1]?.params ?? {})).not.toContain("150000");
  });

  it("com o perfil vazio, não pede nada", async () => {
    renderHook(() => useComparacaoLiquidez({}), { wrapper: envoltorio() });
    await new Promise((r) => setTimeout(r, 30));
    expect(POST).not.toHaveBeenCalled();
  });
});
