"use client";

import * as React from "react";

import { ErrorState } from "@/components/ui/feedback";
import { SkeletonGrafico } from "@/components/ui/skeleton";
import type { TabelaDados } from "@/lib/charts/csv";
import {
  classesComLimites,
  classesSequenciais,
  formatarValor,
  formatarValorCompacto,
  rankingDoMapa,
  rotulosClasses,
  type MoedaApi,
  type RespostaMapa,
} from "@/lib/charts/dados";
import {
  linhaTooltip,
  padraoHachura,
  tituloTooltip,
  useCores,
} from "@/lib/charts/theme";

import { ChartFrame, type ItemLegenda, type PropsMoldura } from "./chart-frame";
import { type ContextoOpcao, EChart, useAtivacaoGrafico } from "./echart";
import { GraficoRanking, tabelaRanking } from "./ranking-bars";

type NomeMalha = "br_ufs" | "mundo";

interface ConfigMalha {
  /** Propriedade do GeoJSON que casa com `ItemMapa.codigo`. */
  propriedade: string;
  proporcao: number;
  alturaMax: number;
  borda: number;
}

const MALHAS: Record<NomeMalha, ConfigMalha> = {
  br_ufs: { propriedade: "codarea", proporcao: 0.95, alturaMax: 440, borda: 1 },
  mundo: { propriedade: "ISO_A3", proporcao: 0.46, alturaMax: 560, borda: 0.5 },
};

export interface ChoroplethProps extends PropsMoldura {
  mapa?: RespostaMapa;
  /** Código (UF IBGE, ex. "26", ou ISO-3, ex. "BRA") ou sigla da região do usuário. */
  destaque?: string;
  /** Texto da legenda para o contorno do destaque. */
  rotuloDestaque?: string;
  /** Formata o valor de cada região (padrão: moeda do mapa). Ex.: percentil, quando o mapa é a posição do perfil. */
  formatar?: (valor: number) => string;
  /** Limites fixos das classes de cor (padrão: quantis dos valores). Ex.: as faixas de posição por país. */
  limites?: readonly number[];
}

type EstadoMalha = "carregando" | "pronta" | "erro";

/**
 * Carrega o módulo de mapas do ECharts e a malha sob demanda (fora do chunk inicial), só quando
 * `ativo` (o mapa chegou perto da tela).
 */
function useMalha(nome: NomeMalha, ativo: boolean): [EstadoMalha, () => void] {
  const [estado, setEstado] = React.useState<EstadoMalha>("carregando");
  const [tentativa, setTentativa] = React.useState(0);
  React.useEffect(() => {
    if (!ativo) return;
    let vivo = true;
    setEstado("carregando");
    import("@/lib/charts/echarts-mapa")
      .then((m) => m.carregarMalha(nome))
      .then(() => vivo && setEstado("pronta"))
      .catch(() => vivo && setEstado("erro"));
    return () => {
      vivo = false;
    };
  }, [nome, tentativa, ativo]);
  return [estado, () => setTentativa((t) => t + 1)];
}

function GraficoMapa({
  malha,
  mapa,
  destaque,
  corDe,
  rotulo,
  formatar,
}: {
  malha: NomeMalha;
  mapa: RespostaMapa;
  destaque?: string;
  corDe: (valor: number) => string;
  rotulo: string;
  formatar: (valor: number) => string;
}) {
  const cfg = MALHAS[malha];
  const opcao = React.useCallback(
    ({ cores }: ContextoOpcao) => {
      const hachura = padraoHachura();
      return {
        tooltip: { trigger: "item" },
        series: [
          {
            type: "map",
            map: malha,
            nameProperty: cfg.propriedade,
            roam: false,
            selectedMode: false,
            // Caixa inteira do gráfico; o ECharts mantém a proporção da malha e centraliza.
            left: 4,
            right: 4,
            top: 4,
            bottom: 4,
            aspectScale: malha === "mundo" ? 1 : 0.92,
            itemStyle: {
              areaColor: hachura,
              borderColor: cores.fundo,
              borderWidth: cfg.borda,
            },
            emphasis: {
              label: { show: false },
              itemStyle: {
                areaColor: hachura,
                borderColor: cores.texto,
                borderWidth: 1,
              },
            },
            label: { show: false },
            data: mapa.itens.map((i) => {
              const cor =
                i.disponivel && i.valor !== null ? corDe(i.valor) : hachura;
              const ehDestaque = i.codigo === destaque || i.sigla === destaque;
              return {
                name: i.codigo,
                value: i.disponivel ? i.valor : null,
                nomeLegivel: i.nome ?? i.sigla ?? i.codigo,
                itemStyle: {
                  areaColor: cor,
                  // A região de quem consulta é a única na cor da marca (contorno).
                  ...(ehDestaque
                    ? { borderColor: cores.usuario, borderWidth: 2 }
                    : {}),
                },
                emphasis: {
                  itemStyle: {
                    areaColor: cor,
                    borderColor: cores.texto,
                    borderWidth: 1.5,
                  },
                },
                z: ehDestaque ? 3 : 1,
              };
            }),
            tooltip: {
              formatter: (p: {
                name: string;
                value: number | null;
                data?: { nomeLegivel: string };
              }) =>
                tituloTooltip(p.data?.nomeLegivel ?? p.name) +
                linhaTooltip(
                  mapa.rotulo_metrica,
                  typeof p.value === "number" && Number.isFinite(p.value)
                    ? formatar(p.value)
                    : "sem dado",
                ),
            },
          },
        ],
      };
    },
    [malha, cfg, mapa, destaque, corDe, formatar],
  );
  return (
    <EChart
      opcao={opcao}
      altura={({ largura }) =>
        Math.min(
          cfg.alturaMax,
          Math.max(200, Math.round(largura * cfg.proporcao)),
        )
      }
      rotulo={rotulo}
    />
  );
}

function tabelaMapa(
  mapa: RespostaMapa,
  formatar: (v: number) => string,
  destaque?: string,
): TabelaDados {
  const itens = rankingDoMapa(mapa, destaque);
  return tabelaRanking(
    itens,
    `${mapa.rotulo_metrica} (${mapa.unidade})`,
    formatar,
  );
}

function Choropleth({
  malha,
  mapa,
  destaque,
  rotuloDestaque,
  estado,
  comRanking,
  formatar,
  limites,
  ...moldura
}: ChoroplethProps & { malha: NomeMalha; comRanking?: boolean }) {
  // O esqueleto do mapa é o alvo observado: a malha só é pedida quando ele chega perto da tela.
  const cores = useCores();
  const [alvoMapa, setAlvoMapa] = React.useState<HTMLDivElement | null>(null);
  const [estadoMalha, tentarDeNovo] = useMalha(
    malha,
    useAtivacaoGrafico(alvoMapa),
  );
  const [modo, setModo] = React.useState<"mapa" | "ranking">("mapa");
  // O mapa-múndi fica ilegível com menos de 640 px (a Europa vira poucos pixels): no celular ele
  // abre no ranking. Decidido no cliente, depois da hidratação.
  React.useEffect(() => {
    if (malha === "mundo" && window.matchMedia("(max-width: 639px)").matches)
      setModo("ranking");
  }, [malha]);
  const moeda: MoedaApi = mapa?.moeda ?? "BRL";
  const disponiveis = React.useMemo(
    () =>
      (mapa?.itens ?? [])
        .filter((i) => i.disponivel && i.valor !== null)
        .map((i) => i.valor as number),
    [mapa],
  );
  const classes = React.useMemo(
    () =>
      limites
        ? classesComLimites(limites)
        : classesSequenciais(disponiveis, cores.sequencial.length),
    [disponiveis, limites, cores.sequencial.length],
  );
  const corDe = React.useCallback(
    (v: number) =>
      cores.sequencial[
        Math.round(
          (classes.classe(v) * (cores.sequencial.length - 1)) /
            Math.max(classes.limites.length, 1),
        )
      ] ?? cores.neutro,
    [classes, cores],
  );
  const ranking = React.useMemo(
    () => (mapa ? rankingDoMapa(mapa, destaque) : []),
    [mapa, destaque],
  );
  // No mundo (mais de 200 países) o ranking mostra os maiores e o destaque; o resto fica em Ver dados.
  const rankingVisivel = React.useMemo(
    () =>
      malha === "mundo"
        ? ranking.filter((i, n) => n < LIMITE_RANKING_MUNDO || i.destaque)
        : ranking,
    [malha, ranking],
  );
  const fmtRanking = React.useCallback(
    (v: number) => (formatar ? formatar(v) : formatarValorCompacto(v, moeda)),
    [formatar, moeda],
  );
  const fmt = React.useCallback(
    (v: number) => (formatar ? formatar(v) : formatarValor(v, moeda)),
    [formatar, moeda],
  );
  const estadoFinal =
    estado ?? (mapa ? (disponiveis.length ? "pronto" : "vazio") : "carregando");

  const rotulos = rotulosClasses(classes.limites, fmtRanking);
  const semDado = (mapa?.itens.length ?? 0) - disponiveis.length;
  const legenda: ItemLegenda[] =
    modo === "mapa"
      ? [
          ...rotulos.map((r, i) => ({
            rotulo: r,
            cor: corDe(i === 0 ? -Infinity : (classes.limites[i - 1] ?? 0)),
          })),
          { rotulo: "sem dado", forma: "hachura" as const },
          ...(destaque && rotuloDestaque
            ? [
                {
                  rotulo: rotuloDestaque,
                  cor: cores.usuario,
                  forma: "linha" as const,
                },
              ]
            : []),
        ]
      : [];

  const destaqueItem = ranking.find((i) => i.destaque);
  const descricao = mapa
    ? `Mapa coroplético de ${mapa.rotulo_metrica} em ${mapa.itens.length} regiões, ${mapa.ano}; ` +
      `maior valor ${ranking[0]?.nome} (${ranking[0]?.valor != null ? fmt(ranking[0].valor) : "sem dado"})` +
      (destaqueItem
        ? `; ${destaqueItem.nome}: ${destaqueItem.valor != null ? fmt(destaqueItem.valor) : "sem dado"}`
        : "") +
      (semDado ? `; ${semDado} sem dado.` : ".")
    : "";

  return (
    <ChartFrame
      {...moldura}
      estado={estadoFinal}
      forma={modo === "mapa" ? "mapa" : "barras-h"}
      altura={MALHAS[malha].alturaMax * 0.8}
      dados={mapa ? tabelaMapa(mapa, fmt, destaque) : undefined}
      legenda={legenda}
      modo={
        comRanking
          ? {
              rotulo: "Visualização",
              opcoes: [
                { valor: "mapa", rotulo: "Mapa" },
                { valor: "ranking", rotulo: "Ranking" },
              ],
              valor: modo,
              onValorChange: setModo,
            }
          : undefined
      }
    >
      {mapa && modo === "ranking" ? (
        <GraficoRanking
          itens={rankingVisivel}
          formatar={fmtRanking}
          rotulo={descricao}
        />
      ) : null}
      {mapa && modo === "mapa" && estadoMalha === "carregando" ? (
        <div ref={setAlvoMapa}>
          <SkeletonGrafico
            forma="mapa"
            altura={MALHAS[malha].alturaMax * 0.8}
            rotulo="Carregando o mapa"
          />
        </div>
      ) : null}
      {mapa && modo === "mapa" && estadoMalha === "erro" ? (
        <ErrorState
          titulo="Não foi possível carregar o mapa"
          descricao="A malha geográfica não chegou. Os dados continuam na tabela (Ver dados)."
          onTentarDeNovo={tentarDeNovo}
        />
      ) : null}
      {mapa && modo === "mapa" && estadoMalha === "pronta" ? (
        <GraficoMapa
          malha={malha}
          mapa={mapa}
          destaque={destaque}
          corDe={corDe}
          rotulo={descricao}
          formatar={fmt}
        />
      ) : null}
    </ChartFrame>
  );
}

/** Mapa das UFs com escala sequencial (6 classes por quantis) e alternância para ranking. */
export function ChoroplethBR(props: ChoroplethProps) {
  return (
    <Choropleth malha="br_ufs" comRanking rotuloDestaque="Sua UF" {...props} />
  );
}

const LIMITE_RANKING_MUNDO = 15;

/** Mapa-múndi por país; países sem dado ficam hachurados. No celular abre no ranking. */
export function ChoroplethWorld(props: ChoroplethProps) {
  return (
    <Choropleth malha="mundo" comRanking rotuloDestaque="Brasil" {...props} />
  );
}
