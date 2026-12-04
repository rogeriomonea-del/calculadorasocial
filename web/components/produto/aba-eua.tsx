"use client";

import { UserRound } from "lucide-react";
import { useQueryStates } from "nuqs";
import * as React from "react";

import { ResultCard } from "@/components/cards/result-card";
import {
  DistributionCurve,
  type MarcadorUsuario,
} from "@/components/charts/distribution-curve";
import { EmptyState, InlineNotice } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/skeleton";
import { SourcePopover } from "@/components/ui/source-popover";
import type { components } from "@/lib/api/client";
import { useDistribuicao, usePosicao } from "@/lib/api/hooks";
import { pontosCdf } from "@/lib/charts/dados";
import {
  conversaoDolar,
  formatarValor,
  frasePosicao,
  resumoConversaoEua,
  rotuloPosicao,
  type CamadaComResultados,
  type Frase,
  type Item,
} from "@/lib/resumos";
import {
  conversaoEua,
  OPCOES_URL,
  PARSERS_ESCALA_LOG,
} from "@/lib/state/filtros";
import { perfilParaApi } from "@/lib/state/perfil";
import { useDebounced, usePerfil } from "@/lib/state/perfil-contexto";

import { estadoDoErro } from "./recorte";
import {
  GRADE_2COL,
  AvisoModoAcima,
  CartaoCamada,
  comoFrase,
  TextoResumo,
  useFontes,
} from "./resultados";

type S = components["schemas"];
type Conversao = "ppc" | "cambio";

const NOME_CONVERSAO: Record<Conversao, string> = {
  ppc: "Pela PPC",
  cambio: "Pelo câmbio",
};

function camadaDe(
  resp: S["RespostaPosicao"] | undefined,
  id: string,
): (CamadaComResultados & { unidade: string }) | undefined {
  return resp?.camadas.find((c) => c.camada === id);
}

function marcador(
  item: Item | undefined,
  serie: S["Serie"] | undefined,
): MarcadorUsuario | undefined {
  if (
    !item?.resultado.disponivel ||
    item.valor_usado === null ||
    !serie ||
    serie.ano !== item.ano ||
    serie.moeda !== item.moeda
  )
    return undefined;
  return {
    valor: item.valor_usado,
    percentil: item.resultado.cauda_aberta ? null : item.resultado.percentil,
    caudaAberta: item.resultado.cauda_aberta,
  };
}

/** O mesmo valor nas duas conversões: dólares, posição e o fator (com o ano) que a API usou. */
function Equivalentes({
  titulo,
  periodo,
  itens,
  emUso,
  carregando,
}: {
  titulo: string;
  periodo: string;
  itens: Record<Conversao, Item | undefined>;
  emUso: Conversao;
  carregando: boolean;
}) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">{titulo}</h3>
      <dl className="mt-3 grid gap-x-8 gap-y-5 border-t border-border pt-4 sm:grid-cols-2">
        {(["ppc", "cambio"] as const).map((c) => {
          const item = itens[c];
          const conv = item ? conversaoDolar(item) : null;
          return (
            <div key={c}>
              <dt className="text-xs text-muted-foreground">
                {NOME_CONVERSAO[c]}
                {c === emUso ? " (em uso nesta aba)" : ""}
              </dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                {item?.resultado.disponivel && item.valor_usado !== null ? (
                  <>
                    {formatarValor(item.valor_usado, item.moeda)}
                    {periodo ? (
                      <span className="text-sm font-normal text-foreground-soft">
                        {" "}
                        {periodo}
                      </span>
                    ) : null}
                  </>
                ) : carregando ? (
                  <Skeleton className="h-6 w-28" />
                ) : (
                  <span className="text-sm font-normal text-foreground-soft">
                    {comoFrase(item?.resultado.motivo ?? "indisponível")}
                  </span>
                )}
              </dd>
              {item?.resultado.disponivel &&
              item.resultado.percentil !== null ? (
                <dd className="mt-0.5 text-sm tabular-nums text-foreground-soft">
                  {rotuloPosicao(item.resultado)} ({item.ano})
                </dd>
              ) : null}
              {conv ? (
                <dd className="mt-1 text-xs text-muted-foreground">
                  {comoFrase(conv)}
                </dd>
              ) : null}
            </div>
          );
        })}
      </dl>
    </div>
  );
}

export function AbaEua() {
  const [filtros, setFiltros] = useQueryStates(PARSERS_ESCALA_LOG, OPCOES_URL);
  const { perfil, hidratado } = usePerfil();
  const corpoPerfil = useDebounced(
    React.useMemo(() => perfilParaApi(perfil), [perfil]),
    400,
  );
  const { fonteDe } = useFontes();
  const base = hidratado ? corpoPerfil : {};
  const emUso: Conversao = conversaoEua(filtros.moeda);
  const outra: Conversao = emUso === "ppc" ? "cambio" : "ppc";
  const ano = filtros.ano === null ? {} : { ano: filtros.ano };

  // A renda (Census) segue o ano escolhido; o SCF só tem 2025 e vai sem ano. As duas conversões
  // vêm da API, para mostrar o equivalente em dólares de cada uma.
  const rendaUso = usePosicao(base, { ...ano, conversao_eua: emUso });
  const rendaOutra = usePosicao(base, { ...ano, conversao_eua: outra });
  const patrUso = usePosicao(base, { conversao_eua: emUso });
  const patrOutra = usePosicao(base, { conversao_eua: outra });
  const renda = camadaDe(rendaUso.data, "eua_renda");
  const patr = camadaDe(patrUso.data, "eua_patrimonio");
  const itemRenda = renda?.resultados[0];
  const itemPatr = patr?.resultados[0];
  const rendaPor: Record<Conversao, Item | undefined> = {
    [emUso]: itemRenda,
    [outra]: camadaDe(rendaOutra.data, "eua_renda")?.resultados[0],
  } as Record<Conversao, Item | undefined>;
  const patrPor: Record<Conversao, Item | undefined> = {
    [emUso]: itemPatr,
    [outra]: camadaDe(patrOutra.data, "eua_patrimonio")?.resultados[0],
  } as Record<Conversao, Item | undefined>;

  const distRenda = useDistribuicao("eua_renda", { ...ano, pontos: 200 });
  const serieRenda = distRenda.data?.series[0];
  const distPatr = useDistribuicao("eua_patrimonio", { pontos: 200 });
  const seriePatr =
    distPatr.data?.series.find((s) => s.rotulo === "Estados Unidos") ??
    distPatr.data?.series[0];

  const semPerfil = hidratado && Object.keys(corpoPerfil).length === 0;
  const carregando = rendaUso.isPending && rendaUso.fetchStatus !== "idle";

  const frases: Frase[] = [];
  frases.push(
    ...resumoConversaoEua("renda", "por ano", rendaPor.ppc, rendaPor.cambio),
  );

  if (semPerfil) {
    return (
      <section aria-labelledby="titulo-aba" className="grid gap-8">
        <EmptyState
          icone={<UserRound />}
          titulo="Preencha o perfil para ver a sua posição nos EUA"
          descricao="Preencha a renda familiar mensal para a posição entre os domicílios americanos; com bens (e dívidas), a do patrimônio líquido entre as famílias americanas."
          className="max-w-3xl items-start py-6 text-left"
        />
      </section>
    );
  }

  const unidadeRenda = renda?.unidade ?? "US$/ano por domicílio";
  return (
    <section aria-labelledby="titulo-aba" className="grid gap-12">
      <div className="grid gap-4">
        <div className="grid max-w-3xl gap-3">
          <InlineNotice motivo="conversao" titulo="Domicílio e ano, em dólares">
            {`A renda americana é medida em ${unidadeRenda}: a sua renda familiar mensal entra vezes 12, e o domicílio inteiro conta como uma unidade, sem dividir por pessoa. O patrimônio é o da família, em dólares.`}
          </InlineNotice>
          <AvisoModoAcima modo={filtros.modo} />
        </div>
      </div>

      <section aria-labelledby="titulo-posicoes" className="grid gap-6">
        <h2
          id="titulo-posicoes"
          className="border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl"
        >
          Sua posição nos EUA ({emUso === "ppc" ? "PPC" : "câmbio"})
        </h2>
        <div className={GRADE_2COL}>
          {renda ? (
            <CartaoCamada
              camada={renda}
              modo={filtros.modo}
              fonteDe={fonteDe}
              titulo="Renda domiciliar entre domicílios americanos"
            />
          ) : rendaUso.error ? (
            <ResultCard
              titulo="Renda domiciliar entre domicílios americanos"
              universo=""
              ano={null}
              estado={{
                tipo: "indisponivel",
                motivo: `Não foi possível calcular: ${rendaUso.error.message}.`,
                acao: {
                  rotulo: "Tentar de novo",
                  onClick: () => void rendaUso.refetch(),
                },
              }}
            />
          ) : (
            <ResultCard
              titulo="Renda domiciliar entre domicílios americanos"
              universo=""
              ano={null}
              estado={{ tipo: "carregando" }}
            />
          )}
          {patr ? (
            <CartaoCamada
              camada={patr}
              modo={filtros.modo}
              fonteDe={fonteDe}
              titulo="Patrimônio líquido entre famílias americanas"
            />
          ) : patrUso.error ? (
            <ResultCard
              titulo="Patrimônio líquido entre famílias americanas"
              universo=""
              ano={null}
              estado={{
                tipo: "indisponivel",
                motivo: `Não foi possível calcular: ${patrUso.error.message}.`,
                acao: {
                  rotulo: "Tentar de novo",
                  onClick: () => void patrUso.refetch(),
                },
              }}
            />
          ) : (
            <ResultCard
              titulo="Patrimônio líquido entre famílias americanas"
              universo=""
              ano={null}
              estado={{ tipo: "carregando" }}
            />
          )}
        </div>
      </section>

      <section
        aria-labelledby="titulo-dolares"
        className="grid max-w-4xl gap-6"
      >
        <div className="grid max-w-3xl gap-2">
          <h2
            id="titulo-dolares"
            className="border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl"
          >
            Equivalente em dólares: PPC × câmbio
          </h2>
          <p className="text-sm leading-relaxed text-foreground-soft">
            A PPC converte pelo que o dinheiro compra em cada país; o câmbio,
            pela cotação do dólar no mercado. O fator e o ano de cada conversão
            são os que a API usou.
          </p>
        </div>
        <Equivalentes
          titulo="Renda familiar (por ano)"
          periodo="por ano"
          itens={rendaPor}
          emUso={emUso}
          carregando={carregando}
        />
        <Equivalentes
          titulo="Patrimônio líquido (bens menos dívidas)"
          periodo=""
          itens={patrPor}
          emUso={emUso}
          carregando={carregando}
        />
      </section>

      {frases.length ? (
        <TextoResumo frases={frases} />
      ) : carregando ? (
        <Skeleton className="h-32 w-full max-w-prose" />
      ) : null}

      <DistributionCurve
        titulo="Renda domiciliar nos EUA — curva de distribuição"
        subtitulo={
          serieRenda
            ? `${serieRenda.universo} · ${serieRenda.ano} · ${serieRenda.unidade}`
            : undefined
        }
        estado={
          estadoDoErro(distRenda.error) ??
          (distRenda.data ? (serieRenda ? "pronto" : "vazio") : "carregando")
        }
        textoVazio={{
          titulo: "Sem distribuição de renda neste ano",
          descricao: comoFrase(
            distRenda.error?.message ??
              "a calculadora não recebeu a distribuição",
          ),
        }}
        onTentarDeNovo={() => void distRenda.refetch()}
        pontos={serieRenda ? pontosCdf(serieRenda) : undefined}
        moeda={serieRenda?.moeda}
        unidade={serieRenda?.unidade}
        usuario={marcador(itemRenda, serieRenda)}
        escala={filtros.escala}
        onEscalaChange={(e) => void setFiltros({ escala: e })}
        nota={
          serieRenda ? (
            <span className="flex flex-wrap items-center gap-x-2">
              {`Limiares publicados pelo Census; o seu marcador é a sua renda em dólares ${emUso === "ppc" ? "pela PPC" : "pelo câmbio"}.`}
              <SourcePopover fonte={fonteDe(serieRenda.fonte)} />
            </span>
          ) : undefined
        }
        className="max-w-4xl"
      />

      <DistributionCurve
        titulo="Patrimônio líquido nos EUA — curva de distribuição"
        subtitulo={
          seriePatr
            ? `${seriePatr.universo} · ${seriePatr.ano} · ${seriePatr.unidade}`
            : undefined
        }
        estado={
          estadoDoErro(distPatr.error) ??
          (distPatr.data ? (seriePatr ? "pronto" : "vazio") : "carregando")
        }
        textoVazio={{
          titulo: "Sem distribuição de patrimônio",
          descricao: comoFrase(
            distPatr.error?.message ??
              "a calculadora não recebeu a distribuição",
          ),
        }}
        onTentarDeNovo={() => void distPatr.refetch()}
        pontos={seriePatr ? pontosCdf(seriePatr) : undefined}
        moeda={seriePatr?.moeda}
        unidade={seriePatr?.unidade}
        usuario={marcador(itemPatr, seriePatr)}
        escala={filtros.escala}
        onEscalaChange={(e) => void setFiltros({ escala: e })}
        nota={
          seriePatr ? (
            <span className="flex flex-wrap items-center gap-x-2">
              {`Percentis do Survey of Consumer Finances ${seriePatr.ano}; patrimônio negativo (dívidas maiores que os bens) fica fora da escala log.`}
              <SourcePopover fonte={fonteDe(seriePatr.fonte)} />
            </span>
          ) : undefined
        }
        className="max-w-4xl"
      />
    </section>
  );
}
