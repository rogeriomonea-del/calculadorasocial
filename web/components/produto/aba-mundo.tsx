"use client";

import { UserRound } from "lucide-react";
import { useQueryStates } from "nuqs";
import * as React from "react";

import { ResultCard } from "@/components/cards/result-card";
import { ChoroplethWorld } from "@/components/charts/choropleth";
import { DistributionCurve, type MarcadorUsuario } from "@/components/charts/distribution-curve";
import { EmptyState, InlineNotice } from "@/components/ui/feedback";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { SourcePopover } from "@/components/ui/source-popover";
import { useDistribuicao, useMapa, usePosicao } from "@/lib/api/hooks";
import { mapaDoUsuario, marcarForaDoMapa, pontosCdf } from "@/lib/charts/dados";
import { comNomesEmPortugues } from "@/lib/data/paises";
import { formatarPercentil } from "@/lib/format";
import { formatarValor, frasePosicao, resumoConversaoMundo, resumoFaixasPaises, resumoMapaMundo, type Frase, type Item } from "@/lib/resumos";
import { OPCOES_URL, PARSERS_ESCALA_LOG } from "@/lib/state/filtros";
import { perfilParaApi } from "@/lib/state/perfil";
import { useDebounced, usePerfil } from "@/lib/state/perfil-contexto";

import { estadoDoErro } from "./recorte";
import { AvisoCatalogo, AvisoModoAcima, CartaoCamada, comoFrase, TextoResumo, useFaltaNoPerfil, useFontes } from "./resultados";

type Metrica = "posicao" | "renda";

/** As faixas da posição por país que a API devolve (entre médias de bins): os pisos viram as classes do mapa. */
const LIMITES_FAIXAS = [10, 25, 50, 75, 90, 99] as const;
const BRASIL = "BRA";

function Cabecalho() {
  return (
    <header className="max-w-3xl">
      <h1 id="titulo-aba" className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
        Mundo
      </h1>
      <p className="mt-2 max-w-prose text-base leading-relaxed text-foreground-soft">
        A sua renda per capita, em dólares por dia pela paridade de poder de compra de 2021, entre as pessoas do mundo e de cada país
        (Banco Mundial, Plataforma de Pobreza e Desigualdade).
      </p>
    </header>
  );
}

/** O valor em dólares com que a API posicionou a renda, e os passos da conversão, como a API os descreve. */
function ValorEmDolares({ item }: { item: Item }) {
  if (!item.resultado.disponivel || item.valor_usado === null) return null;
  return (
    <div className="max-w-2xl">
      <h3 className="text-sm font-semibold text-foreground">O seu valor em dólares</h3>
      <dl className="mt-3 grid gap-y-3 border-t border-border pt-4">
        <div>
          <dt className="text-xs text-muted-foreground">Renda per capita usada na comparação ({item.ano})</dt>
          <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
            {formatarValor(item.valor_usado, item.moeda)}
            <span className="text-sm font-normal text-foreground-soft"> por dia por pessoa</span>
          </dd>
        </div>
        {item.conversoes.length ? (
          <div>
            <dt className="text-xs text-muted-foreground">Como a API chegou a este valor</dt>
            <dd className="mt-1">
              <ol className="list-decimal space-y-1 pl-5 text-sm text-foreground-soft">
                {item.conversoes.map((c) => (
                  <li key={c}>{comoFrase(c)}</li>
                ))}
              </ol>
            </dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

export function AbaMundo() {
  const [filtros, setFiltros] = useQueryStates(PARSERS_ESCALA_LOG, OPCOES_URL);
  const { perfil, hidratado } = usePerfil();
  const corpoPerfil = useDebounced(
    React.useMemo(() => perfilParaApi(perfil), [perfil]),
    400,
  );
  const { fonteDe, erro: erroCatalogo, tentarDeNovo: tentarCatalogo } = useFontes();
  const base = hidratado ? corpoPerfil : {};
  const filtrosAno = React.useMemo(() => (filtros.ano === null ? {} : { ano: filtros.ano }), [filtros.ano]);
  const falta = useFaltaNoPerfil("mundo_bem_estar", base);
  const podePosicionar = hidratado && !falta;

  const pos = usePosicao(base, filtrosAno);
  const mundo = pos.data?.camadas.find((c) => c.camada === "mundo_bem_estar");
  const itemMundo = mundo?.resultados.find((i) => i.rotulo === "mundo");

  const renda = useMapa("mundo_bem_estar", filtrosAno);
  const posicoes = useMapa("mundo_bem_estar", {}, base, filtrosAno, { enabled: podePosicionar });
  // nomes dos países em português (Intl.DisplayNames pelo código ISO), com queda para o nome da API
  const rendaPt = React.useMemo(() => (renda.data ? comNomesEmPortugues(renda.data) : undefined), [renda.data]);
  const posicoesPt = React.useMemo(() => (posicoes.data ? comNomesEmPortugues(posicoes.data) : undefined), [posicoes.data]);
  const mapaRenda = React.useMemo(() => (rendaPt ? marcarForaDoMapa(rendaPt) : undefined), [rendaPt]);
  const mapaPosicao = React.useMemo(() => {
    const m = posicoesPt ? mapaDoUsuario(posicoesPt) : undefined;
    return m ? marcarForaDoMapa(m) : undefined;
  }, [posicoesPt]);
  const [escolha, setEscolha] = React.useState<Metrica | null>(null);
  const metrica: Metrica = escolha ?? (podePosicionar ? "posicao" : "renda");
  const mapa = metrica === "renda" ? mapaRenda : mapaPosicao;
  const erroMapa = metrica === "renda" ? renda.error : posicoes.error;
  const foraDoMapa = (renda.data?.itens ?? []).filter((i) => i.tem_geometria === false).length;

  const dist = useDistribuicao("mundo_bem_estar", { ...filtrosAno, pontos: 200 });
  const serie = dist.data?.series.find((s) => s.rotulo === "mundo");
  const usuario: MarcadorUsuario | undefined =
    itemMundo?.resultado.disponivel && itemMundo.valor_usado !== null && serie && serie.ano === itemMundo.ano
      ? { valor: itemMundo.valor_usado, percentil: itemMundo.resultado.cauda_aberta ? null : itemMundo.resultado.percentil, caudaAberta: itemMundo.resultado.cauda_aberta }
      : undefined;

  const semPerfil = hidratado && Object.keys(corpoPerfil).length === 0;
  const carregando = pos.isPending && pos.fetchStatus !== "idle";

  const frases: Frase[] = [];
  // o aviso da camada (resolução da fonte) vai uma vez só, na primeira frase
  if (mundo)
    mundo.resultados.forEach((i, n) => {
      const f = frasePosicao(mundo, i, filtros.modo);
      frases.push(n === 0 ? f : { ...f, avisos: f.avisos.filter((a) => !mundo.avisos.includes(a)) });
    });
  const conversao = resumoConversaoMundo(itemMundo);
  if (conversao) frases.push(conversao);
  if (posicoesPt) {
    const f = resumoFaixasPaises(posicoesPt);
    if (f) frases.push(f);
  }
  if (rendaPt) frases.push(...resumoMapaMundo(rendaPt, BRASIL));

  const estadoMapa =
    metrica === "posicao" && !podePosicionar ? "vazio" : (estadoDoErro(erroMapa) ?? (mapa ? "pronto" : "carregando"));
  const textoVazioMapa =
    metrica === "posicao" && !podePosicionar
      ? { titulo: "Preencha o perfil para ver isto", descricao: falta ?? "Preencha o perfil para ver a sua posição em cada país." }
      : { titulo: "Sem mapa para este ano", descricao: comoFrase(erroMapa?.message ?? "a API não devolveu o mapa") };

  return (
    <section aria-labelledby="titulo-aba" className="grid gap-12">
      <div className="grid gap-4">
        <Cabecalho />
        <div className="grid max-w-3xl gap-3">
          <AvisoModoAcima modo={filtros.modo} />
          <AvisoCatalogo erro={erroCatalogo} tentarDeNovo={tentarCatalogo} />
        </div>
      </div>

      <section aria-labelledby="titulo-global" className="grid gap-6">
        <h2 id="titulo-global" className="text-lg font-semibold text-foreground">
          Percentil global de bem-estar
        </h2>
        {semPerfil ? (
          <EmptyState
            icone={<UserRound />}
            titulo="Preencha o perfil para ver a sua posição no mundo"
            descricao="Preencha a renda familiar mensal e as pessoas na família. O mapa da renda diária de cada país e a curva mundial aparecem mesmo sem perfil."
            className="max-w-3xl items-start py-6 text-left"
          />
        ) : mundo ? (
          <>
            <CartaoCamada camada={mundo} modo={filtros.modo} fonteDe={fonteDe} titulo="Renda per capita entre as pessoas do mundo" itemPrincipal={itemMundo} destaque className="max-w-2xl" />
            {itemMundo ? <ValorEmDolares item={itemMundo} /> : null}
          </>
        ) : pos.error ? (
          <ResultCard
            titulo="Renda per capita entre as pessoas do mundo"
            universo=""
            ano={null}
            estado={{ tipo: "indisponivel", motivo: `Não foi possível calcular: ${pos.error.message}.`, acao: { rotulo: "Tentar de novo", onClick: () => void pos.refetch() } }}
            destaque
            className="max-w-2xl"
          />
        ) : (
          <ResultCard titulo="Renda per capita entre as pessoas do mundo" universo="" ano={null} estado={{ tipo: "carregando" }} destaque className="max-w-2xl" />
        )}
      </section>

      {frases.length ? <TextoResumo frases={frases} /> : carregando || renda.isPending ? <Skeleton className="h-32 w-full max-w-prose" /> : null}

      <section aria-labelledby="titulo-mapa" className="grid max-w-5xl gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="titulo-mapa" className="text-lg font-semibold text-foreground">
            Os países
          </h2>
          <SegmentedControl<Metrica>
            rotulo="O que o mapa mostra"
            tamanho="sm"
            valor={metrica}
            onValorChange={setEscolha}
            opcoes={[
              { valor: "posicao", rotulo: "Sua posição em cada país" },
              { valor: "renda", rotulo: "Renda diária de cada país" },
            ]}
          />
        </div>
        <ChoroplethWorld
          titulo={metrica === "renda" ? "Renda diária equivalente em cada país" : "Sua posição se morasse em cada país"}
          subtitulo={mapa ? `${mapa.universo} · ${mapa.ano} · ${metrica === "renda" ? mapa.unidade : "faixa de percentil"}` : undefined}
          estado={estadoMapa}
          textoVazio={textoVazioMapa}
          onTentarDeNovo={() => void (metrica === "renda" ? renda.refetch() : posicoes.refetch())}
          mapa={mapa}
          destaque={BRASIL}
          rotuloDestaque="Brasil"
          formatar={metrica === "posicao" ? (v) => formatarPercentil(v) : undefined}
          limites={metrica === "posicao" ? LIMITES_FAIXAS : undefined}
          nota={
            mapa ? (
              <span className="flex flex-wrap items-center gap-x-2">
                {metrica === "renda"
                  ? `Cada país: a ${mapa.rotulo_metrica}. ${comoFrase(mapa.avisos.join("; ") || "valor publicado pela fonte")}`
                  : `A API dá a faixa entre as médias de bins nacionais em que a sua renda cai; o mapa pinta o piso da faixa.`}
                {foraDoMapa ? ` ${foraDoMapa} países sem desenho na malha aparecem no ranking e em “Ver dados”, marcados “fora do mapa”.` : ""}
                <SourcePopover fonte={fonteDe(mapa.fonte)} />
              </span>
            ) : undefined
          }
        />
      </section>

      <DistributionCurve
        titulo="Renda per capita no mundo — curva de distribuição"
        subtitulo={serie ? `${serie.universo} · ${serie.ano} · ${serie.unidade}` : undefined}
        estado={estadoDoErro(dist.error) ?? (dist.data ? (serie ? "pronto" : "vazio") : "carregando")}
        textoVazio={{ titulo: "Sem distribuição mundial neste ano", descricao: comoFrase(dist.error?.message ?? "a API não devolveu a distribuição") }}
        onTentarDeNovo={() => void dist.refetch()}
        pontos={serie ? pontosCdf(serie) : undefined}
        moeda={serie?.moeda}
        unidade={serie?.unidade}
        usuario={usuario}
        escala={filtros.escala}
        onEscalaChange={(e) => void setFiltros({ escala: e })}
        nota={
          serie ? (
            <span className="flex flex-wrap items-center gap-x-2">
              {serie.avisos.length ? comoFrase(serie.avisos.join("; ")) : null}
              <SourcePopover fonte={fonteDe(serie.fonte)} />
            </span>
          ) : undefined
        }
        className="max-w-4xl"
      />
      <InlineNotice className="max-w-3xl text-xs">
        Os nomes dos países saem do código ISO de cada um, traduzidos pelo navegador; sem tradução, fica o nome que a API entrega ou o próprio código.
      </InlineNotice>
    </section>
  );
}
