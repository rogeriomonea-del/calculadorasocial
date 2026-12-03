import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { gerarCsv, nomeArquivo, type TabelaDados } from "@/lib/charts/csv";
import {
  arredondarLimite,
  classesSequenciais,
  faixasDensidade,
  indiceFaixa,
  intervalos,
  linhasComparacao,
  pessoasAbaixo,
  pontosCdf,
  rankingDoMapa,
  rotulosClasses,
  separarProjecao,
  seriesDoUsuario,
  type RespostaDistribuicoes,
  type RespostaMapa,
  type RespostaPosicao,
  type RespostaSerieUsuario,
} from "@/lib/charts/dados";
import { coresDoTema, criarTema, esquecerCoresLidas, lerCores, tooltipBase } from "@/lib/charts/theme";
import { SOMBRAS, TEMAS, TOKENS_COR, type Tema } from "@/lib/design/tokens";
import distribuicao from "@/lib/fixtures/distribuicao-br-populacao-pc.json";
import mapaBr from "@/lib/fixtures/mapa-br-p50.json";
import posicao from "@/lib/fixtures/posicao-perfil.json";
import serieMundo from "@/lib/fixtures/serie-mundo-bem-estar.json";

const css = readFileSync(resolve(__dirname, "../../app/globals.css"), "utf8");

/** Valor (hex) de `--nome` no bloco CSS do tema: `:root` para o claro, `[data-tema="escuro"]` para o escuro. */
function variavelCss(nome: string, tema: Tema): string {
  const ini = css.indexOf(tema === "claro" ? ":root,\n  [data-tema=\"claro\"]" : "[data-tema=\"escuro\"] {");
  const m = new RegExp(`--${nome}:\\s*(\\d+) (\\d+) (\\d+);`).exec(css.slice(ini));
  if (!m) throw new Error(`--${nome} ausente no globals.css (${tema})`);
  return `#${[m[1], m[2], m[3]].map((c) => Number(c).toString(16).padStart(2, "0")).join("")}`;
}

describe.each(TEMAS)("tema dos gráficos = tokens do globals.css, tema %s", (tema) => {
  const cores = coresDoTema(tema);

  it("paleta categórica do tema é a sequência --chart-1…8 do CSS", () => {
    expect(cores.categorica).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((n) => variavelCss(`chart-${n}`, tema)));
  });

  it("escala sequencial do tema é a sequência --sequential-1…6 do CSS", () => {
    expect(cores.sequencial).toEqual([1, 2, 3, 4, 5, 6].map((n) => variavelCss(`sequential-${n}`, tema)));
  });

  it("toda cor usada pelo tema ECharts e pelos papéis é um token do tema", () => {
    const tokens = new Set<string>(TOKENS_COR.map((t) => t[tema]));
    // A sombra do tooltip vem do token SOMBRAS.overlay; fora dela nenhuma cor pode ser literal.
    const texto = JSON.stringify([criarTema(cores), cores, tooltipBase(cores)]).split(SOMBRAS.overlay[0]).join("");
    const usados = texto.match(/#[0-9a-f]{3,8}\b/gi) ?? [];
    expect(usados.length).toBeGreaterThan(0);
    expect(usados.filter((h) => !tokens.has(h.toLowerCase()))).toEqual([]);
    expect(texto.match(/\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(\s*\d/gi) ?? []).toEqual([]);
    expect(texto.match(/"(?:white|black|red|green|blue|gray|grey|yellow|orange|purple|pink)"/gi) ?? []).toEqual([]);
  });

  it("o tema tem fundo transparente e grade sólida de 1 px", () => {
    const tema = criarTema(cores);
    expect(tema.backgroundColor).toBe("transparent");
    expect(tema.valueAxis.splitLine.lineStyle).toMatchObject({ width: 1, type: "solid", color: cores.grade });
  });
});

describe("cores lidas do tema ativo (CSS variables computadas)", () => {
  it("seguem data-tema no <html>, com a mesma paleta do registro", () => {
    const raiz = document.documentElement;
    esquecerCoresLidas();
    try {
      for (const tema of TEMAS) {
        raiz.setAttribute("data-tema", tema);
        const lidas = lerCores();
        // jsdom não carrega o globals.css: sem variáveis, vale o registro do tema ativo.
        expect(lidas.fundo).toBe(coresDoTema(tema).fundo);
        expect(lidas.usuario).toBe(coresDoTema(tema).usuario);
      }
      expect(coresDoTema("claro").fundo).not.toBe(coresDoTema("escuro").fundo);
    } finally {
      raiz.removeAttribute("data-tema");
    }
  });

  it("lê as variáveis quando existem", () => {
    const raiz = document.documentElement;
    esquecerCoresLidas();
    try {
      raiz.setAttribute("data-tema", "escuro");
      raiz.style.setProperty("--background", "1 2 3");
      expect(lerCores().fundo).toBe("#010203");
    } finally {
      raiz.style.removeProperty("--background");
      raiz.removeAttribute("data-tema");
      esquecerCoresLidas();
    }
  });
});

describe("CSV", () => {
  const tabela: TabelaDados = {
    colunas: [
      { chave: "rotulo", rotulo: "Faixa" },
      { chave: "valor", rotulo: "Valor (R$)" },
      { chave: "pct", rotulo: "Participação; %" },
    ],
    linhas: [
      { rotulo: "até P5", valor: 299, pct: 5 },
      { rotulo: 'dita "média"', valor: 1234.56, pct: null },
      { rotulo: "linha\nquebrada", valor: -0.5, pct: 12.25 },
    ],
  };

  it("usa ; , vírgula decimal, CRLF e aspas onde precisa", () => {
    expect(gerarCsv(tabela)).toBe(
      [
        'Faixa;Valor (R$);"Participação; %"',
        "até P5;299;5",
        '"dita ""média""";1234,56;',
        '"linha\nquebrada";-0,5;12,25',
        "",
      ].join("\r\n"),
    );
  });

  it("valor ausente na linha vira célula vazia, não 'undefined'", () => {
    expect(gerarCsv({ colunas: [{ chave: "a", rotulo: "A" }, { chave: "b", rotulo: "B" }], linhas: [{ a: 1 }] })).toBe("A;B\r\n1;\r\n");
  });

  it("nome de arquivo sem acento nem espaço", () => {
    expect(nomeArquivo("Distribuição da renda — Brasil 2025", "csv")).toBe("distribuicao-da-renda-brasil-2025.csv");
    expect(nomeArquivo("!!!", "png")).toBe("grafico.png");
  });
});

describe("transformações de dados (fixtures reais)", () => {
  const serie = (distribuicao as RespostaDistribuicoes).series[0];
  if (!serie) throw new Error("fixture sem série");
  const pontos = pontosCdf(serie);

  it("faixas de densidade somam até o último limiar e não têm largura zero", () => {
    const faixas = faixasDensidade(pontos);
    const soma = faixas.reduce((s, f) => s + f.participacao, 0);
    expect(soma).toBeCloseTo(pontos[pontos.length - 1]?.percentil ?? 0);
    expect(faixas[0]).toMatchObject({ de: 0, pDe: 0 });
    for (const f of faixas) expect(f.ate).toBeGreaterThan(f.de);
  });

  it("densidade = participação por 100 unidades de largura", () => {
    expect(faixasDensidade([{ percentil: 10, valor: 200 }, { percentil: 30, valor: 600 }])).toEqual([
      { de: 0, ate: 200, participacao: 10, densidade: 5, pDe: 0, pAte: 10 },
      { de: 200, ate: 600, participacao: 20, densidade: 5, pDe: 10, pAte: 30 },
    ]);
  });

  it("valor acima do último limiar fica fora das faixas (cauda aberta)", () => {
    const faixas = faixasDensidade(pontos);
    expect(indiceFaixa(faixas, 1_000_000)).toBe(-1);
    expect(indiceFaixa(faixas, 2842)).toBeGreaterThan(0);
  });

  it("ranking das UFs: decrescente, com o destaque marcado", () => {
    const r = rankingDoMapa(mapaBr as RespostaMapa, "PE");
    expect(r).toHaveLength(27);
    for (let i = 1; i < r.length; i++) expect(r[i - 1]?.valor ?? 0).toBeGreaterThanOrEqual(r[i]?.valor ?? 0);
    expect(r.filter((i) => i.destaque).map((i) => i.rotulo)).toEqual(["PE"]);
  });

  it("série do usuário: lacunas viram null e a projeção é separada com ponto de junção", () => {
    const dados = seriesDoUsuario(serieMundo as RespostaSerieUsuario);
    expect(dados.series.map((s) => s.rotulo)).toEqual(["mundo", "Brasil", "Estados Unidos"]);
    const iUlt = dados.anos.indexOf(2026);
    expect(dados.projecao[iUlt]).toBe(true);
    expect(dados.series[1]?.valores[iUlt]).toBeNull();
    const { observado, projetado } = separarProjecao([1, 2, 3, 4], [false, false, true, true]);
    expect(observado).toEqual([1, 2, null, null]);
    expect(projetado).toEqual([null, 2, 3, 4]);
    expect(intervalos([2018, 2019, 2020, 2025, 2026], [false, true, false, true, true])).toEqual([
      [2019, 2019],
      [2025, 2026],
    ]);
  });

  it("comparação: tira valores de referência e mantém indisponíveis com motivo", () => {
    const linhas = linhasComparacao(posicao as RespostaPosicao);
    expect(linhas.some((l) => l.camada === "benchmarks")).toBe(false);
    const indisponivel = linhas.find((l) => l.percentil === null);
    expect(indisponivel?.motivo).toBeTruthy();
    expect(linhas.find((l) => l.camada === "br_populacao_pc" && l.recorte === "Brasil")?.percentil).toBeCloseTo(78.73, 1);
  });

  it("classes sequenciais por quantis com limites arredondados", () => {
    const c = classesSequenciais([100, 200, 300, 400, 500, 600, 700], 3);
    expect(c.limites).toEqual([300, 500]);
    expect([100, 299, 300, 650].map(c.classe)).toEqual([0, 0, 1, 2]);
    expect(arredondarLimite(1437)).toBe(1400);
    expect(rotulosClasses([300, 500], String)).toEqual(["abaixo de 300", "300–500", "500 ou mais"]);
  });

  it("100 pessoas: P78,7 → 78 abaixo; cauda aberta e extremos ficam em 0–99", () => {
    expect([78.7, 0, 99.5, 100].map(pessoasAbaixo)).toEqual([78, 0, 99, 99]);
  });
});

describe("formatação dos eixos", () => {
  it("valores redondos sem centavos; centavos só abaixo de 100 quando fracionário", async () => {
    const { formatarValor } = await import("@/lib/charts/dados");
    expect(formatarValor(0, "BRL")).toBe("R$ 0");
    expect(formatarValor(1430, "BRL")).toBe("R$ 1.430");
    expect(formatarValor(30.44, "USD_PPP2021")).toBe("US$ 30,44");
  });

  it("o eixo termina no último limiar mais uma faixa de cauda de 10% do plot, sem arredondar", async () => {
    const { dominioX, FRACAO_CAUDA } = await import("@/components/charts/distribution-curve");
    const pontos = [
      { percentil: 5, valor: 299 },
      { percentil: 99, valor: 15214 },
    ];
    const linear = dominioX(pontos, "linear");
    expect(linear.min).toBe(0);
    expect((linear.max - 15214) / (linear.max - linear.min)).toBeCloseTo(FRACAO_CAUDA, 10);
    const log = dominioX(pontos, "log");
    expect(log.min).toBe(100);
    const l = (v: number) => Math.log10(v);
    expect((l(log.max) - l(15214)) / (l(log.max) - l(log.min))).toBeCloseTo(FRACAO_CAUDA, 10);
  });

  it("em log, a altura da barra é a fatia por dobra de renda (área proporcional às pessoas)", async () => {
    const { densidadePorDobra } = await import("@/lib/charts/dados");
    expect(densidadePorDobra({ de: 1000, ate: 4000, participacao: 10 }, 100)).toBe(5);
    // A faixa que começa em 0 é medida a partir do início do eixo.
    expect(densidadePorDobra({ de: 0, ate: 400, participacao: 6 }, 100)).toBe(3);
  });
});

describe("escala redonda", () => {
  it("teto e intervalo legíveis", async () => {
    const { escalaRedonda } = await import("@/lib/charts/dados");
    expect(escalaRedonda(5.15)).toEqual({ max: 6, intervalo: 2 });
    expect(escalaRedonda(19017)).toEqual({ max: 20000, intervalo: 5000 });
    expect(escalaRedonda(0.9)).toEqual({ max: 1, intervalo: 0.2 });
  });
});
