"use client";

import { UserRound } from "lucide-react";
import { useQueryStates } from "nuqs";
import * as React from "react";

import { ResultCard } from "@/components/cards/result-card";
import { HundredPeople } from "@/components/charts/hundred-people";
import { PercentileCompare } from "@/components/charts/percentile-compare";
import { EmptyState, ErrorState } from "@/components/ui/feedback";
import { CAMADAS } from "@/lib/abas";
import { linhasComparacao } from "@/lib/charts/dados";
import { resumoGeral, type CamadaComResultados } from "@/lib/resumos";
import { OPCOES_URL, PARSERS_FILTROS } from "@/lib/state/filtros";
import { usePosicaoDoPerfil } from "@/lib/state/perfil-contexto";

import { AvisoCatalogo, AvisoModoAcima, BlocoReferencia, CartaoCamada, TextoResumo, useFontes } from "./resultados";

const GRADE = "grid gap-x-8 gap-y-10 sm:grid-cols-2 2xl:grid-cols-3";

function Cabecalho() {
  return (
    <header className="max-w-3xl">
      <h1 id="titulo-aba" className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
        Resumo
      </h1>
      <p className="mt-2 max-w-prose text-base leading-relaxed text-foreground-soft">
        A sua posição em cada distribuição oficial. Cada número compara você com um grupo diferente — residentes, declarantes de IR,
        famílias americanas, o mundo —, com o universo e o ano ao lado.
      </p>
    </header>
  );
}

function Carregando() {
  return (
    <div className="grid gap-10" role="status" aria-label="Calculando a sua posição">
      <ResultCard titulo="Sua posição principal" universo="" ano={null} estado={{ tipo: "carregando" }} destaque className="max-w-3xl" />
      <div className={GRADE}>
        {CAMADAS.slice(1).map((c) => (
          <ResultCard key={c} titulo="Calculando" universo="" ano={null} estado={{ tipo: "carregando" }} />
        ))}
      </div>
      <PercentileCompare titulo="Os seus percentis em cada universo" estado="carregando" />
    </div>
  );
}

/** Aba Resumo: HeroCard da posição principal, um resultado por camada, comparação entre universos e o resumo em texto. */
export function AbaResumo() {
  const [{ modo }] = useQueryStates(PARSERS_FILTROS, OPCOES_URL);
  const posicao = usePosicaoDoPerfil();
  const { fonteDe, erro: erroCatalogo, tentarDeNovo } = useFontes();

  const camadas = React.useMemo(() => {
    const lista = (posicao.data?.camadas ?? []) as CamadaComResultados[];
    return [...lista].sort((a, b) => CAMADAS.indexOf(a.camada as never) - CAMADAS.indexOf(b.camada as never));
  }, [posicao.data]);

  let corpo: React.ReactNode;
  if (posicao.vazio) {
    corpo = (
      <EmptyState
        icone={<UserRound />}
        titulo="Preencha o perfil para ver a sua posição"
        descricao="Comece pela renda familiar mensal e pelo número de pessoas na família: com elas aparece a posição principal, a renda domiciliar per capita no Brasil. Cada campo a mais liga outras camadas."
        className="max-w-3xl items-start py-6 text-left"
      />
    );
  } else if (!posicao.data) {
    corpo =
      posicao.error && !posicao.error.apiFora ? (
        <ErrorState
          titulo="Não foi possível calcular a sua posição"
          descricao={`A API recusou o pedido: ${posicao.error.message}. Confira o perfil e tente de novo.`}
          onTentarDeNovo={() => void posicao.refetch()}
          tentando={posicao.isFetching}
        />
      ) : (
        <Carregando />
      );
  } else {
    const pc = camadas.find((c) => c.camada === "br_populacao_pc");
    const resto = camadas.filter((c) => c.camada !== "br_populacao_pc");
    const principal = pc?.resultados[0];
    const r = principal?.resultado;
    const percentilPrincipal = pc?.disponivel && r?.disponivel ? (r.cauda_aberta ? (r.faixa?.[0] ?? null) : r.percentil) : null;
    corpo = (
      <div className="grid gap-12">
        <div className="grid max-w-3xl gap-4">
          <AvisoModoAcima modo={modo} />
          <AvisoCatalogo erro={erroCatalogo} tentarDeNovo={tentarDeNovo} />
          {pc ? <CartaoCamada camada={pc} modo={modo} fonteDe={fonteDe} titulo="Sua posição principal" destaque /> : null}
        </div>
        {modo === "cem" ? (
          <HundredPeople
            titulo="Se os residentes do Brasil fossem 100 pessoas"
            subtitulo={principal?.ano ? `renda domiciliar per capita · entre residentes no Brasil · ${principal.ano}` : undefined}
            percentil={percentilPrincipal}
            caudaAberta={!!r?.cauda_aberta}
            textoVazio={{ titulo: "Sem posição principal", descricao: pc?.motivo ?? principal?.resultado.motivo ?? undefined }}
            className="max-w-3xl"
          />
        ) : null}
        <TextoResumo frases={resumoGeral(camadas, modo)} />
        <section aria-labelledby="titulo-camadas">
          <h2 id="titulo-camadas" className="text-lg font-semibold text-foreground">
            Um resultado por camada
          </h2>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">
            Cada camada é uma distribuição oficial diferente. As que pedem um campo que você não preencheu dizem qual.
          </p>
          <div className={`mt-6 ${GRADE}`}>
            {resto.map((c) =>
              c.camada === "benchmarks" ? (
                <BlocoReferencia key={c.camada} camada={c} fonteDe={fonteDe} />
              ) : (
                <CartaoCamada key={c.camada} camada={c} modo={modo} fonteDe={fonteDe} />
              ),
            )}
          </div>
        </section>
        <PercentileCompare
          titulo="Os seus percentis em cada universo"
          subtitulo="universos diferentes, cada um com o seu ano: as barras não se comparam como uma escala única"
          linhas={linhasComparacao(posicao.data)}
          nota="Cada barra compara você com um grupo distinto (residentes, declarantes de IR, famílias americanas, o mundo). Os percentis não se somam nem formam uma média; valores de referência, que não são percentis, ficam de fora."
          className="max-w-4xl"
        />
      </div>
    );
  }

  return (
    <section aria-labelledby="titulo-aba" className="grid gap-8">
      <Cabecalho />
      {corpo}
    </section>
  );
}
