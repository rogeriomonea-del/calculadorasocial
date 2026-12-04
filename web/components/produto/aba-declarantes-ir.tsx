"use client";

import { UserRound } from "lucide-react";
import { useQueryStates } from "nuqs";
import * as React from "react";

import { ResultCard } from "@/components/cards/result-card";
import { ChartFrame } from "@/components/charts/chart-frame";
import {
  DistributionCurve,
  type MarcadorUsuario,
} from "@/components/charts/distribution-curve";
import { LorenzCurve } from "@/components/charts/lorenz-curve";
import { RankingBars } from "@/components/charts/ranking-bars";
import { EmptyState, ErrorState, InlineNotice } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/skeleton";
import { SourcePopover } from "@/components/ui/source-popover";
import {
  useConcentracao,
  useDistribuicao,
  useFaixasTopoIrpf,
  usePosicoes,
  type CorpoPosicao,
} from "@/lib/api/hooks";
import {
  formatarValorCompacto,
  pontosCdf,
  pontosLorenz,
  type ItemRanking,
} from "@/lib/charts/dados";
import {
  CONCEITOS_IR_INFO,
  DOCUMENTO_CONCEITOS,
} from "@/lib/data/conceitos-ir";
import { ufPorSigla } from "@/lib/data/ufs";
import { formatarPercentil, formatarPorcentagem } from "@/lib/format";
import {
  blocoLacunasReceita,
  formatarValor,
  fraseFalta,
  frasePosicao,
  resumoDeclarantes,
  type Frase,
  type Item,
} from "@/lib/resumos";
import {
  CONCEITOS_IR,
  OPCOES_URL,
  PARSERS_ESCALA_LOG,
} from "@/lib/state/filtros";
import { perfilParaApi, type PerfilApi } from "@/lib/state/perfil";
import { useDebounced, usePerfil } from "@/lib/state/perfil-contexto";

import { BlocoLacunasReceitaView } from "./bloco-lacunas-receita";
import { estadoDoErro, juntarCamada, ufsDoRecorte } from "./recorte";
import {
  GRADE_2COL,
  AvisoModoAcima,
  CartaoCamada,
  comoFrase,
  TextoResumo,
  useFontes,
} from "./resultados";

const TITULO_CURVA = "Curva de distribuição entre declarantes";
const TITULO_TOPO = "Zoom do topo: de P99 a P99,99";
// A concentração por centis só existe para o Brasil: no recorte de UF, o gráfico continua sendo o do Brasil.
const TITULO_LORENZ =
  "Concentração da renda entre declarantes (curva de Lorenz) — Brasil";

/** O conceito escolhido explicado: a definição da Receita e a mesma em linguagem simples. */
function ExplicacaoConceito({
  conceito,
}: {
  conceito: keyof typeof CONCEITOS_IR_INFO;
}) {
  const info = CONCEITOS_IR_INFO[conceito];
  return (
    <section aria-labelledby="titulo-conceito" className="grid max-w-3xl gap-3">
      <h2
        id="titulo-conceito"
        className="border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl"
      >
        Conceito {conceito}: {info.nome}
      </h2>
      <p className="text-base leading-relaxed text-foreground-soft">
        {info.simples}
      </p>
      <details className="text-sm text-foreground-soft">
        <summary className="min-h-11 cursor-pointer py-2 font-medium text-foreground sm:min-h-0">
          Definição oficial e os 11 conceitos
        </summary>
        <p className="mt-2 border-l-2 border-border pl-3">“{info.oficial}”</p>
        <dl className="mt-4 grid gap-2">
          {CONCEITOS_IR.map((c) => (
            <div
              key={c}
              className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-2"
            >
              <dt className="font-semibold tabular-nums text-foreground">
                {c}
              </dt>
              <dd>{CONCEITOS_IR_INFO[c].simples}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">
          Definições: {DOCUMENTO_CONCEITOS}.
        </p>
      </details>
    </section>
  );
}

export function AbaDeclarantesIr() {
  const [filtros, setFiltros] = useQueryStates(PARSERS_ESCALA_LOG, OPCOES_URL);
  const { perfil, hidratado } = usePerfil();
  const corpoPerfil = useDebounced(
    React.useMemo(() => perfilParaApi(perfil), [perfil]),
    400,
  );
  const { fonteDe } = useFontes();
  const conceito = filtros.conceito;

  const ufs = ufsDoRecorte(filtros, perfil.uf);
  const nomesUfs = ufs.map((s) => ufPorSigla(s)?.nome ?? s);
  const chaveUfs = ufs.join(",");
  const corpos: CorpoPosicao[] = React.useMemo(() => {
    const base: PerfilApi = hidratado ? corpoPerfil : {};
    const f = {
      conceito_ir: conceito,
      ...(filtros.ano === null ? {} : { ano: filtros.ano }),
    };
    if (!chaveUfs) return [{ perfil: base, filtros: f }];
    return chaveUfs.split(",").map((uf) => ({
      perfil: Object.keys(base).length ? { ...base, uf } : {},
      filtros: f,
    }));
  }, [corpoPerfil, hidratado, chaveUfs, filtros.ano, conceito]);

  const posicoes = usePosicoes(corpos);
  const pronto = posicoes.every((p) => !!p.data);
  const carregando = posicoes.some(
    (p) => p.isPending && p.fetchStatus !== "idle",
  );
  const erroPosicao =
    posicoes.find((p) => p.error && !p.error.apiFora)?.error ?? null;
  const irpf = pronto
    ? juntarCamada(
        posicoes.map((p) => p.data),
        "br_irpf",
        [],
      )
    : undefined;
  const itemBrasil = irpf?.resultados.find((i) => i.rotulo === "Brasil");
  // Um item de UF por corpo (no recorte Brasil, a UF do perfil): com outro conceito que não o RB4 a API
  // devolve o item "UF" indisponível, com o motivo; o título leva o nome da UF do recorte.
  const nomesCartoes = nomesUfs.length
    ? nomesUfs
    : perfil.uf
      ? [ufPorSigla(perfil.uf)?.nome ?? perfil.uf]
      : ["UF"];
  const itensUf: { nome: string; item: Item }[] = pronto
    ? posicoes.flatMap((p, n) => {
        const item = p.data?.camadas
          .find((c) => c.camada === "br_irpf")
          ?.resultados.find((i) => i.rotulo !== "Brasil");
        return item ? [{ nome: nomesCartoes[n] ?? item.rotulo, item }] : [];
      })
    : [];

  const ufCurva = filtros.recorte === "uf" ? ufs[0] : undefined;
  const rotuloCurva = ufCurva
    ? (ufPorSigla(ufCurva)?.nome ?? ufCurva)
    : "Brasil";
  const dist = useDistribuicao("br_irpf", {
    conceito,
    ...(filtros.ano === null ? {} : { ano: filtros.ano }),
    ...(ufCurva ? { uf: ufCurva } : {}),
    pontos: 200,
  });
  const serieDist = dist.data?.series.find((s) => s.rotulo === rotuloCurva);
  const conc = useConcentracao("br_irpf", {
    conceito,
    ...(filtros.ano === null ? {} : { ano: filtros.ano }),
  });
  const indisponivelCurva = dist.data?.indisponiveis.find(
    (s) => s.rotulo === rotuloCurva,
  );
  const itemCurva = ufCurva ? itensUf[0]?.item : itemBrasil;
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

  const semPerfil = hidratado && Object.keys(corpoPerfil).length === 0;

  // Resumo em texto: posição no Brasil e nas UFs, renda anual × mensal e o topo publicado.
  const frases: Frase[] = [];
  if (irpf && itemBrasil)
    frases.push(frasePosicao(irpf, itemBrasil, filtros.modo));
  if (irpf)
    for (const { item } of itensUf)
      frases.push(frasePosicao(irpf, item, filtros.modo));
  const serieBrasil = dist.data?.series.find((s) => s.rotulo === "Brasil");
  if (irpf && itemBrasil)
    frases.push(...resumoDeclarantes(irpf, itemBrasil, conceito, serieBrasil));
  if (irpf && itemBrasil && serieBrasil) {
    const f = fraseFalta(irpf, itemBrasil, serieBrasil, 99);
    if (f.tipo !== "indisponivel") frases.push(f);
  }

  // Zoom do topo: os limiares publicados de P99 em diante (as linhas de máximo do grupo não entram na API).
  const percentilUsuario = itemCurva?.resultado.disponivel
    ? (itemCurva.resultado.faixa?.[0] ?? itemCurva.resultado.percentil)
    : null;
  // "O que este número não mostra": renda pessoal anual (mensal × 12) e o percentil do Brasil no IRPF;
  // na cauda aberta o percentil é o piso (último limiar publicado).
  const faixasTopo = useFaixasTopoIrpf();
  const percentilBrasil = itemBrasil?.resultado.disponivel
    ? (itemBrasil.resultado.faixa?.[0] ?? itemBrasil.resultado.percentil)
    : null;
  const blocoLacunas =
    faixasTopo.data &&
    perfil.renda_pessoal_mensal !== null &&
    perfil.renda_pessoal_mensal !== undefined
      ? blocoLacunasReceita({
          rendaAnual: perfil.renda_pessoal_mensal * 12,
          faixasTopo: faixasTopo.data,
          percentilIrpf: percentilBrasil ?? null,
        })
      : null;
  const topo = serieDist?.pontos.filter((p) => p.percentil >= 99) ?? [];
  const faixaUsuario =
    percentilUsuario !== null &&
    percentilUsuario !== undefined &&
    percentilUsuario >= 99
      ? [...topo].reverse().find((p) => p.percentil <= percentilUsuario)
          ?.percentil
      : undefined;
  const itensTopo: ItemRanking[] | undefined = serieDist
    ? topo.map((p) => ({
        codigo: String(p.percentil),
        rotulo: formatarPercentil(p.percentil),
        nome: `${formatarPercentil(p.percentil)} (limiar publicado)`,
        valor: p.valor,
        destaque: p.percentil === faixaUsuario,
      }))
    : undefined;

  const estadoDist =
    estadoDoErro(dist.error) ??
    (dist.data ? (serieDist ? "pronto" : "vazio") : "carregando");
  const textoVazioDist = {
    titulo: `Sem distribuição para ${rotuloCurva} no conceito ${conceito}`,
    descricao: comoFrase(
      indisponivelCurva?.motivo ??
        dist.error?.message ??
        "a calculadora não recebeu esta distribuição",
    ),
  };
  const subtituloCurva = serieDist
    ? `${serieDist.universo} · conceito ${conceito} · ${serieDist.unidade}`
    : undefined;
  const notaFonte = serieDist ? (
    <SourcePopover fonte={fonteDe(serieDist.fonte)} />
  ) : null;

  if (semPerfil) {
    return (
      <section aria-labelledby="titulo-aba" className="grid gap-8">
        <EmptyState
          icone={<UserRound />}
          titulo="Preencha o perfil para ver a sua posição entre os declarantes"
          descricao="Preencha a sua renda pessoal mensal: a Receita compara a renda anual de cada declarante, e a calculadora a multiplica por 12."
          className="max-w-3xl items-start py-6 text-left"
        />
        <ExplicacaoConceito conceito={conceito} />
      </section>
    );
  }

  return (
    <section aria-labelledby="titulo-aba" className="grid gap-12">
      <div className="grid gap-4">
        <div className="grid max-w-3xl gap-3">
          <InlineNotice titulo="O universo são os declarantes, não a população">
            Quem entra na comparação são as pessoas que entregaram a declaração
            do IRPF, não todos os residentes. Para a posição na população, veja
            a aba Brasil.
          </InlineNotice>
          <AvisoModoAcima modo={filtros.modo} />
          {filtros.recorte !== "br" && ufs.length === 0 ? (
            <InlineNotice titulo="Escolha a UF">
              Escolha a UF no filtro “Recorte” ou preencha a UF no perfil.
            </InlineNotice>
          ) : null}
        </div>
      </div>

      <ExplicacaoConceito conceito={conceito} />

      <section aria-labelledby="titulo-posicao" className="grid gap-6">
        <h2
          id="titulo-posicao"
          className="border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl"
        >
          Sua posição entre os declarantes
        </h2>
        {erroPosicao && !pronto ? (
          <ErrorState
            titulo="Não foi possível calcular a sua posição"
            descricao={`A calculadora recusou o pedido: ${erroPosicao.message}.`}
            onTentarDeNovo={() => posicoes.forEach((p) => void p.refetch())}
          />
        ) : irpf ? (
          <div className={GRADE_2COL}>
            <CartaoCamada
              camada={irpf}
              modo={filtros.modo}
              fonteDe={fonteDe}
              titulo={`Brasil · conceito ${conceito}`}
              itemPrincipal={itemBrasil}
              mostrarOutros={false}
            />
            {itensUf.length ? (
              itensUf.map(({ nome, item }) => (
                <CartaoCamada
                  key={nome}
                  camada={irpf}
                  modo={filtros.modo}
                  fonteDe={fonteDe}
                  titulo={`${nome} · conceito ${conceito}`}
                  itemPrincipal={item}
                  mostrarOutros={false}
                />
              ))
            ) : (
              <ResultCard
                titulo="UF"
                universo={irpf.universo}
                ano={null}
                estado={{
                  tipo: "indisponivel",
                  motivo: irpf.disponivel
                    ? "Preencha UF para ver isto."
                    : comoFrase(irpf.motivo ?? "indisponível"),
                }}
              />
            )}
          </div>
        ) : (
          <div className={GRADE_2COL}>
            <ResultCard
              titulo="Brasil"
              universo=""
              ano={null}
              estado={{ tipo: "carregando" }}
            />
            <ResultCard
              titulo="UF"
              universo=""
              ano={null}
              estado={{ tipo: "carregando" }}
            />
          </div>
        )}
      </section>

      <section aria-labelledby="titulo-anual" className="grid max-w-3xl gap-3">
        <h2
          id="titulo-anual"
          className="border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl"
        >
          Renda mensal × anual
        </h2>
        <p className="text-sm text-muted-foreground">
          Você informa a renda por mês; a Receita publica a renda do ano
          inteiro. Todos os valores desta aba são anuais, em R$ do ano da
          declaração.
        </p>
        {itemBrasil?.resultado.disponivel && itemBrasil.valor_usado !== null ? (
          <dl className="grid gap-x-8 gap-y-4 border-t border-border pt-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">
                Você informou (renda pessoal)
              </dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                {perfil.renda_pessoal_mensal !== null
                  ? `${formatarValor(perfil.renda_pessoal_mensal, "BRL")} por mês`
                  : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                Comparado com os declarantes como
              </dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                {formatarValor(itemBrasil.valor_usado, itemBrasil.moeda)} por
                ano ({itemBrasil.ano})
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-muted-foreground">
                Conversões feitas pela calculadora
              </dt>
              <dd className="mt-0.5 text-sm text-foreground-soft">
                {itemBrasil.conversoes.map(comoFrase).join(" ")}
              </dd>
            </div>
          </dl>
        ) : carregando ? (
          <Skeleton
            role="status"
            aria-label="Carregando a renda anual"
            className="h-24 w-full"
          />
        ) : (
          <p className="text-sm text-foreground-soft">
            {comoFrase(
              itemBrasil?.resultado.motivo ??
                irpf?.motivo ??
                "preencha renda pessoal mensal para ver isto",
            )}
          </p>
        )}
      </section>

      {frases.length ? (
        <TextoResumo frases={frases} />
      ) : carregando ? (
        <Skeleton className="h-32 w-full max-w-prose" />
      ) : null}

      {blocoLacunas ? <BlocoLacunasReceitaView bloco={blocoLacunas} /> : null}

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
        nota={
          serieDist ? (
            <span className="flex flex-wrap items-center gap-x-2">
              Limites superiores dos centis publicados pela Receita, até P
              {formatarPercentil(serieDist.ultimo_percentil).slice(1)}.
              {notaFonte}
            </span>
          ) : undefined
        }
        className="max-w-4xl"
      />

      <RankingBars
        titulo={`${TITULO_TOPO} — ${rotuloCurva}`}
        subtitulo={
          serieDist
            ? `${serieDist.universo} · conceito ${conceito} · R$ por ano`
            : undefined
        }
        estado={
          estadoDist === "pronto"
            ? itensTopo?.length
              ? "pronto"
              : "vazio"
            : estadoDist
        }
        textoVazio={textoVazioDist}
        onTentarDeNovo={() => void dist.refetch()}
        itens={itensTopo}
        rotuloValor="Limiar (R$/ano)"
        formatar={(v) => formatarValorCompacto(v, "BRL")}
        rotuloDestaque="A sua faixa"
        nota={
          serieDist ? (
            <span className="flex flex-wrap items-center gap-x-2">
              O 1% de maior renda, aberto em décimos e centésimos de ponto. Cada
              barra é o limite superior publicado do grupo; as linhas 100, 110 e
              120 da planilha da Receita são o maior valor de cada grupo, não um
              corte, e ficam fora.
              {notaFonte}
            </span>
          ) : undefined
        }
        className="max-w-4xl"
      />

      <LorenzCurve
        titulo={TITULO_LORENZ}
        subtitulo={
          conc.data?.disponivel && conc.data.universo
            ? `${conc.data.universo} · conceito ${conceito} · % da renda declarada`
            : undefined
        }
        estado={
          conc.error
            ? (estadoDoErro(conc.error) ?? "erro")
            : !conc.data
              ? "carregando"
              : conc.data.disponivel
                ? "pronto"
                : "vazio"
        }
        textoVazio={{
          titulo: `Curva de Lorenz indisponível no conceito ${conceito}`,
          descricao: comoFrase(
            conc.data?.motivo ??
              conc.error?.message ??
              "a calculadora não recebeu a concentração",
          ),
        }}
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
        nota={
          conc.data?.disponivel ? (
            <span className="flex flex-wrap items-center gap-x-2">
              {conc.data.participacoes ? (
                <span>
                  Os 50% de menor renda ficam com{" "}
                  <span className="tabular-nums text-foreground-soft">
                    {formatarPorcentagem(
                      conc.data.participacoes.metade_inferior,
                    )}
                  </span>{" "}
                  da renda declarada; os 10% do topo, com{" "}
                  <span className="tabular-nums text-foreground-soft">
                    {formatarPorcentagem(conc.data.participacoes.top_10)}
                  </span>
                  ; o 1% do topo, com{" "}
                  <span className="tabular-nums text-foreground-soft">
                    {formatarPorcentagem(conc.data.participacoes.top_1)}
                  </span>
                  . Só entre declarantes, no conceito {conceito}.
                </span>
              ) : null}
              {conc.data.fonte ? (
                <SourcePopover fonte={fonteDe(conc.data.fonte)} />
              ) : null}
            </span>
          ) : undefined
        }
        className="max-w-4xl"
      />
    </section>
  );
}
