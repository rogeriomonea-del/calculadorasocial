"use client";

import { UserRound } from "lucide-react";
import { useQueryStates } from "nuqs";
import * as React from "react";

import { ResultCard } from "@/components/cards/result-card";
import {
  DistributionCurve,
  type MarcadorUsuario,
} from "@/components/charts/distribution-curve";
import { PercentileCompare } from "@/components/charts/percentile-compare";
import { RankingBars } from "@/components/charts/ranking-bars";
import { EmptyState, InlineNotice } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/skeleton";
import { SourcePopover } from "@/components/ui/source-popover";
import {
  useDistribuicao,
  usePosicao,
  usePosicoes,
  useReferencias,
  type FiltrosPosicao,
} from "@/lib/api/hooks";
import {
  pontosCdf,
  type ItemRanking,
  type LinhaComparacao,
} from "@/lib/charts/dados";
import {
  formatarContagem,
  formatarInteiro,
  formatarInteiroCompacto,
} from "@/lib/format";
import {
  frasePosicao,
  partesRotuloCondicional,
  resumoCicloDeVida,
  type CamadaComResultados,
  type Frase,
  type Item,
} from "@/lib/resumos";
import {
  FAIXAS_PNADC,
  idadeDaFaixaPnadc,
  OPCOES_URL,
  PARSERS_FILTROS,
  rotuloFaixa,
  type FaixaPnadc,
} from "@/lib/state/filtros";
import { perfilParaApi, type PerfilApi } from "@/lib/state/perfil";
import { useDebounced, usePerfil } from "@/lib/state/perfil-contexto";

import { estadoDoErro } from "./recorte";
import {
  GRADE_2COL,
  AvisoModoAcima,
  BlocoReferencia,
  CartaoCamada,
  comoFrase,
  TextoResumo,
  useFontes,
} from "./resultados";

/** O item da camada br_condicional de cada unidade de renda (a API rotula "<medida> — <faixa>, <sexo>, <UF>"). */
const MEDIDAS = {
  "per-capita": {
    prefixo: "renda domiciliar per capita",
    titulo: "Renda domiciliar per capita",
  },
  pessoal: { prefixo: "renda pessoal", titulo: "Renda pessoal" },
} as const;

const SEM_DOMICILIAR =
  "A PNAD Contínua por idade, sexo e UF chega à calculadora como renda domiciliar per capita e renda pessoal, sem a renda domiciliar total. Escolha “Per capita” ou “Pessoal” na unidade de renda.";

/** A faixa dos Grandes Números que a API usou nas médias do perfil, lida do rótulo dela ("…, 31-40 anos, masculino"). */
function faixaGnDoRotulo(
  rotulos: readonly string[],
  faixas: readonly string[],
): string | null {
  return (
    faixas.find((f) =>
      rotulos.some((r) =>
        r.includes(
          `, ${f.endsWith("+") ? `${f.slice(0, -1)} anos ou mais` : `${f} anos`},`,
        ),
      ),
    ) ?? null
  );
}

function itemDaMedida(
  camada: CamadaComResultados | undefined,
  prefixo: string,
): Item | undefined {
  return camada?.resultados.find((i) => i.rotulo.startsWith(prefixo));
}

function linhaDoItem(
  id: string,
  item: Item | undefined,
  camada: CamadaComResultados | undefined,
  faixaPerfil: string | null,
  marca: string,
): LinhaComparacao {
  const partes = item ? partesRotuloCondicional(item.rotulo) : null;
  const r = item?.resultado;
  const faixa = partes?.faixa ?? id;
  return {
    id,
    camada: "br_condicional",
    titulo: partes
      ? `${partes.medida} (${partes.resto})`
      : "Sua posição em cada faixa etária",
    recorte: `${rotuloFaixa(faixa)}${faixa === faixaPerfil ? ` (${marca})` : ""}`,
    universo: camada?.universo ?? "",
    ano: item?.ano ?? null,
    percentil: r?.disponivel
      ? r.cauda_aberta
        ? (r.faixa?.[0] ?? null)
        : r.cauda_inferior
          ? (r.faixa?.[1] ?? null)
          : r.percentil
      : null,
    caudaAberta: !!r?.cauda_aberta,
    caudaInferior: !!r?.cauda_inferior,
    motivo: r?.disponivel
      ? null
      : comoFrase(r?.motivo ?? camada?.motivo ?? "indisponível"),
  };
}

export function AbaIdadePerfil() {
  const [filtros] = useQueryStates(PARSERS_FILTROS, OPCOES_URL);
  const { perfil, hidratado } = usePerfil();
  const corpoPerfil = useDebounced(
    React.useMemo(() => perfilParaApi(perfil), [perfil]),
    400,
  );
  const { fonteDe } = useFontes();
  const semPerfil = hidratado && Object.keys(corpoPerfil).length === 0;
  const ativo = hidratado && !semPerfil;

  // Faixa e sexo escolhidos nos filtros vão à API como recorte direto (`filtros.recorte`), no lugar dos do perfil.
  const faixa: FaixaPnadc | null = (FAIXAS_PNADC as readonly string[]).includes(
    filtros.faixa ?? "",
  )
    ? (filtros.faixa as FaixaPnadc)
    : null;
  const corpoEscolhido: PerfilApi = ativo ? corpoPerfil : {};
  const filtrosEscolhidos: FiltrosPosicao = React.useMemo(
    () =>
      faixa || filtros.sexo
        ? {
            recorte: {
              ...(faixa ? { faixa_etaria: faixa } : {}),
              ...(filtros.sexo ? { sexo: filtros.sexo } : {}),
            },
          }
        : {},
    [faixa, filtros.sexo],
  );
  const filtrosSexo: FiltrosPosicao = React.useMemo(
    () => (filtros.sexo ? { recorte: { sexo: filtros.sexo } } : {}),
    [filtros.sexo],
  );

  const escolhido = usePosicao(corpoEscolhido, filtrosEscolhidos);
  const cond = escolhido.data?.camadas.find(
    (c) => c.camada === "br_condicional",
  );
  const bench = escolhido.data?.camadas.find((c) => c.camada === "benchmarks");
  const referencias: CamadaComResultados | undefined = bench
    ? {
        ...bench,
        titulo: "Médias de renda por idade e sexo (referência)",
        resultados: bench.resultados.filter((r) => /rendimento/.test(r.rotulo)),
      }
    : undefined;

  // Médias publicadas de todas as faixas etárias dos Grandes Números (uma chamada GET), do sexo do perfil;
  // sem sexo no perfil, as duas séries. Referência, não posição: nenhuma barra é "Você".
  const refsIdade = useReferencias(
    "benchmarks",
    perfil.sexo ? { sexo: perfil.sexo } : {},
    { enabled: ativo },
  );
  const seriesIdade = (refsIdade.data?.series ?? []).filter(
    (s) => s.variavel === "rendimento_total" && s.recorte_geo === "Brasil",
  );
  const faixaGn = faixaGnDoRotulo(
    (bench?.resultados ?? []).map((r) => r.rotulo),
    seriesIdade[0]?.pontos.map((p) => p.faixa_idade) ?? [],
  );
  const itensRefIdade: ItemRanking[] | undefined = refsIdade.data
    ? seriesIdade.flatMap((serieRef) =>
        serieRef.pontos.map((p) => {
          const marca =
            p.faixa_idade === faixaGn && serieRef.sexo === perfil.sexo
              ? " ◂"
              : "";
          return {
            codigo: `${serieRef.sexo}-${p.faixa_idade}`,
            rotulo: `${p.faixa_idade}${seriesIdade.length > 1 ? ` · ${serieRef.sexo === "masculino" ? "homens" : "mulheres"}` : ""}${marca}`,
            nome: `Média, declarantes de ${rotuloFaixa(p.faixa_idade)}, ${serieRef.sexo}${marca ? " (faixa do seu perfil)" : ""}`,
            valor: p.valor,
            destaque: false,
          };
        }),
      )
    : undefined;
  const serieIdade = seriesIdade[0];
  const estadoRefIdade = refsIdade.error
    ? (estadoDoErro(refsIdade.error) ?? "erro")
    : refsIdade.data
      ? itensRefIdade?.length
        ? "pronto"
        : "vazio"
      : "carregando";

  const medida =
    filtros.unidade === "domiciliar" ? null : MEDIDAS[filtros.unidade];
  const item = medida ? itemDaMedida(cond, medida.prefixo) : undefined;
  const faixaDoItem = item
    ? (partesRotuloCondicional(item.rotulo)?.faixa ?? null)
    : null;

  // Ciclo de vida: o mesmo perfil (e a mesma renda) em cada faixa etária da PNADC, mesmo sexo e UF. A idade no
  // início de cada faixa deixa a API escolher a faixa de cada medida (14 anos é 0-17 na per capita e 14-17 na pessoal).
  const corposCiclo = React.useMemo(
    () =>
      FAIXAS_PNADC.map((f) => ({
        perfil: ativo ? { ...corpoPerfil, idade: idadeDaFaixaPnadc(f) } : {},
        filtros: filtrosSexo,
      })),
    [ativo, corpoPerfil, filtrosSexo],
  );
  const ciclo = usePosicoes(corposCiclo);
  const camadasCiclo = ciclo.map((q) =>
    q.data?.camadas.find((c) => c.camada === "br_condicional"),
  );
  const itensCiclo = medida
    ? camadasCiclo.map((c) => itemDaMedida(c, medida.prefixo))
    : [];
  const linhas: LinhaComparacao[] | undefined =
    medida && ciclo.every((q) => q.data)
      ? FAIXAS_PNADC.map((f, n) =>
          linhaDoItem(
            f,
            itensCiclo[n],
            camadasCiclo[n],
            faixaDoItem,
            faixa ? "a escolhida" : "a sua",
          ),
        )
      : undefined;
  const erroCiclo = ciclo.find((q) => q.error)?.error ?? null;
  const semPosicaoNoCiclo = linhas?.every((l) => l.percentil === null);
  const estadoCiclo = !medida
    ? "vazio"
    : erroCiclo
      ? (estadoDoErro(erroCiclo) ?? "erro")
      : linhas
        ? semPosicaoNoCiclo
          ? "vazio"
          : "pronto"
        : "carregando";

  // Distribuição da célula (faixa × sexo × UF) do resultado escolhido, com o marcador.
  const sexoCelula = filtros.sexo ?? corpoEscolhido.sexo;
  const celula =
    item?.resultado.disponivel && faixaDoItem && sexoCelula && corpoEscolhido.uf
      ? { faixa_etaria: faixaDoItem, sexo: sexoCelula, uf: corpoEscolhido.uf }
      : null;
  const dist = useDistribuicao(
    "br_condicional",
    { ...(celula ?? {}), pontos: 200 },
    { enabled: !!celula },
  );
  const serie = dist.data?.series.find((s) => s.rotulo === item?.rotulo);
  const usuario: MarcadorUsuario | undefined =
    item?.resultado.disponivel &&
    item.valor_usado !== null &&
    serie &&
    serie.ano === item.ano
      ? {
          valor: item.valor_usado,
          percentil: item.resultado.cauda_aberta
            ? null
            : item.resultado.percentil,
          caudaAberta: item.resultado.cauda_aberta,
        }
      : undefined;

  const frases: Frase[] = [];
  if (cond && item) frases.push(frasePosicao(cond, item, filtros.modo));
  const fraseCiclo = resumoCicloDeVida(itensCiclo);
  if (fraseCiclo) frases.push(fraseCiclo);
  if (referencias)
    for (const r of referencias.resultados.filter(
      (i) => i.resultado.disponivel,
    ))
      frases.push(frasePosicao(referencias, r, filtros.modo));

  if (semPerfil) {
    return (
      <section aria-labelledby="titulo-aba" className="grid gap-8">
        <EmptyState
          icone={<UserRound />}
          titulo="Preencha o perfil para ver a sua posição por idade e sexo"
          descricao="Preencha idade, sexo e UF, e a renda familiar (com as pessoas na família) ou a sua renda pessoal. As médias de referência por idade pedem só idade e sexo."
          className="max-w-3xl items-start py-6 text-left"
        />
      </section>
    );
  }

  const carregando = escolhido.isPending && escolhido.fetchStatus !== "idle";
  const tituloCartao = medida?.titulo ?? "Renda domiciliar total";
  return (
    <section aria-labelledby="titulo-aba" className="grid gap-12">
      <div className="grid gap-4">
        <div className="grid max-w-3xl gap-3">
          <AvisoModoAcima modo={filtros.modo} />
          {faixa || filtros.sexo ? (
            <InlineNotice titulo="Perfil hipotético">
              {filtros.sexo === "total"
                ? `Os filtros trocam ${faixa ? "a faixa etária e o sexo" : "o sexo"} do seu perfil: os números abaixo comparam a mesma renda com homens e mulheres juntos${faixa ? ` de ${rotuloFaixa(faixa)}` : " da sua faixa etária"}, na mesma UF.`
                : `Os filtros trocam ${[faixa ? "a faixa etária" : null, filtros.sexo ? "o sexo" : null].filter(Boolean).join(" e ")} do seu perfil: os números abaixo são os de uma pessoa com a mesma renda e UF${faixa ? `, de ${rotuloFaixa(faixa)}` : ""}${filtros.sexo ? `, do sexo ${filtros.sexo}` : ""}.`}
              {
                " As médias de referência da Receita continuam as da idade e do sexo do seu perfil."
              }
            </InlineNotice>
          ) : null}
        </div>
      </div>

      <section aria-labelledby="titulo-condicional" className="grid gap-6">
        <h2
          id="titulo-condicional"
          className="border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl"
        >
          Entre pessoas da mesma idade, sexo e UF
        </h2>
        <div className={GRADE_2COL}>
          <div className="grid content-start gap-3">
            {!medida ? (
              <ResultCard
                titulo={tituloCartao}
                universo="entre residentes da mesma faixa etária, sexo e UF"
                ano={null}
                estado={{ tipo: "indisponivel", motivo: SEM_DOMICILIAR }}
              />
            ) : cond ? (
              <CartaoCamada
                camada={cond}
                modo={filtros.modo}
                fonteDe={fonteDe}
                titulo={tituloCartao}
                itemPrincipal={item}
                mostrarOutros={false}
              />
            ) : escolhido.error ? (
              <ResultCard
                titulo={tituloCartao}
                universo=""
                ano={null}
                estado={{
                  tipo: "indisponivel",
                  motivo: `Não foi possível calcular: ${escolhido.error.message}.`,
                  acao: {
                    rotulo: "Tentar de novo",
                    onClick: () => void escolhido.refetch(),
                  },
                }}
              />
            ) : (
              <ResultCard
                titulo={tituloCartao}
                universo=""
                ano={null}
                estado={{ tipo: "carregando" }}
              />
            )}
            {item?.resultado.disponivel ? (
              <p
                className="max-w-prose text-sm text-foreground-soft"
                data-testid="tamanho-celula"
              >
                {item.populacao?.n_amostra != null
                  ? `Tamanho da célula: ${formatarInteiro(item.populacao.n_amostra)} pessoas entrevistadas na PNAD Contínua ${item.populacao.fonte.ano_ref}, que representam ${formatarContagem(item.populacao.total, item.populacao.unidade)}.`
                  : "Tamanho da célula: a fonte não informou quantas pessoas foram entrevistadas nesta célula."}
              </p>
            ) : null}
          </div>
          {referencias ? (
            <div className="grid content-start gap-3">
              <BlocoReferencia camada={referencias} fonteDe={fonteDe} />
              <InlineNotice motivo="geral" className="text-xs">
                As médias da Receita usam as faixas etárias dos Grandes Números
                do IRPF (31 a 40 anos, 41 a 50…), que não são as da PNAD
                Contínua: ficam neste bloco, nunca no mesmo eixo da sua posição.
              </InlineNotice>
            </div>
          ) : carregando ? (
            <Skeleton className="h-48 w-full" />
          ) : null}
        </div>
      </section>

      {frases.length ? (
        <TextoResumo frases={frases} />
      ) : carregando ? (
        <Skeleton className="h-32 w-full max-w-prose" />
      ) : null}

      <RankingBars
        titulo="Rendimento total médio dos declarantes por faixa etária"
        subtitulo={
          serieIdade
            ? `${serieIdade.universo} · ${serieIdade.ano} · ${serieIdade.unidade}`
            : undefined
        }
        estado={estadoRefIdade}
        textoVazio={{
          titulo: "Sem médias por faixa etária",
          descricao: comoFrase(
            refsIdade.error?.message ??
              refsIdade.data?.motivo ??
              "a calculadora não recebeu as médias de rendimento por idade",
          ),
        }}
        onTentarDeNovo={() => void refsIdade.refetch()}
        itens={itensRefIdade}
        moeda="BRL"
        rotuloValor={serieIdade?.unidade ?? "R$/ano"}
        // sem o "R$" em cada barra (já está no subtítulo): o rótulo cabe no celular
        formatar={formatarInteiroCompacto}
        nota={
          serieIdade ? (
            <span className="flex flex-wrap items-center gap-x-2">
              {faixaGn
                ? `◂ faixa do seu perfil: ${rotuloFaixa(faixaGn)}. `
                : ""}
              {comoFrase(refsIdade.data?.avisos.join("; ") ?? "")}
              {serieIdade.pontos[0] ? (
                <SourcePopover fonte={fonteDe(serieIdade.pontos[0].fonte)} />
              ) : null}
            </span>
          ) : undefined
        }
        className="max-w-3xl"
      />

      <PercentileCompare
        titulo="Sua posição ao longo do ciclo de vida"
        subtitulo={
          medida
            ? `A mesma ${medida.prefixo} em cada faixa etária da PNAD Contínua, mesmo sexo e UF · ${itensCiclo.find((i) => i)?.ano ?? ""}`
            : undefined
        }
        estado={estadoCiclo}
        textoVazio={
          !medida
            ? {
                titulo: "Sem renda domiciliar total por idade",
                descricao: SEM_DOMICILIAR,
              }
            : erroCiclo
              ? {
                  titulo: "Sem posição por faixa etária",
                  descricao: comoFrase(erroCiclo.message),
                }
              : {
                  titulo: "Preencha o perfil para ver isto",
                  descricao: linhas?.find((l) => l.motivo)?.motivo ?? undefined,
                }
        }
        onTentarDeNovo={() => ciclo.forEach((q) => void q.refetch())}
        linhas={linhas}
        nota={
          <span className="flex flex-wrap items-center gap-x-2">
            Cada faixa é comparada só com a própria distribuição (PNAD
            Contínua). Faixas dos Grandes Números e do SCF não entram neste
            eixo.
            {item?.fonte ? <SourcePopover fonte={fonteDe(item.fonte)} /> : null}
          </span>
        }
        className="max-w-3xl"
      />

      <DistributionCurve
        titulo="Distribuição da renda na sua célula (faixa etária, sexo e UF)"
        subtitulo={
          serie
            ? `${serie.universo} · ${serie.ano} · ${serie.unidade}`
            : undefined
        }
        estado={
          !celula
            ? "vazio"
            : (estadoDoErro(dist.error) ??
              (dist.data ? (serie ? "pronto" : "vazio") : "carregando"))
        }
        textoVazio={
          !celula
            ? {
                titulo: "Sem célula para desenhar",
                descricao: !medida
                  ? SEM_DOMICILIAR
                  : comoFrase(
                      item?.resultado.motivo ??
                        cond?.motivo ??
                        "preencha idade, sexo, UF e a renda para ver isto",
                    ),
              }
            : {
                titulo: "Sem distribuição para esta célula",
                descricao: comoFrase(
                  dist.error?.message ??
                    "a calculadora não recebeu a distribuição",
                ),
              }
        }
        onTentarDeNovo={() => void dist.refetch()}
        pontos={serie ? pontosCdf(serie) : undefined}
        moeda={serie?.moeda}
        unidade={serie?.unidade}
        usuario={usuario}
        nota={
          serie ? (
            <span className="flex flex-wrap items-center gap-x-2">
              Percentis publicados da célula {serie.rotulo}.
              <SourcePopover fonte={fonteDe(serie.fonte)} />
            </span>
          ) : undefined
        }
        className="max-w-4xl"
      />
    </section>
  );
}
