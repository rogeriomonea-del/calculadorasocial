// @vitest-environment node
// A curva é desenhada de verdade (ECharts em SVG no servidor) para conferir o que aparece no
// eixo e no topo; no jsdom não há medida de texto.
import { describe, expect, it } from "vitest";

import { opcaoCurva, type MarcadorUsuario } from "@/components/charts/distribution-curve";
import type { PontoCdf } from "@/lib/charts/dados";
import { echarts, garantirTema } from "@/lib/charts/echarts";
import { coresDoTema } from "@/lib/charts/theme";

// Limiares reais do IRPF (RB4, ano-calendário 2024, R$/ano) num subconjunto: a base começa em
// P1 = R$ 0 e P2 = R$ 3, o que espremia a curva e deixava só "1" no eixo do celular.
const IRPF: PontoCdf[] = [
  { percentil: 1, valor: 0 },
  { percentil: 2, valor: 3 },
  { percentil: 3, valor: 2168.01 },
  { percentil: 5, valor: 16852 },
  { percentil: 10, valor: 28758.54 },
  { percentil: 25, valor: 42000 },
  { percentil: 50, valor: 65677.09 },
  { percentil: 75, valor: 120556 },
  { percentil: 90, valor: 241692.83 },
  { percentil: 95, valor: 384176.4 },
  { percentil: 99, valor: 1027602.9 },
  { percentil: 99.9, valor: 5240564.76 },
  { percentil: 99.99, valor: 30453472.72 },
];
const USUARIO: MarcadorUsuario = { valor: 64951, percentil: 49.42 };

interface Texto {
  texto: string;
  x: number;
  y: number;
}

async function desenhar(largura: number, referencias: readonly number[] = [50, 90, 99]): Promise<Texto[]> {
  const { SVGRenderer } = await import("echarts/renderers");
  echarts.use([SVGRenderer]);
  const inst = echarts.init(null as unknown as HTMLElement, garantirTema("claro"), { renderer: "svg", ssr: true, width: largura, height: 280 });
  const opcao = opcaoCurva(IRPF, "BRL", "log", referencias, USUARIO, { largura, compacto: largura < 480, cores: coresDoTema("claro") });
  inst.setOption({ ...opcao, animation: false } as Parameters<typeof inst.setOption>[0]);
  const svg = inst.renderToSVGString();
  inst.dispose();
  return [...svg.matchAll(/<text[^>]*transform="translate\(([-\d.]+) ([-\d.]+)\)"[^>]*>([^<]*)<\/text>/g)].map((m) => ({
    texto: m[3] ?? "",
    x: Number(m[1]),
    y: Number(m[2]),
  }));
}

/** Rótulos do eixo de valores: a linha mais baixa de textos. */
function rotulosEixoX(textos: Texto[]): Texto[] {
  const yMax = Math.max(...textos.map((t) => t.y));
  return textos.filter((t) => t.y === yMax);
}

describe("curva em escala log", () => {
  it.each([358, 900])("o eixo de valores mostra várias décadas em %i px", async (largura) => {
    const eixo = rotulosEixoX(await desenhar(largura));
    expect(eixo.length).toBeGreaterThanOrEqual(3);
    expect(eixo.map((t) => t.texto)).not.toContain("1");
  });

  it("rótulos P50, P90, P99 não se sobrepõem no celular", async () => {
    const refs = (await desenhar(358)).filter((t) => ["P50", "P90", "P99"].includes(t.texto) && t.y < 60);
    expect(refs.map((t) => t.texto).sort()).toEqual(["P50", "P90", "P99"]);
    for (const [i, a] of refs.entries()) {
      for (const b of refs.slice(i + 1)) {
        expect(Math.abs(a.x - b.x) >= 24 || Math.abs(a.y - b.y) >= 10, `${a.texto} × ${b.texto}`).toBe(true);
      }
    }
  });

  it("referências coladas sobem de linha em vez de se sobrepor", async () => {
    const refs = (await desenhar(358, [90, 95, 99])).filter((t) => ["P90", "P95", "P99"].includes(t.texto) && t.y < 60);
    expect(refs).toHaveLength(3);
    for (const [i, a] of refs.entries()) {
      for (const b of refs.slice(i + 1)) {
        expect(Math.abs(a.x - b.x) >= 24 || Math.abs(a.y - b.y) >= 10, `${a.texto} × ${b.texto}`).toBe(true);
      }
    }
  });
});
