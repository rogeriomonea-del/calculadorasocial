/** Índice da página /_design: seções (h2) e subseções (h3) com as âncoras. */

export interface ItemIndice {
  id: string;
  titulo: string;
  itens?: readonly (readonly [string, string])[];
}

export const SECOES_FUNDACAO: readonly ItemIndice[] = [
  { id: "cores", titulo: "Cores" },
  { id: "contraste", titulo: "Contraste" },
  { id: "tipografia", titulo: "Tipografia" },
  { id: "numeros", titulo: "Números" },
  { id: "raios", titulo: "Raios" },
  { id: "espacos", titulo: "Espaçamento" },
  { id: "sombras", titulo: "Sombras" },
  { id: "foco", titulo: "Foco e estados" },
];

export const SECOES_COMPONENTES = [
  { id: "acoes", titulo: "Ações", itens: [["botao", "Button"], ["segmentado", "SegmentedControl"]] },
  { id: "entradas", titulo: "Entradas", itens: [["dinheiro", "MoneyInput"], ["idade", "AgeSlider"], ["contador", "NumberStepper"], ["uf", "UfSelect"]] },
  { id: "selecao", titulo: "Seleção e navegação", itens: [["chips", "FilterChip"], ["abas", "Tabs"]] },
  {
    id: "sobreposicoes",
    titulo: "Sobreposições",
    itens: [["tooltip", "Tooltip"], ["popover", "Popover e fonte"], ["dialogo", "Dialog e Sheet"], ["paleta", "Command"], ["toast", "Toast"]],
  },
  { id: "feedback", titulo: "Feedback", itens: [["skeleton", "Skeleton"], ["badge", "Badge e Separator"], ["estados-vazios", "Vazio e erro"], ["avisos", "InlineNotice"]] },
  { id: "resultados", titulo: "Resultados", itens: [["hero", "HeroCard"], ["resultado", "ResultCard"]] },
] as const;


export const SECOES_GRAFICOS = [
  {
    id: "graficos",
    titulo: "Gráficos",
    itens: [
      ["grafico-curva", "DistributionCurve"],
      ["grafico-densidade", "DensityBars"],
      ["grafico-lorenz", "LorenzCurve"],
      ["grafico-ranking", "RankingBars"],
      ["grafico-serie", "TimeSeries"],
      ["grafico-mapa-br", "ChoroplethBR"],
      ["grafico-mapa-mundo", "ChoroplethWorld"],
      ["grafico-cem", "HundredPeople"],
      ["grafico-comparacao", "PercentileCompare"],
    ],
  },
] as const;
