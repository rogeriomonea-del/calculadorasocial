"use client";

import * as React from "react";

import { ChoroplethBR, ChoroplethWorld } from "@/components/charts/choropleth";
import { DensityBars } from "@/components/charts/density-bars";
import { DistributionCurve, type MarcadorUsuario } from "@/components/charts/distribution-curve";
import { HundredPeople } from "@/components/charts/hundred-people";
import { LorenzCurve } from "@/components/charts/lorenz-curve";
import { PercentileCompare } from "@/components/charts/percentile-compare";
import { RankingBars } from "@/components/charts/ranking-bars";
import { TimeSeries } from "@/components/charts/time-series";
import {
  formatarValor,
  linhasComparacao,
  pontosCdf,
  pontosLorenz,
  rankingDoMapa,
  seriesDoUsuario,
  type RespostaConcentracao,
  type RespostaDistribuicoes,
  type RespostaMapa,
  type RespostaPosicao,
  type RespostaSerieUsuario,
} from "@/lib/charts/dados";
import concentracaoJson from "@/lib/fixtures/concentracao-br-irpf.json";
import distribuicaoJson from "@/lib/fixtures/distribuicao-br-populacao-pc.json";
import mapaBrJson from "@/lib/fixtures/mapa-br-p50.json";
import mapaMundoJson from "@/lib/fixtures/mapa-mundo.json";
import posicaoCaudaJson from "@/lib/fixtures/posicao-cauda-aberta.json";
import posicaoJson from "@/lib/fixtures/posicao-perfil.json";
import serieMundoJson from "@/lib/fixtures/serie-mundo-bem-estar.json";

import { Bloco, Secao } from "./vitrine";

/* Fixtures reais da API local (scripts/gerar-fixtures.mjs); a página não faz rede. */
const distribuicao = distribuicaoJson as unknown as RespostaDistribuicoes;
const concentracao = concentracaoJson as unknown as RespostaConcentracao;
const mapaBr = mapaBrJson as unknown as RespostaMapa;
const mapaMundo = mapaMundoJson as unknown as RespostaMapa;
const posicao = posicaoJson as unknown as RespostaPosicao;
const posicaoCauda = posicaoCaudaJson as unknown as RespostaPosicao;
const serieMundo = serieMundoJson as unknown as RespostaSerieUsuario;

const serieBrasil = distribuicao.series[0];
const PONTOS = serieBrasil ? pontosCdf(serieBrasil) : [];
const SUBTITULO_DIST = serieBrasil ? `${serieBrasil.universo} · ${serieBrasil.ano}` : "";
const UNIDADE_DIST = "R$/mês por pessoa";

function marcador(resp: RespostaPosicao, camada: string, recorte: string): MarcadorUsuario | undefined {
  const item = resp.camadas.find((c) => c.camada === camada)?.resultados.find((r) => r.rotulo === recorte);
  if (!item || item.valor_usado === null) return undefined;
  return { valor: item.valor_usado, percentil: item.resultado.percentil, caudaAberta: item.resultado.cauda_aberta };
}

const USUARIO = marcador(posicao, "br_populacao_pc", "Brasil");
const USUARIO_CAUDA = marcador(posicaoCauda, "br_populacao_pc", "Brasil");
const LORENZ = pontosLorenz(concentracao);
const PARTICIPACOES = concentracao.participacoes
  ? {
      top1: concentracao.participacoes.top_1,
      top10: concentracao.participacoes.top_10,
      metadeInferior: concentracao.participacoes.metade_inferior,
    }
  : undefined;
const RANKING_UF = rankingDoMapa(mapaBr, "PE");
const SERIE = seriesDoUsuario(serieMundo);
const COMPARACAO = linhasComparacao(posicao);
const PERCENTIL_MUNDO = posicao.camadas.find((c) => c.camada === "mundo_bem_estar")?.resultados[0]?.resultado.percentil ?? null;
const fmtP50 = (v: number) => formatarValor(v, "BRL");

function Grade({ children }: { children: React.ReactNode }) {
  return <div className="grid items-start gap-x-6 gap-y-8 md:grid-cols-2 xl:grid-cols-3">{children}</div>;
}

function NotaFonte({ fonte, ano }: { fonte: string; ano: number }) {
  return (
    <>
      Fonte: {fonte}, <span className="tabular-nums">{ano}</span>. Dados de exemplo gravados da API local.
    </>
  );
}

export function SecaoGraficos({ numero }: { numero: string }) {
  const tentar = () => undefined;
  return (
    <Secao
      id="graficos"
      numero={numero}
      titulo="Gráficos"
      descricao="ECharts por módulo sobre os mesmos tokens. Cada gráfico tem moldura com título, universo e ano, tabela alternativa (Ver dados), exportação PNG e CSV, e os estados carregando, vazio e erro na mesma altura."
    >
      <Bloco id="grafico-curva" titulo="DistributionCurve" nota="Curva acumulada; alterna linear e log">
        <div className="grid items-start gap-x-8 gap-y-10 xl:grid-cols-2">
          <DistributionCurve
            titulo="Onde sua renda está no Brasil"
            subtitulo={SUBTITULO_DIST}
            pontos={PONTOS}
            unidade={UNIDADE_DIST}
            usuario={USUARIO}
            nota={serieBrasil ? <NotaFonte fonte={serieBrasil.fonte.fonte} ano={serieBrasil.fonte.ano_ref} /> : null}
          />
          <DistributionCurve
            titulo="Cauda aberta: renda acima do P99"
            subtitulo={SUBTITULO_DIST}
            pontos={PONTOS}
            unidade={UNIDADE_DIST}
            usuario={USUARIO_CAUDA}
            escalaInicial="log"
          />
        </div>
        <div className="mt-4">
          <Grade>
            <DistributionCurve titulo="Carregando" subtitulo={SUBTITULO_DIST} estado="carregando" />
            <DistributionCurve titulo="Sem dados" subtitulo="entre residentes no Amapá · 2012" pontos={[]} />
            <DistributionCurve titulo="Erro" subtitulo={SUBTITULO_DIST} estado="erro" onTentarDeNovo={tentar} />
          </Grade>
        </div>
      </Bloco>

      <Bloco id="grafico-densidade" titulo="DensityBars" nota="Histograma por faixas entre limiares">
        <DensityBars
          titulo="Quantas pessoas há em cada faixa de renda"
          subtitulo={SUBTITULO_DIST}
          pontos={PONTOS}
          unidade={UNIDADE_DIST}
          usuario={USUARIO}
          nota="Renda em escala log. Altura: % das pessoas a cada vez que a renda dobra; a área de cada barra é a fatia da população na faixa."
        />
        <div className="mt-4">
          <Grade>
            <DensityBars titulo="Carregando" estado="carregando" />
            <DensityBars titulo="Sem dados" pontos={[]} />
            <DensityBars titulo="Erro" estado="erro" onTentarDeNovo={tentar} />
          </Grade>
        </div>
      </Bloco>

      <Bloco id="grafico-lorenz" titulo="LorenzCurve" nota="Igualdade e área de concentração">
        <div className="grid items-start gap-x-8 gap-y-10 xl:grid-cols-2">
          <LorenzCurve
            titulo="Concentração da renda entre declarantes"
            subtitulo={`${concentracao.universo ?? ""} · ${concentracao.ano ?? ""}`}
            pontos={LORENZ}
            participacoes={PARTICIPACOES}
            gini={concentracao.gini_aproximado}
          />
          <div className="grid content-start gap-10">
            <LorenzCurve titulo="Carregando" estado="carregando" />
            <LorenzCurve titulo="Erro" estado="erro" onTentarDeNovo={tentar} />
          </div>
        </div>
      </Bloco>

      <Bloco id="grafico-ranking" titulo="RankingBars" nota="Barras horizontais com destaque do usuário">
        <div className="grid items-start gap-x-8 gap-y-10 xl:grid-cols-2">
          <RankingBars
            titulo="Renda mediana por UF"
            subtitulo={`P50 ${mapaBr.universo} · ${mapaBr.ano}`}
            itens={RANKING_UF}
            rotuloValor="P50 (R$/mês por pessoa)"
            formatar={fmtP50}
            rotuloDestaque="Sua UF (PE)"
            nota={<NotaFonte fonte={mapaBr.fonte.fonte} ano={mapaBr.fonte.ano_ref} />}
          />
          <div className="grid content-start gap-10">
            <RankingBars titulo="Carregando" estado="carregando" />
            <RankingBars titulo="Sem dados" itens={[]} />
          </div>
        </div>
      </Bloco>

      <Bloco id="grafico-serie" titulo="TimeSeries" nota="Lacunas explícitas e projeção tracejada">
        <TimeSeries
          titulo="Seu percentil ao longo dos anos"
          subtitulo={`${serieMundo.universo} · ${SERIE.anos[0]}–${SERIE.anos[SERIE.anos.length - 1]}`}
          dados={SERIE}
          nota="Mesma renda, levada a cada ano pela inflação e pela PPC. Linha interrompida: ano sem dado para aquele universo."
        />
        <div className="mt-4">
          <Grade>
            <TimeSeries titulo="Carregando" estado="carregando" />
            <TimeSeries titulo="Sem dados" dados={{ anos: [2024, 2025], projecao: [false, false], series: [] }} />
            <TimeSeries titulo="Erro" estado="erro" onTentarDeNovo={tentar} />
          </Grade>
        </div>
      </Bloco>

      <Bloco id="grafico-mapa-br" titulo="ChoroplethBR" nota="Malha carregada sob demanda; alterna para ranking">
        <div className="grid items-start gap-x-8 gap-y-10 xl:grid-cols-2">
          <ChoroplethBR
            titulo="Renda mediana por UF"
            subtitulo={`P50 ${mapaBr.universo} · ${mapaBr.ano}`}
            mapa={mapaBr}
            destaque="PE"
            nota={<NotaFonte fonte={mapaBr.fonte.fonte} ano={mapaBr.fonte.ano_ref} />}
          />
          <div className="grid content-start gap-10">
            <ChoroplethBR titulo="Carregando" estado="carregando" />
            <ChoroplethBR titulo="Erro" estado="erro" onTentarDeNovo={tentar} />
          </div>
        </div>
      </Bloco>

      <Bloco id="grafico-mapa-mundo" titulo="ChoroplethWorld" nota="Países sem dado em neutro hachurado">
        <ChoroplethWorld
          titulo="Bem-estar mediano por país"
          subtitulo={`${mapaMundo.rotulo_metrica}, ${mapaMundo.unidade} · ${mapaMundo.ano}`}
          mapa={mapaMundo}
          destaque="BRA"
          nota={<NotaFonte fonte="Banco Mundial (PIP, 1000 bins)" ano={mapaMundo.fonte.ano_ref} />}
        />
        <div className="mt-4">
          <Grade>
            <ChoroplethWorld titulo="Sem dados" mapa={{ ...mapaMundo, itens: [] }} />
          </Grade>
        </div>
      </Bloco>

      <Bloco id="grafico-cem" titulo="HundredPeople" nota="Pictograma 10 × 10 em SVG próprio">
        <Grade>
          <HundredPeople titulo="Entre 100 pessoas no Brasil" subtitulo={SUBTITULO_DIST} percentil={USUARIO?.percentil} />
          <HundredPeople titulo="Entre 100 pessoas no mundo" subtitulo="no mundo · 2024" percentil={PERCENTIL_MUNDO} />
          <HundredPeople titulo="Cauda aberta" subtitulo={SUBTITULO_DIST} percentil={99} caudaAberta />
          <HundredPeople titulo="Carregando" estado="carregando" />
        </Grade>
      </Bloco>

      <Bloco id="grafico-comparacao" titulo="PercentileCompare" nota="Seu percentil em todos os universos (Resumo)">
        <div className="grid items-start gap-x-8 gap-y-10 xl:grid-cols-2">
          <PercentileCompare titulo="Seu percentil em cada comparação" subtitulo="perfil de exemplo · ano mais recente de cada fonte" linhas={COMPARACAO} />
          <div className="grid content-start gap-10">
            <PercentileCompare titulo="Carregando" estado="carregando" />
            <PercentileCompare titulo="Sem dados" linhas={[]} />
          </div>
        </div>
      </Bloco>
    </Secao>
  );
}
