"use client";

import { UserRound } from "lucide-react";
import { useQueryStates } from "nuqs";
import * as React from "react";

import { ResultCard } from "@/components/cards/result-card";
import { DensityBars } from "@/components/charts/density-bars";
import { DistributionCurve, type MarcadorUsuario } from "@/components/charts/distribution-curve";
import { HundredPeople } from "@/components/charts/hundred-people";
import { LorenzCurve } from "@/components/charts/lorenz-curve";
import { TimeSeries } from "@/components/charts/time-series";
import { EmptyState, ErrorState, InlineNotice } from "@/components/ui/feedback";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { SourcePopover } from "@/components/ui/source-popover";
import type { IdCamada } from "@/lib/abas";
import type { components } from "@/lib/api/client";
import type { ErroApi } from "@/lib/api/erros";
import { useConcentracao, useDistribuicao, usePosicoes, useSeriesDoUsuario, type CorpoPosicao } from "@/lib/api/hooks";
import { pontosCdf, pontosLorenz, seriesDoUsuario } from "@/lib/charts/dados";
import { ufPorSigla } from "@/lib/data/ufs";
import {
  fraseFalta,
  frasePosicao,
  fraseSerie,
  type CamadaComResultados,
  type Frase,
  type Item,
  type PontoSerie,
} from "@/lib/resumos";
import { OPCOES_URL, PARSERS_FILTROS, type Filtros } from "@/lib/state/filtros";
import { perfilParaApi, type PerfilApi } from "@/lib/state/perfil";
import { useDebounced, usePerfil } from "@/lib/state/perfil-contexto";
import { cn } from "@/lib/utils";

import { AvisoCatalogo, AvisoModoAcima, Avisos, CartaoCamada, comoFrase, TextoResumo, useFontes } from "./resultados";

type S = components["schemas"];
const ALVOS = [75, 90, 99] as const;
const TITULO_CURVA = "Curva de distribuição";

/** UFs do recorte: nenhuma (Brasil), a escolhida (ou a do perfil) ou até três para comparar. */
function ufsDoRecorte(filtros: Filtros, ufDoPerfil: string | null): string[] {
  if (filtros.recorte === "uf") {
    const uf = filtros.uf ?? ufDoPerfil;
    return uf ? [uf] : [];
  }
  if (filtros.recorte === "comparar") return filtros.ufs;
  return [];
}

/** Junta as respostas (uma por UF) numa camada só: o Brasil da primeira e o item da UF de cada uma. */
function juntarCamada(respostas: (S["RespostaPosicao"] | undefined)[], id: IdCamada, nomes: string[]): CamadaComResultados | undefined {
  const camadas = respostas.map((r) => r?.camadas.find((c) => c.camada === id));
  const base = camadas[0];
  if (!base) return undefined;
  const brasil = base.resultados.find((i) => i.rotulo === "Brasil");
  const ufs = nomes.map((nome, i) => camadas[i]?.resultados.find((it) => it.rotulo === nome)).filter((x): x is Item => !!x);
  return { ...base, resultados: [brasil, ...ufs].filter((x): x is Item => !!x) };
}

/** Erro de uma rota de gráfico: 404 é "não há este dado" (vazio, com a frase da API); o resto é erro com tentar de novo. */
function estadoDoErro(erro: ErroApi | null): "erro" | "vazio" | null {
  if (!erro) return null;
  return erro.status === 404 || erro.status === 422 ? "vazio" : "erro";
}

function Cabecalho() {
  return (
    <header className="max-w-3xl">
      <h1 id="titulo-aba" className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
        Brasil
      </h1>
      <p className="mt-2 max-w-prose text-base leading-relaxed text-foreground-soft">
        A sua renda entre os residentes do Brasil (PNAD Contínua, IBGE): per capita, dividindo a renda da família pelas pessoas, e
        pessoal, entre quem tem 14 anos ou mais.
      </p>
    </header>
  );
}

export function AbaBrasil() {
  const [filtros, setFiltros] = useQueryStates(PARSERS_FILTROS, OPCOES_URL);
  const { perfil, hidratado } = usePerfil();
  const corpoPerfil = useDebounced(React.useMemo(() => perfilParaApi(perfil), [perfil]), 400);
  const { fonteDe, erro: erroCatalogo, tentarDeNovo: tentarCatalogo } = useFontes();
  const [grafico, setGrafico] = React.useState<"curva" | "densidade">("curva");

  const ufs = ufsDoRecorte(filtros, perfil.uf);
  const nomesUfs = ufs.map((s) => ufPorSigla(s)?.nome ?? s);

  // Um corpo por UF do recorte (a UF do perfil trocada pela do recorte); sem UF, o perfil como está.
  const chaveUfs = ufs.join(",");
  const corpos: CorpoPosicao[] = React.useMemo(() => {
    const base: PerfilApi = hidratado ? corpoPerfil : {};
    const filtrosAno = filtros.ano === null ? {} : { ano: filtros.ano };
    if (!chaveUfs) return [{ perfil: base, filtros: filtrosAno }];
    return chaveUfs.split(",").map((uf) => ({ perfil: Object.keys(base).length ? { ...base, uf } : {}, filtros: filtrosAno }));
  }, [corpoPerfil, hidratado, chaveUfs, filtros.ano]);

  const posicoes = usePosicoes(corpos);
  const respostas = posicoes.map((p) => p.data);
  const carregando = posicoes.some((p) => p.isPending && p.fetchStatus !== "idle");
  const erroPosicao = posicoes.find((p) => p.error && !p.error.apiFora)?.error ?? null;
  const pronto = posicoes.every((p) => !!p.data);
  const pc = pronto ? juntarCamada(respostas, "br_populacao_pc", nomesUfs) : undefined;
  const pessoal = pronto ? juntarCamada(respostas, "br_populacao_pessoal", nomesUfs) : undefined;

  // Unidade escolhida: a camada da curva, do "quanto falta" e da série.
  const idCamada: IdCamada | null =
    filtros.unidade === "per-capita" ? "br_populacao_pc" : filtros.unidade === "pessoal" ? "br_populacao_pessoal" : null;
  const camada = idCamada === "br_populacao_pc" ? pc : idCamada === "br_populacao_pessoal" ? pessoal : undefined;
  // A curva é a da UF no recorte "uf"; no Brasil e ao comparar UFs, a do Brasil.
  const ufCurva = filtros.recorte === "uf" ? ufs[0] : undefined;
  const rotuloCurva = ufCurva ? (ufPorSigla(ufCurva)?.nome ?? ufCurva) : "Brasil";

  const dist = useDistribuicao(
    idCamada ?? "br_populacao_pc",
    { ...(filtros.ano === null ? {} : { ano: filtros.ano }), ...(ufCurva ? { uf: ufCurva } : {}), pontos: 200 },
    { enabled: !!idCamada },
  );
  const conc = useConcentracao(idCamada ?? "br_populacao_pc", filtros.ano === null ? {} : { ano: filtros.ano }, { enabled: !!idCamada });
  const corposSerie = React.useMemo(() => corpos.map((c) => ({ perfil: c.perfil, filtros: {} })), [corpos]);
  const series = useSeriesDoUsuario(idCamada ?? "br_populacao_pc", corposSerie, !!idCamada);

  const serieDist = dist.data?.series.find((s) => s.rotulo === rotuloCurva);
  const itemCurva = camada?.resultados.find((i) => i.rotulo === rotuloCurva);
  const usuario: MarcadorUsuario | undefined =
    itemCurva && itemCurva.resultado.disponivel && itemCurva.valor_usado !== null && serieDist && itemCurva.ano === serieDist.ano
      ? {
          valor: itemCurva.valor_usado,
          percentil: itemCurva.resultado.cauda_aberta ? null : itemCurva.resultado.percentil,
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
  const fonteSerie = serieJunta?.pontos.flatMap((p) => p.itens).find((i) => i.fonte)?.fonte ?? null;

  const semPerfil = hidratado && Object.keys(corpoPerfil).length === 0;
  const recorteSemUf = filtros.recorte !== "br" && ufs.length === 0;
  const unidadeTexto = idCamada === "br_populacao_pessoal" ? "renda pessoal" : "renda domiciliar per capita";

  // Resumo em texto: posição em cada recorte, a série e o quanto falta (todos templates de lib/resumos).
  const frases: Frase[] = [];
  for (const c of [pc, pessoal]) if (c) frases.push(...c.resultados.map((i) => frasePosicao(c, i, filtros.modo)));
  if (camada && serieJunta) {
    for (const r of ["Brasil", ...nomesUfs]) {
      const f = fraseSerie(camada, serieJunta.pontos as PontoSerie[], r);
      if (f.tipo !== "indisponivel") frases.push(f);
    }
  }
  const faltas = camada && itemCurva && serieDist ? ALVOS.map((a) => fraseFalta(camada, itemCurva, serieDist, a)) : [];
  frases.push(...faltas.filter((f) => f.tipo !== "indisponivel"));

  const textoUnidadeSemDados = {
    titulo: "Sem distribuição da renda domiciliar total",
    descricao:
      "A API publica a renda domiciliar per capita e a renda pessoal, mas não a distribuição da renda domiciliar total. Escolha “Per capita” ou “Pessoal” na unidade de renda.",
  };
  const vazioPerfil = {
    titulo: "Preencha o perfil para ver isto",
    descricao: `Preencha ${idCamada === "br_populacao_pessoal" ? "a sua renda pessoal mensal" : "a renda familiar mensal e as pessoas na família"} para ver a sua posição.`,
  };

  if (semPerfil) {
    return (
      <section aria-labelledby="titulo-aba" className="grid gap-8">
        <Cabecalho />
        <EmptyState
          icone={<UserRound />}
          titulo="Preencha o perfil para ver a sua posição no Brasil"
          descricao="Com a renda familiar mensal e as pessoas na família aparece a renda per capita; com a sua renda pessoal, a posição entre quem tem 14 anos ou mais."
          className="max-w-3xl items-start py-6 text-left"
        />
      </section>
    );
  }

  const estadoDist = !idCamada ? "vazio" : (estadoDoErro(dist.error) ?? (dist.data ? (serieDist ? "pronto" : "vazio") : "carregando"));
  const textoVazioDist = !idCamada
    ? textoUnidadeSemDados
    : dist.error
      ? { titulo: "Sem distribuição para este recorte", descricao: comoFrase(dist.error.message) }
      : { titulo: "Sem distribuição para este recorte", descricao: `A API não devolveu a distribuição de ${rotuloCurva} neste ano.` };
  const subtituloCurva = serieDist ? `${serieDist.universo} · ${serieDist.ano} · ${serieDist.unidade}` : undefined;
  const notaCurva = serieDist ? (
    <span className="flex flex-wrap items-center gap-x-2">
      Limiares publicados de {serieDist.rotulo}; acima de P{serieDist.ultimo_percentil} a fonte não detalha.
      <SourcePopover fonte={fonteDe(serieDist.fonte)} />
    </span>
  ) : undefined;

  return (
    <section aria-labelledby="titulo-aba" className="grid gap-12">
      <div className="grid gap-4">
        <Cabecalho />
        <div className="grid max-w-3xl gap-3">
          <AvisoModoAcima modo={filtros.modo} />
          <AvisoCatalogo erro={erroCatalogo} tentarDeNovo={tentarCatalogo} />
          {recorteSemUf ? (
            <InlineNotice titulo="Escolha a UF">
              {filtros.recorte === "uf"
                ? "Escolha a UF no filtro “Recorte” ou preencha a UF no perfil para ver a posição nela."
                : "Escolha até três UFs no filtro “Recorte” para compará-las com o Brasil."}
            </InlineNotice>
          ) : null}
        </div>
      </div>

      <section aria-labelledby="titulo-posicao" className="grid gap-6">
        <h2 id="titulo-posicao" className="text-lg font-semibold text-foreground">
          Sua posição na população
        </h2>
        {erroPosicao && !pronto ? (
          <ErrorState
            titulo="Não foi possível calcular a sua posição"
            descricao={`A API recusou o pedido: ${erroPosicao.message}.`}
            onTentarDeNovo={() => posicoes.forEach((p) => void p.refetch())}
          />
        ) : (
          <div className="grid gap-x-8 gap-y-10 md:grid-cols-2">
            {pc && pessoal ? (
              <>
                <CartaoCamada camada={pc} modo={filtros.modo} fonteDe={fonteDe} titulo="Renda domiciliar per capita" />
                <CartaoCamada camada={pessoal} modo={filtros.modo} fonteDe={fonteDe} titulo="Renda pessoal (14 anos ou mais)" />
              </>
            ) : (
              <>
                <ResultCard titulo="Renda domiciliar per capita" universo="" ano={null} estado={{ tipo: "carregando" }} />
                <ResultCard titulo="Renda pessoal (14 anos ou mais)" universo="" ano={null} estado={{ tipo: "carregando" }} />
              </>
            )}
          </div>
        )}
      </section>

      {filtros.modo === "cem" ? (
        <HundredPeople
          titulo={`Se os residentes de ${rotuloCurva} fossem 100 pessoas`}
          subtitulo={itemCurva?.ano ? `${unidadeTexto} · ${itemCurva.ano}` : undefined}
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
          textoVazio={!idCamada ? textoUnidadeSemDados : { titulo: "Sem posição", descricao: comoFrase(itemCurva?.resultado.motivo ?? camada?.motivo ?? "sem resultado neste recorte") }}
          className="max-w-3xl"
        />
      ) : null}

      {frases.length ? <TextoResumo frases={frases} /> : carregando ? <Skeleton className="h-32 w-full max-w-prose" /> : null}

      <section aria-labelledby="titulo-distribuicao" className="grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="titulo-distribuicao" className="text-lg font-semibold text-foreground">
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
          <InlineNotice>A curva mostra o Brasil; para ver as UFs comparadas lado a lado, use a aba Por UF.</InlineNotice>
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

      <section aria-labelledby="titulo-falta" className="grid max-w-3xl gap-3">
        <h2 id="titulo-falta" className="text-lg font-semibold text-foreground">
          Quanto falta para P75, P90 e P99
        </h2>
        <p className="text-sm text-muted-foreground">
          A diferença entre a sua renda e o limiar publicado de cada percentil, no mesmo recorte, ano e base de preço. Percentil que a
          fonte não publica fica indisponível: nada é interpolado.
        </p>
        {!idCamada ? (
          <p className="text-sm text-foreground-soft">{textoUnidadeSemDados.descricao}</p>
        ) : dist.error && estadoDoErro(dist.error) === "erro" ? (
          <InlineNotice motivo="parcial" acao={<button type="button" className="min-h-11 text-sm font-medium underline underline-offset-4 sm:min-h-0" onClick={() => void dist.refetch()}>Tentar de novo</button>}>
            Não foi possível carregar os limiares da distribuição: {dist.error.message}.
          </InlineNotice>
        ) : !itemCurva || !serieDist ? (
          carregando || dist.isPending ? (
            <Skeleton role="status" aria-label="Carregando os limiares" className="h-24 w-full" />
          ) : (
            <p className="text-sm text-foreground-soft">{comoFrase(itemCurva?.resultado.motivo ?? camada?.motivo ?? vazioPerfil.descricao)}</p>
          )
        ) : (
          <ul className="grid gap-3 border-t border-border pt-4">
            {faltas.map((f, i) => (
              <li key={ALVOS[i]} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3 text-sm">
                <span className="font-semibold tabular-nums text-foreground">P{ALVOS[i]}</span>
                <span className={cn(f.tipo === "indisponivel" ? "text-muted-foreground" : "text-foreground-soft")}>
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

      <LorenzCurve
        titulo="Concentração da renda (curva de Lorenz)"
        subtitulo={conc.data?.disponivel && conc.data.universo ? `${conc.data.universo} · ${conc.data.ano}` : undefined}
        estado={
          !idCamada
            ? "vazio"
            : conc.error
              ? (estadoDoErro(conc.error) ?? "erro")
              : !conc.data
                ? "carregando"
                : conc.data.disponivel
                  ? "pronto"
                  : "vazio"
        }
        textoVazio={
          !idCamada
            ? textoUnidadeSemDados
            : {
                titulo: "Curva de Lorenz indisponível para esta camada",
                descricao: comoFrase(conc.data?.motivo ?? conc.error?.message ?? "a API não devolveu a concentração"),
              }
        }
        onTentarDeNovo={() => void conc.refetch()}
        pontos={conc.data?.disponivel ? pontosLorenz(conc.data) : undefined}
        participacoes={
          conc.data?.participacoes
            ? {
                top1: conc.data.participacoes.top_1,
                top10: conc.data.participacoes.top_10,
                metadeInferior: conc.data.participacoes.metade_inferior,
              }
            : undefined
        }
        gini={conc.data?.gini_aproximado}
        nota={conc.data?.fonte ? <SourcePopover fonte={fonteDe(conc.data.fonte)} /> : undefined}
        className="max-w-4xl"
      />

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
            : { titulo: "Sem série histórica", descricao: comoFrase(erroSerie?.message ?? "a API não devolveu a série") }
        }
        onTentarDeNovo={() => series.forEach((s) => void s.refetch())}
        dados={serieJunta ? seriesDoUsuario(serieJunta) : undefined}
        nota={
          serieJunta ? (
            <span className="flex flex-wrap items-center gap-x-2">
              {serieJunta.universo}; deflator: IPCA (IBGE, via Banco Central). Anos sem resultado ficam em branco.
              {fonteSerie ? <SourcePopover fonte={fonteDe(fonteSerie)} /> : null}
            </span>
          ) : undefined
        }
        className="max-w-4xl"
      />
    </section>
  );
}
