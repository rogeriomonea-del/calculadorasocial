"use client";

import { UserRound } from "lucide-react";
import { useQueryStates } from "nuqs";
import * as React from "react";

import { ResultCard } from "@/components/cards/result-card";
import { DistributionCurve, type MarcadorUsuario } from "@/components/charts/distribution-curve";
import { RankingBars } from "@/components/charts/ranking-bars";
import { EmptyState, InlineNotice } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/skeleton";
import { SourcePopover } from "@/components/ui/source-popover";
import { useDistribuicao, useDistribuicoes, usePosicao } from "@/lib/api/hooks";
import { pontosCdf, type ItemRanking } from "@/lib/charts/dados";
import { formatarInteiroCompacto } from "@/lib/format";
import { formatarValor, frasePosicao, resumoPatrimonio, rotuloPosicao, type CamadaComResultados, type Frase } from "@/lib/resumos";
import { FAIXAS_SCF, faixaScfDaIdade, OPCOES_URL, PARSERS_ESCALA_LOG, rotuloFaixa, type FaixaScf } from "@/lib/state/filtros";
import { perfilParaApi } from "@/lib/state/perfil";
import { useDebounced, usePerfil } from "@/lib/state/perfil-contexto";

import { estadoDoErro } from "./recorte";
import { AvisoCatalogo, AvisoModoAcima, BlocoReferencia, CartaoCamada, comoFrase, TextoResumo, useFontes } from "./resultados";

function Cabecalho() {
  return (
    <header className="max-w-3xl">
      <h1 id="titulo-aba" className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
        Patrimônio
      </h1>
      <p className="mt-2 max-w-prose text-base leading-relaxed text-foreground-soft">
        Os seus bens entre os bens declarados ao Imposto de Renda (Receita Federal) e, à parte, o seu patrimônio líquido entre as famílias
        americanas (Survey of Consumer Finances, Federal Reserve).
      </p>
    </header>
  );
}

const PARAMS_FAIXAS = FAIXAS_SCF.map((f) => ({ faixa_etaria: f }));

/** P50 do patrimônio líquido de cada faixa etária do SCF (uma consulta por faixa, todas GET com cache). */
function useMedianasScf() {
  const consultas = useDistribuicoes("eua_patrimonio", PARAMS_FAIXAS);
  return FAIXAS_SCF.map((faixa, n) => {
    const q = consultas[n]!;
    const serie = q.data?.series.find((s) => s.rotulo.endsWith(`faixa etária ${faixa}`));
    return { faixa, serie, p50: serie?.pontos.find((p) => p.percentil === 50)?.valor ?? null, q };
  });
}

export function AbaPatrimonio() {
  const [filtros, setFiltros] = useQueryStates(PARSERS_ESCALA_LOG, OPCOES_URL);
  const { perfil, hidratado } = usePerfil();
  const corpoPerfil = useDebounced(
    React.useMemo(() => perfilParaApi(perfil), [perfil]),
    400,
  );
  const { fonteDe, erro: erroCatalogo, tentarDeNovo: tentarCatalogo } = useFontes();
  const base = hidratado ? corpoPerfil : {};

  // O ano escolhido vale para os bens declarados no Brasil; o SCF (2025) e as referências vão sem ano.
  const comAno = usePosicao(base, filtros.ano === null ? {} : { ano: filtros.ano });
  // A faixa do SCF escolhida no filtro vai como recorte direto: a posição sai nela, não na da idade do perfil.
  const faixaFiltro = (FAIXAS_SCF as readonly string[]).includes(filtros.faixa ?? "") ? (filtros.faixa as FaixaScf) : null;
  const semAno = usePosicao(base, faixaFiltro ? { recorte: { faixa_etaria: faixaFiltro } } : {});
  const fiscal = comAno.data?.camadas.find((c) => c.camada === "br_patrimonio_fiscal");
  const eua = semAno.data?.camadas.find((c) => c.camada === "eua_patrimonio");
  const bench = semAno.data?.camadas.find((c) => c.camada === "benchmarks");
  const referencias: CamadaComResultados | undefined = bench
    ? { ...bench, titulo: "Médias de bens e dívidas dos declarantes", resultados: bench.resultados.filter((r) => /bens|dívidas/.test(r.rotulo)) }
    : undefined;

  const dist = useDistribuicao("br_patrimonio_fiscal", { ...(filtros.ano === null ? {} : { ano: filtros.ano }), pontos: 200 });
  const serieBens = dist.data?.series[0];
  const itemBens = fiscal?.resultados[0];
  const usuario: MarcadorUsuario | undefined =
    itemBens?.resultado.disponivel && itemBens.valor_usado !== null && serieBens && itemBens.ano === serieBens.ano
      ? { valor: itemBens.valor_usado, percentil: itemBens.resultado.cauda_aberta ? null : itemBens.resultado.percentil, caudaAberta: itemBens.resultado.cauda_aberta }
      : undefined;

  const medianas = useMedianasScf();
  const faixaPerfil: FaixaScf | null = perfil.idade === null ? null : faixaScfDaIdade(perfil.idade);
  const faixaEscolhida = faixaFiltro ?? faixaPerfil;
  const itemEuaTodas = eua?.resultados[0];
  const liquidoUsd = itemEuaTodas?.resultado.disponivel ? itemEuaTodas.valor_usado : null;
  const itensIdade: ItemRanking[] | undefined = medianas.every((m) => m.q.data || m.q.error)
    ? [
        ...medianas.map((m) => ({
          codigo: m.faixa,
          rotulo: `${m.faixa}${m.faixa === faixaEscolhida ? " ◂" : ""}`,
          nome: `P50, famílias com chefe de ${rotuloFaixa(m.faixa)}${m.faixa === faixaEscolhida ? " (faixa escolhida)" : ""}`,
          valor: m.p50,
          destaque: false,
        })),
        ...(liquidoUsd !== null ? [{ codigo: "voce", rotulo: "Você", nome: "Você (bens menos dívidas, em US$ PPC)", valor: liquidoUsd, destaque: true }] : []),
      ]
    : undefined;
  const erroMedianas = medianas.find((m) => m.q.error)?.q.error ?? null;
  const fonteScf = medianas.find((m) => m.serie)?.serie?.fonte;
  const medianaEscolhida = medianas.find((m) => m.faixa === faixaEscolhida);

  const semPerfil = hidratado && Object.keys(corpoPerfil).length === 0;
  const carregando = comAno.isPending && comAno.fetchStatus !== "idle";

  const frases: Frase[] = [];
  if (fiscal) for (const i of fiscal.resultados) frases.push(frasePosicao(fiscal, i, filtros.modo));
  frases.push(...resumoPatrimonio(perfil.bens, perfil.dividas));
  if (eua) for (const i of eua.resultados.filter((r) => r.resultado.percentil !== null)) frases.push(frasePosicao(eua, i, filtros.modo));
  if (medianaEscolhida?.p50 != null && medianaEscolhida.serie) {
    frases.push({
      tipo: "referencia",
      texto: `O P50 do patrimônio líquido das famílias americanas com chefe de ${rotuloFaixa(medianaEscolhida.faixa)} é ${formatarValor(medianaEscolhida.p50, medianaEscolhida.serie.moeda)} (${medianaEscolhida.serie.ano}).`,
      avisos: [],
    });
  }

  if (semPerfil) {
    return (
      <section aria-labelledby="titulo-aba" className="grid gap-8">
        <Cabecalho />
        <EmptyState
          icone={<UserRound />}
          titulo="Preencha o perfil para ver a sua posição em patrimônio"
          descricao="Preencha bens e direitos para a posição entre os declarantes de IRPF; com bens e dívidas, a posição do patrimônio líquido entre as famílias americanas."
          className="max-w-3xl items-start py-6 text-left"
        />
      </section>
    );
  }

  const anoBens = itemBens?.ano ?? serieBens?.ano ?? null;
  return (
    <section aria-labelledby="titulo-aba" className="grid gap-12">
      <div className="grid gap-4">
        <Cabecalho />
        <div className="grid max-w-3xl gap-3">
          <InlineNotice motivo="dado-antigo" titulo={`Bens declarados ao IRPF${anoBens ? ` em ${anoBens}` : ""}: valor fiscal`}>
            A Receita publicou os bens por centis até o ano-calendário 2021. São os valores declarados ao fisco, que podem ficar longe do
            valor de mercado, e o seu valor de hoje é levado ao mesmo ano pelo IPCA antes da comparação.
          </InlineNotice>
          <AvisoModoAcima modo={filtros.modo} />
          <AvisoCatalogo erro={erroCatalogo} tentarDeNovo={tentarCatalogo} />
        </div>
      </div>

      <section aria-labelledby="titulo-valores" className="grid max-w-4xl gap-4">
        <h2 id="titulo-valores" className="text-lg font-semibold text-foreground">
          Bens, dívidas e patrimônio líquido
        </h2>
        <dl className="grid gap-x-8 gap-y-6 border-t border-border pt-4 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted-foreground">Bens e direitos (você informou)</dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{perfil.bens === null ? "—" : formatarValor(perfil.bens, "BRL")}</dd>
            <dd className="mt-1 text-sm text-foreground-soft">
              {itemBens?.resultado.disponivel ? `${rotuloPosicao(itemBens.resultado)} ${itemBens.rotulo} (${itemBens.ano})` : "Sem posição: veja o motivo abaixo."}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Dívidas (você informou)</dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{perfil.dividas === null ? "—" : formatarValor(perfil.dividas, "BRL")}</dd>
            <dd className="mt-1 text-sm text-foreground-soft">Sem posição: nenhuma fonte brasileira desta calculadora ordena dívidas.</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Patrimônio líquido (bens menos dívidas)</dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
              {perfil.bens === null || perfil.dividas === null ? "—" : formatarValor(perfil.bens - perfil.dividas, "BRL")}
            </dd>
            <dd className="mt-1 text-sm text-foreground-soft">
              Sem posição no Brasil.{" "}
              {itemEuaTodas?.resultado.disponivel ? `Nos EUA, em dólares: ${rotuloPosicao(itemEuaTodas.resultado)} (${itemEuaTodas.ano}).` : null}
            </dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="titulo-fiscal" className="grid gap-6">
        <h2 id="titulo-fiscal" className="text-lg font-semibold text-foreground">
          Entre os declarantes de IRPF
        </h2>
        <div className="grid gap-x-8 gap-y-10 md:grid-cols-2">
          {fiscal ? (
            <CartaoCamada camada={fiscal} modo={filtros.modo} fonteDe={fonteDe} titulo="Bens e direitos declarados" />
          ) : comAno.error ? (
            <ResultCard titulo="Bens e direitos declarados" universo="" ano={null} estado={{ tipo: "indisponivel", motivo: `Não foi possível calcular: ${comAno.error.message}.`, acao: { rotulo: "Tentar de novo", onClick: () => void comAno.refetch() } }} />
          ) : (
            <ResultCard titulo="Bens e direitos declarados" universo="" ano={null} estado={{ tipo: "carregando" }} />
          )}
          {referencias ? <BlocoReferencia camada={referencias} fonteDe={fonteDe} /> : carregando ? <Skeleton className="h-48 w-full" /> : null}
        </div>
      </section>

      {frases.length ? <TextoResumo frases={frases} /> : carregando ? <Skeleton className="h-32 w-full max-w-prose" /> : null}

      <DistributionCurve
        titulo="Bens e direitos declarados — curva de distribuição"
        subtitulo={serieBens ? `${serieBens.universo} · ${serieBens.unidade}` : undefined}
        estado={estadoDoErro(dist.error) ?? (dist.data ? (serieBens ? "pronto" : "vazio") : "carregando")}
        textoVazio={{ titulo: "Sem distribuição de bens neste ano", descricao: comoFrase(dist.error?.message ?? "a API não devolveu a distribuição") }}
        onTentarDeNovo={() => void dist.refetch()}
        pontos={serieBens ? pontosCdf(serieBens) : undefined}
        moeda={serieBens?.moeda}
        unidade={serieBens?.unidade}
        usuario={usuario}
        escala={filtros.escala}
        onEscalaChange={(e) => void setFiltros({ escala: e })}
        nota={
          serieBens ? (
            <span className="flex flex-wrap items-center gap-x-2">
              Valor fiscal declarado em 31/12/{serieBens.ano}, entre quem declarou bens maiores que zero.
              <SourcePopover fonte={fonteDe(serieBens.fonte)} />
            </span>
          ) : undefined
        }
        className="max-w-4xl"
      />

      <section aria-labelledby="titulo-eua" className="grid gap-6">
        <div className="grid max-w-3xl gap-3">
          <h2 id="titulo-eua" className="text-lg font-semibold text-foreground">
            Comparação com os EUA, por idade
          </h2>
          <InlineNotice motivo="conversao" titulo="Outro país, outro conceito, outra moeda">
            O Survey of Consumer Finances mede o patrimônio líquido de cada família americana — tudo o que ela tem menos o que deve —, em
            dólares. Aqui os seus bens menos as suas dívidas são convertidos em dólares; não é a mesma medida dos bens declarados ao IRPF
            acima, e os dois percentis não se comparam entre si.
          </InlineNotice>
        </div>
        <div className="grid gap-x-8 gap-y-10 md:grid-cols-2">
          {eua ? (
            <CartaoCamada camada={eua} modo={filtros.modo} fonteDe={fonteDe} titulo="Patrimônio líquido entre famílias americanas" />
          ) : (
            <ResultCard titulo="Patrimônio líquido entre famílias americanas" universo="" ano={null} estado={{ tipo: "carregando" }} />
          )}
        </div>
        <RankingBars
          titulo="Patrimônio líquido mediano por idade nos EUA, e o seu"
          subtitulo={medianas[0]?.serie ? `P50 de cada faixa etária (idade de quem chefia a família) · ${medianas[0].serie.ano} · US$` : undefined}
          estado={erroMedianas && estadoDoErro(erroMedianas) === "erro" ? "erro" : itensIdade ? (itensIdade.length ? "pronto" : "vazio") : "carregando"}
          textoVazio={{ titulo: "Sem medianas por idade", descricao: comoFrase(erroMedianas?.message ?? "a API não devolveu as faixas etárias") }}
          onTentarDeNovo={() => medianas.forEach((m) => void m.q.refetch())}
          itens={itensIdade}
          moeda="USD"
          rotuloValor="US$"
          // sem o "US$" em cada barra (já está no subtítulo): o rótulo cabe no celular
          formatar={formatarInteiroCompacto}
          rotuloDestaque="Você"
          nota={
            <span className="flex flex-wrap items-center gap-x-2">
              {faixaEscolhida ? `◂ faixa escolhida: ${rotuloFaixa(faixaEscolhida)}. ` : ""}
              {itemEuaTodas?.conversoes.length ? `Seu valor: ${itemEuaTodas.conversoes.map(comoFrase).join(" ")}` : null}
              {fonteScf ? <SourcePopover fonte={fonteDe(fonteScf)} /> : null}
            </span>
          }
          className="max-w-4xl"
        />
      </section>
    </section>
  );
}
