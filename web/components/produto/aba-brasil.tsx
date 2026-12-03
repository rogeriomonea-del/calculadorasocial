"use client";

import { useQueryStates } from "nuqs";
import * as React from "react";

import { ResultCard } from "@/components/cards/result-card";
import { DensityBars } from "@/components/charts/density-bars";
import {
  DistributionCurve,
  type MarcadorUsuario,
} from "@/components/charts/distribution-curve";
import { HundredPeople } from "@/components/charts/hundred-people";
import { TimeSeries } from "@/components/charts/time-series";
import { ErrorState, InlineNotice } from "@/components/ui/feedback";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { SourcePopover } from "@/components/ui/source-popover";
import type { IdCamada } from "@/lib/abas";
import type { components } from "@/lib/api/client";
import type { ErroApi } from "@/lib/api/erros";
import {
  useDistribuicao,
  usePosicoes,
  useSeriesDoUsuario,
  type CorpoPosicao,
} from "@/lib/api/hooks";
import { pontosCdf, seriesDoUsuario } from "@/lib/charts/dados";
import { ufPorSigla } from "@/lib/data/ufs";
import {
  fraseFalta,
  fraseSerie,
  type CamadaComResultados,
  type Frase,
  type Item,
  type PontoSerie,
} from "@/lib/resumos";
import { OPCOES_URL, PARSERS_FILTROS, type Filtros } from "@/lib/state/filtros";
import { perfilParaApi, type PerfilApi } from "@/lib/state/perfil";
import { useDebounced, usePerfil } from "@/lib/state/perfil-contexto";

import { estadoDoErro, juntarCamada, ufsDoRecorte } from "./recorte";
import {
  GRADE_2COL,
  AvisoModoAcima,
  Avisos,
  CartaoCamada,
  comoFrase,
  TextoResumo,
  useFontes,
} from "./resultados";

type S = components["schemas"];
const ALVOS = [75, 90, 99] as const;
const TITULO_CURVA = "Curva de distribuição";

export function AbaBrasil() {
  const [filtros, setFiltros] = useQueryStates(PARSERS_FILTROS, OPCOES_URL);
  const { perfil, hidratado } = usePerfil();
  const corpoPerfil = useDebounced(
    React.useMemo(() => perfilParaApi(perfil), [perfil]),
    400,
  );
  const { fonteDe } = useFontes();
  const [grafico, setGrafico] = React.useState<"curva" | "densidade">("curva");

  const ufs = ufsDoRecorte(filtros, perfil.uf);
  const nomesUfs = ufs.map((s) => ufPorSigla(s)?.nome ?? s);

  // Um corpo por UF do recorte (a UF do perfil trocada pela do recorte); sem UF, o perfil como está.
  const chaveUfs = ufs.join(",");
  const corpos: CorpoPosicao[] = React.useMemo(() => {
    const base: PerfilApi = hidratado ? corpoPerfil : {};
    const filtrosAno = filtros.ano === null ? {} : { ano: filtros.ano };
    if (!chaveUfs) return [{ perfil: base, filtros: filtrosAno }];
    return chaveUfs.split(",").map((uf) => ({
      perfil: Object.keys(base).length ? { ...base, uf } : {},
      filtros: filtrosAno,
    }));
  }, [corpoPerfil, hidratado, chaveUfs, filtros.ano]);

  const posicoes = usePosicoes(corpos);
  const respostas = posicoes.map((p) => p.data);
  const carregando = posicoes.some(
    (p) => p.isPending && p.fetchStatus !== "idle",
  );
  const erroPosicao =
    posicoes.find((p) => p.error && !p.error.apiFora)?.error ?? null;
  const pronto = posicoes.every((p) => !!p.data);
  const pc = pronto
    ? juntarCamada(respostas, "br_populacao_pc", nomesUfs)
    : undefined;
  const pessoal = pronto
    ? juntarCamada(respostas, "br_populacao_pessoal", nomesUfs)
    : undefined;

  // Unidade escolhida: a camada da curva, do "quanto falta" e da série.
  const idCamada: IdCamada | null =
    filtros.unidade === "per-capita"
      ? "br_populacao_pc"
      : filtros.unidade === "pessoal"
        ? "br_populacao_pessoal"
        : null;
  const camada =
    idCamada === "br_populacao_pc"
      ? pc
      : idCamada === "br_populacao_pessoal"
        ? pessoal
        : undefined;
  // A curva é a da UF no recorte "uf"; no Brasil e ao comparar UFs, a do Brasil.
  const ufCurva = filtros.recorte === "uf" ? ufs[0] : undefined;
  const rotuloCurva = ufCurva
    ? (ufPorSigla(ufCurva)?.nome ?? ufCurva)
    : "Brasil";

  const dist = useDistribuicao(
    idCamada ?? "br_populacao_pc",
    {
      ...(filtros.ano === null ? {} : { ano: filtros.ano }),
      ...(ufCurva ? { uf: ufCurva } : {}),
      pontos: 200,
    },
    { enabled: !!idCamada },
  );
  const corposSerie = React.useMemo(
    () => corpos.map((c) => ({ perfil: c.perfil, filtros: {} })),
    [corpos],
  );
  const series = useSeriesDoUsuario(
    idCamada ?? "br_populacao_pc",
    corposSerie,
    !!idCamada,
  );

  const serieDist = dist.data?.series.find((s) => s.rotulo === rotuloCurva);
  const itemCurva = camada?.resultados.find((i) => i.rotulo === rotuloCurva);
  const usuario: MarcadorUsuario | undefined =
    itemCurva &&
    itemCurva.resultado.disponivel &&
    itemCurva.valor_usado !== null &&
    serieDist &&
    itemCurva.ano === serieDist.ano
      ? {
          valor: itemCurva.valor_usado,
          percentil: itemCurva.resultado.cauda_aberta
            ? null
            : itemCurva.resultado.percentil,
          caudaAberta: itemCurva.resultado.cauda_aberta,
        }
      : undefined;

  // Série ano a ano: o Brasil da primeira resposta e a UF de cada uma, ponto a ponto.
  const serieJunta: S["SerieUsuario"] | undefined = (() => {
    const dados = series.map((s) => s.data);
    const primeira = dados[0];
    if (!primeira || dados.some((d) => !d)) return undefined;
    const rotulos = ["Brasil", ...nomesUfs];
    return {
      ...primeira,
      pontos: primeira.pontos.map((p, i) => ({
        ...p,
        itens: rotulos.flatMap((r, j) => {
          const fonte = r === "Brasil" ? primeira : dados[j - 1];
          const item = fonte?.pontos[i]?.itens.find((it) => it.rotulo === r);
          return item ? [item] : [];
        }),
      })),
    };
  })();
  const erroSerie = series.find((s) => s.error)?.error ?? null;
  const fonteSerie =
    serieJunta?.pontos.flatMap((p) => p.itens).find((i) => i.fonte)?.fonte ??
    null;

  const semPerfil = hidratado && Object.keys(corpoPerfil).length === 0;
  const recorteSemUf = filtros.recorte !== "br" && ufs.length === 0;
  const unidadeTexto =
    idCamada === "br_populacao_pessoal"
      ? "renda pessoal"
      : "renda domiciliar per capita";

  // Resumo em texto: só o que os cartões e o "quanto falta" não mostram — a variação no tempo (templates de lib/resumos).
  const frases: Frase[] = [];
  if (camada && serieJunta) {
    for (const r of ["Brasil", ...nomesUfs]) {
      const f = fraseSerie(camada, serieJunta.pontos as PontoSerie[], r);
      if (f.tipo !== "indisponivel") frases.push(f);
    }
  }
  // Metas acima da posição atual: quem já passou do P75 não precisa de uma linha sobre ele.
  const rAtual = itemCurva?.resultado;
  const pAtual = !rAtual?.disponivel
    ? null
    : rAtual.cauda_aberta
      ? 100
      : (rAtual.faixa?.[1] ?? rAtual.percentil);
  const alvos = ALVOS.filter((a) => pAtual === null || a > pAtual);
  const faltas =
    camada && itemCurva && serieDist
      ? alvos.map((a) => ({
          alvo: a,
          frase: fraseFalta(camada, itemCurva, serieDist, a),
        }))
      : [];
  const tituloFalta = alvos.length
    ? `Quanto falta para ${alvos
        .map((a) => `P${a}`)
        .join(alvos.length > 2 ? ", " : " e ")
        .replace(/, (P\d+)$/, " e $1")}`
    : "Quanto falta";

  const textoUnidadeSemDados = {
    titulo: "Sem distribuição da renda domiciliar total",
    descricao:
      "Os dados publicados trazem a renda domiciliar per capita e a renda pessoal, mas não a distribuição da renda domiciliar total. Escolha “Per capita” ou “Pessoal” na unidade de renda.",
  };
  const vazioPerfil = {
    titulo: "Preencha o perfil para ver isto",
    descricao: `Preencha ${idCamada === "br_populacao_pessoal" ? "a sua renda pessoal mensal" : "a renda familiar mensal e as pessoas na família"} para ver a sua posição.`,
  };

  const estadoDist = !idCamada
    ? "vazio"
    : (estadoDoErro(dist.error) ??
      (dist.data ? (serieDist ? "pronto" : "vazio") : "carregando"));
  const textoVazioDist = !idCamada
    ? textoUnidadeSemDados
    : dist.error
      ? {
          titulo: "Sem distribuição para este recorte",
          descricao: comoFrase(dist.error.message),
        }
      : {
          titulo: "Sem distribuição para este recorte",
          descricao: `Não há distribuição publicada de ${rotuloCurva} neste ano.`,
        };
  const subtituloCurva = serieDist
    ? `${serieDist.universo} · ${serieDist.ano} · ${serieDist.unidade}`
    : undefined;
  const notaCurva = serieDist ? (
    <span className="flex flex-wrap items-center gap-x-2">
      Limiares publicados de {serieDist.rotulo}; acima de P
      {serieDist.ultimo_percentil} a fonte não detalha.
      <SourcePopover fonte={fonteDe(serieDist.fonte)} />
    </span>
  ) : undefined;

  return (
    <section aria-labelledby="titulo-aba" className="grid gap-12">
      <div className="grid gap-4">
        <div className="grid max-w-3xl gap-3">
          {semPerfil ? (
            <InlineNotice titulo="Preencha a renda para se ver na curva">
              {`As distribuições abaixo não dependem do perfil. Com ${idCamada === "br_populacao_pessoal" ? "a sua renda pessoal mensal" : "a renda familiar mensal e as pessoas na família"}, aparecem a sua posição, o marcador “Você” e quanto falta para cada percentil.`}
            </InlineNotice>
          ) : (
            <AvisoModoAcima modo={filtros.modo} />
          )}
          {recorteSemUf ? (
            <InlineNotice titulo="Escolha a UF">
              {filtros.recorte === "uf"
                ? "Escolha a UF no filtro “Recorte” ou preencha a UF no perfil para ver a posição nela."
                : "Escolha até três UFs no filtro “Recorte” para compará-las com o Brasil."}
            </InlineNotice>
          ) : null}
        </div>
      </div>

      {semPerfil ? null : (
        <section aria-labelledby="titulo-posicao" className="grid gap-6">
          <h2
            id="titulo-posicao"
            className="border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl"
          >
            Sua posição na população
          </h2>
          {erroPosicao && !pronto ? (
            <ErrorState
              titulo="Não foi possível calcular a sua posição"
              descricao={`A calculadora recusou o pedido: ${erroPosicao.message}.`}
              onTentarDeNovo={() => posicoes.forEach((p) => void p.refetch())}
            />
          ) : (
            <div className={GRADE_2COL}>
              {pc && pessoal ? (
                <>
                  <CartaoCamada
                    camada={pc}
                    modo={filtros.modo}
                    fonteDe={fonteDe}
                    titulo="Renda domiciliar per capita"
                  />
                  <CartaoCamada
                    camada={pessoal}
                    modo={filtros.modo}
                    fonteDe={fonteDe}
                    titulo="Renda pessoal (14 anos ou mais)"
                  />
                </>
              ) : (
                <>
                  <ResultCard
                    titulo="Renda domiciliar per capita"
                    universo=""
                    ano={null}
                    estado={{ tipo: "carregando" }}
                  />
                  <ResultCard
                    titulo="Renda pessoal (14 anos ou mais)"
                    universo=""
                    ano={null}
                    estado={{ tipo: "carregando" }}
                  />
                </>
              )}
            </div>
          )}
        </section>
      )}

      {filtros.modo === "cem" && !semPerfil ? (
        <HundredPeople
          titulo={`Se os residentes fossem 100 pessoas — ${rotuloCurva}`}
          subtitulo={
            itemCurva?.ano ? `${unidadeTexto} · ${itemCurva.ano}` : undefined
          }
          estado={!idCamada ? "vazio" : carregando ? "carregando" : undefined}
          percentil={
            !itemCurva || !itemCurva.resultado.disponivel
              ? itemCurva || pronto
                ? null
                : undefined
              : itemCurva.resultado.cauda_aberta
                ? (itemCurva.resultado.faixa?.[0] ?? null)
                : itemCurva.resultado.percentil
          }
          caudaAberta={!!itemCurva?.resultado.cauda_aberta}
          textoVazio={
            !idCamada
              ? textoUnidadeSemDados
              : {
                  titulo: "Sem posição",
                  descricao: comoFrase(
                    itemCurva?.resultado.motivo ??
                      camada?.motivo ??
                      "sem resultado neste recorte",
                  ),
                }
          }
          className="max-w-3xl"
        />
      ) : null}

      {frases.length ? (
        <TextoResumo frases={frases} />
      ) : carregando ? (
        <Skeleton className="h-32 w-full max-w-prose" />
      ) : null}

      <section aria-labelledby="titulo-distribuicao" className="grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2
            id="titulo-distribuicao"
            className="border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl"
          >
            Distribuição da {unidadeTexto}
          </h2>
          <SegmentedControl<"curva" | "densidade">
            rotulo="Tipo de gráfico"
            tamanho="sm"
            valor={grafico}
            onValorChange={setGrafico}
            opcoes={[
              { valor: "curva", rotulo: "Curva acumulada" },
              { valor: "densidade", rotulo: "Densidade" },
            ]}
          />
        </div>
        {filtros.recorte === "comparar" && ufs.length ? (
          <InlineNotice>
            A curva mostra o Brasil; para ver as UFs comparadas lado a lado, use
            a aba Por UF.
          </InlineNotice>
        ) : null}
        {grafico === "curva" ? (
          <DistributionCurve
            titulo={`${TITULO_CURVA} — ${rotuloCurva}`}
            subtitulo={subtituloCurva}
            estado={estadoDist}
            textoVazio={textoVazioDist}
            onTentarDeNovo={() => void dist.refetch()}
            pontos={serieDist ? pontosCdf(serieDist) : undefined}
            moeda={serieDist?.moeda}
            unidade={serieDist?.unidade}
            usuario={usuario}
            escala={filtros.escala}
            onEscalaChange={(e) => void setFiltros({ escala: e })}
            nota={notaCurva}
          />
        ) : (
          <DensityBars
            titulo={`Densidade por faixas — ${rotuloCurva}`}
            subtitulo={subtituloCurva}
            estado={estadoDist}
            textoVazio={textoVazioDist}
            onTentarDeNovo={() => void dist.refetch()}
            pontos={serieDist ? pontosCdf(serieDist) : undefined}
            moeda={serieDist?.moeda}
            unidade={serieDist?.unidade}
            usuario={usuario}
            nota={notaCurva}
          />
        )}
      </section>

      {semPerfil ? null : (
        <section
          aria-labelledby="titulo-falta"
          className="grid max-w-3xl gap-3"
        >
          <h2
            id="titulo-falta"
            className="border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl"
          >
            {tituloFalta}
          </h2>
          <p className="text-sm text-muted-foreground">
            A diferença entre a sua renda e o limiar publicado de cada
            percentil, no mesmo recorte, ano e base de preço. Percentil que a
            fonte não publica fica indisponível: nada é interpolado.
          </p>
          {!idCamada ? (
            <p className="text-sm text-foreground-soft">
              {textoUnidadeSemDados.descricao}
            </p>
          ) : dist.error && estadoDoErro(dist.error) === "erro" ? (
            // o mesmo estado de erro parcial dos gráficos da aba
            <ErrorState
              descricao={`Os limiares da distribuição não vieram: ${dist.error.message}.`}
              onTentarDeNovo={() => void dist.refetch()}
            />
          ) : !itemCurva || !serieDist ? (
            carregando || dist.isPending ? (
              <Skeleton
                role="status"
                aria-label="Carregando os limiares"
                className="h-24 w-full"
              />
            ) : (
              <p className="text-sm text-foreground-soft">
                {comoFrase(
                  itemCurva?.resultado.motivo ??
                    camada?.motivo ??
                    vazioPerfil.descricao,
                )}
              </p>
            )
          ) : !faltas.length ? (
            <p className="text-sm text-foreground-soft">
              Você já está acima do P99: não há percentil publicado acima para
              mirar.
            </p>
          ) : (
            <ul className="grid gap-3 border-t border-border pt-4">
              {faltas.map(({ alvo, frase: f }) => (
                <li
                  key={alvo}
                  className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3 text-sm"
                >
                  <span className="font-semibold tabular-nums text-foreground">
                    P{alvo}
                  </span>
                  <span
                    className={
                      f.tipo === "indisponivel"
                        ? "text-muted-foreground"
                        : "text-foreground-soft"
                    }
                  >
                    {f.texto}
                    <span className="mt-1 grid gap-1">
                      <Avisos avisos={f.avisos} />
                    </span>
                  </span>
                </li>
              ))}
              <li className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                Limiares: {serieDist.universo}, {serieDist.ano}.
                <SourcePopover fonte={fonteDe(serieDist.fonte)} />
              </li>
            </ul>
          )}
        </section>
      )}

      {semPerfil ? null : (
        <TimeSeries
          titulo="A sua renda de hoje em cada ano, de 2012 a 2025"
          subtitulo={`percentil da ${unidadeTexto} com o mesmo poder de compra (deflacionada pelo IPCA até a média de cada ano) · entre residentes`}
          estado={
            !idCamada
              ? "vazio"
              : erroSerie
                ? (estadoDoErro(erroSerie) ?? "erro")
                : serieJunta
                  ? undefined
                  : "carregando"
          }
          textoVazio={
            !idCamada
              ? textoUnidadeSemDados
              : {
                  titulo: "Sem série histórica",
                  descricao: comoFrase(
                    erroSerie?.message ?? "a calculadora não recebeu a série",
                  ),
                }
          }
          onTentarDeNovo={() => series.forEach((s) => void s.refetch())}
          dados={serieJunta ? seriesDoUsuario(serieJunta) : undefined}
          nota={
            serieJunta ? (
              <span className="flex flex-wrap items-center gap-x-2">
                {serieJunta.universo}; deflator: IPCA (IBGE, via Banco Central).
                Anos sem resultado ficam em branco.
                {fonteSerie ? (
                  <SourcePopover fonte={fonteDe(fonteSerie)} />
                ) : null}
              </span>
            ) : undefined
          }
          className="max-w-4xl"
        />
      )}
    </section>
  );
}
