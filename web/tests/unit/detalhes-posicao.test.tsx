/** Detalhes da posição (contagem e analogias do topo) nos cartões e o bloco "O que este número não mostra". */

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BlocoLacunasReceitaView } from "@/components/produto/bloco-lacunas-receita";
import {
  CartaoCamada,
  DetalhesPosicao,
  detalhesDaPosicao,
} from "@/components/produto/resultados";
import real from "@/lib/fixtures/irpf-faixas-topo.json";
import {
  blocoLacunasReceita,
  fraseContagem,
  frasePosicao,
  type FaixasTopoIrpf,
} from "@/lib/resumos";

vi.mock("@/lib/api/hooks", () => ({
  useMetadados: () => ({ data: [], isError: false }),
}));

afterEach(cleanup);

const FONTE = {
  dataset_id: "x",
  ano_ref: 2024,
  fonte: "RFB",
  url: "https://example.org",
  localizacao: "",
  versao: "1",
  fetched_at: "2025-01-01",
  licenca: "",
} as never;
const fonteDe = () => ({ nome: "RFB" }) as never;

function camada(percentil: number, total = 41_700_000) {
  return {
    camada: "br_irpf",
    titulo: "Declarantes de IRPF",
    universo: "entre declarantes de IRPF",
    disponivel: true,
    motivo: null,
    avisos: [],
    resultados: [
      {
        rotulo: "Brasil",
        ano: 2024,
        valor_usado: 1,
        moeda: "BRL",
        conversoes: [],
        fonte: FONTE,
        populacao: {
          total,
          unidade: "declarantes",
          fonte: FONTE,
          n_amostra: null,
          nota: null,
          abaixo: (total * percentil) / 100,
        },
        resultado: {
          disponivel: true,
          percentil,
          faixa: null,
          cauda_aberta: false,
          cauda_inferior: false,
          rotulo: null,
          motivo: null,
          avisos: [],
        },
      },
    ],
  } as never as Parameters<typeof detalhesDaPosicao>[0] & {
    resultados: Parameters<typeof detalhesDaPosicao>[1][];
  };
}

function cartao(percentil: number, modo: "percentil" | "acima" | "cem") {
  const c = camada(percentil);
  render(
    <CartaoCamada
      camada={c}
      modo={modo}
      fonteDe={fonteDe}
      itemPrincipal={c.resultados[0]}
      mostrarOutros={false}
    />,
  );
  return c;
}

describe("DetalhesPosicao", () => {
  it("não renderiza nada sem contagem nem analogias", () => {
    const { container } = render(
      <DetalhesPosicao contagem={null} analogias={[]} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("contagem como parágrafo e analogias como itens sob o kicker", () => {
    render(<DetalhesPosicao contagem="Contagem." analogias={["A", "B"]} />);
    expect(screen.getByText("Contagem.").tagName).toBe("P");
    expect(screen.getByText("Para ter a dimensão")).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("só a contagem: sem kicker nem lista", () => {
    render(<DetalhesPosicao contagem="Contagem." analogias={[]} />);
    expect(screen.queryByText("Para ter a dimensão")).toBeNull();
    expect(screen.queryByRole("list")).toBeNull();
  });
});

describe("CartaoCamada com os detalhes de frasePosicao", () => {
  it("fora do topo: a contagem aparece e não há analogias", () => {
    const c = cartao(80, "percentil");
    const contagem = fraseContagem(c, c.resultados[0]!)!;
    expect(contagem).toBeTruthy();
    expect(screen.getByText(contagem)).toBeTruthy();
    expect(screen.queryByText("Para ter a dimensão")).toBeNull();
  });

  it("no topo (P99,5): contagem e as analogias de frasePosicao", () => {
    const c = cartao(99.5, "percentil");
    const detalhes = frasePosicao(c, c.resultados[0]!, "percentil").detalhes!;
    expect(detalhes.length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Para ter a dimensão")).toBeTruthy();
    for (const d of detalhes) expect(screen.getByText(d)).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(detalhes.length - 1);
  });

  it('modo "Acima de N": a frase principal já traz a contagem, que não se repete', () => {
    const c = cartao(80, "acima");
    const item = c.resultados[0]!;
    expect(frasePosicao(c, item, "acima").texto).toMatch(/à frente de/);
    expect(detalhesDaPosicao(c, item, "acima").contagem).toBeNull();
    expect(screen.queryByText(fraseContagem(c, item)!)).toBeNull();
  });

  it('modo "acima" no topo: sem a contagem, mas com as analogias', () => {
    const c = cartao(99.5, "acima");
    const d = detalhesDaPosicao(c, c.resultados[0]!, "acima");
    expect(d.contagem).toBeNull();
    expect(d.analogias.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Para ter a dimensão")).toBeTruthy();
  });

  it('modo "Se fossem 100": a frase não diz a contagem, então ela aparece', () => {
    const c = cartao(80, "cem");
    const item = c.resultados[0]!;
    expect(frasePosicao(c, item, "cem").texto).toMatch(/fossem 100/);
    expect(screen.getByText(fraseContagem(c, item)!)).toBeTruthy();
  });
});

describe("BlocoLacunasReceitaView", () => {
  const faixas = real as unknown as FaixasTopoIrpf;
  const bloco = (renda: number, p: number | null) =>
    blocoLacunasReceita({
      rendaAnual: renda,
      faixasTopo: faixas,
      percentilIrpf: p,
    });

  it("aparece com a linha da faixa do usuário marcada", () => {
    const b = bloco(3_600_000, 99.93)!;
    render(<BlocoLacunasReceitaView bloco={b} />);
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "O que este número não mostra",
      }),
    ).toBeTruthy();
    // textContent exato: o texto traz espaços sem quebra que o normalizador do Testing Library colapsaria
    const ps = screen.getAllByText(() => true, { selector: "p" });
    for (const p of b.paragrafos)
      expect(ps.some((el) => el.textContent === p)).toBe(true);
    const linhas = screen.getAllByRole("row");
    expect(linhas).toHaveLength(9); // cabeçalho + 8 faixas
    const atuais = linhas.filter((l) => l.getAttribute("aria-current"));
    expect(atuais).toHaveLength(1);
    expect(within(atuais[0]!).getByText("De 160 a 240")).toBeTruthy();
    expect(within(atuais[0]!).getByText("Você")).toBeTruthy();
  });

  it("some quando a função devolve null (renda baixa ou percentil < 99)", () => {
    expect(bloco(72_000, 99.9)).toBeNull();
    expect(bloco(3_600_000, 98)).toBeNull();
    expect(bloco(3_600_000, null)).toBeNull();
  });
});
