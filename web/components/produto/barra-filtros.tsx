"use client";

import { SlidersHorizontal } from "lucide-react";
import { useQueryStates } from "nuqs";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { CAMPO } from "@/components/ui/estilos";
import {
  DialogTitle,
  Sheet,
  SheetContent,
  SheetTrigger,
} from "@/components/ui/overlays";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { parsersDaAba, type Aba, type FiltroDaBarra } from "@/lib/abas";
import { useMetadados } from "@/lib/api/hooks";
import { UFS_POR_NOME } from "@/lib/data/ufs";
import {
  CONCEITOS_IR,
  FAIXAS_PNADC,
  FAIXAS_SCF,
  FILTROS_PADRAO,
  MAX_UFS_COMPARADAS,
  OPCOES_URL,
  PARSERS_FILTROS,
  type Escala,
  type Filtros,
  type ModoExibicao,
  type MoedaFiltro,
  type Recorte,
  rotuloFaixa,
  type UnidadeRenda,
} from "@/lib/state/filtros";
import { usePerfil } from "@/lib/state/perfil-contexto";
import { CONSULTA_DESKTOP, useMedia } from "@/lib/use-media";
import { cn } from "@/lib/utils";

const ROTULOS: Record<FiltroDaBarra, string> = {
  ano: "Ano",
  recorte: "Recorte",
  unidade: "Unidade de renda",
  conceito: "Conceito de renda (IR)",
  faixa: "Faixa etária",
  sexo: "Sexo",
  moeda: "Moeda",
  escala: "Escala",
  modo: "Exibir como",
};

type SetFiltros = ReturnType<typeof useQueryStates<typeof PARSERS_FILTROS>>[1];

const SELECT = cn(CAMPO, "h-11 w-auto min-w-0 py-0 pl-3 pr-8 text-sm sm:h-8");

function Rotulo({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <span
      id={id}
      className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground"
    >
      {children}
    </span>
  );
}

/**
 * Anos com dados nas camadas da aba, do mais recente ao mais antigo, os que são projeção e o ano que a
 * API usa sem filtro (o último observado), tudo de /metadados/camadas.
 */
function useAnosDaAba(aba: Aba) {
  const meta = useMetadados("camadas");
  const { anos, projecao, padrao } = React.useMemo(() => {
    const ids: readonly string[] = aba.anosDe ?? aba.camadas;
    const camadas = (meta.data ?? []).filter((c) => ids.includes(c.id));
    const padroes = camadas
      .map((c) => c.ano_padrao)
      .filter((a): a is number => a !== null);
    return {
      anos: [...new Set(camadas.flatMap((c) => c.anos))].sort((a, b) => b - a),
      projecao: new Set(camadas.flatMap((c) => c.anos_projecao)),
      padrao: padroes.length ? Math.max(...padroes) : null,
    };
  }, [meta.data, aba.camadas, aba.anosDe]);
  return {
    anos,
    projecao,
    padrao,
    carregando: meta.isPending,
    erro: meta.isError,
  };
}

/** As faixas etárias que a barra oferece e que a API lista para a camada (`recortes`). */
function useFaixasDaAba(aba: Aba): readonly string[] {
  const meta = useMetadados("camadas");
  const scf = aba.slug === "patrimonio";
  const daApi = meta.data?.find(
    (c) => c.id === (scf ? "eua_patrimonio" : "br_condicional"),
  )?.recortes.faixas_etarias;
  const conhecidas: readonly string[] = scf ? FAIXAS_SCF : FAIXAS_PNADC;
  return daApi ? conhecidas.filter((f) => daApi.includes(f)) : conhecidas;
}

function ControleFiltro({
  filtro,
  aba,
  filtros,
  setFiltros,
  empilhado,
}: {
  filtro: FiltroDaBarra;
  aba: Aba;
  filtros: Filtros;
  setFiltros: SetFiltros;
  empilhado: boolean;
}) {
  const id = React.useId();
  const { perfil } = usePerfil();
  const { anos, projecao, padrao, carregando, erro } = useAnosDaAba(aba);
  const faixas = useFaixasDaAba(aba);
  const anoPadrao = padrao ?? anos[0];
  const tamanho = empilhado ? "md" : "sm";
  const largura = empilhado ? "w-full" : undefined;

  let controle: React.ReactNode;
  switch (filtro) {
    case "ano":
      controle = carregando ? (
        <Skeleton
          role="status"
          className="h-11 w-36 sm:h-9"
          aria-label="Carregando os anos"
        />
      ) : (
        <select
          aria-labelledby={id}
          disabled={erro || anos.length === 0}
          value={
            filtros.ano !== null &&
            filtros.ano !== anoPadrao &&
            anos.includes(filtros.ano)
              ? String(filtros.ano)
              : ""
          }
          onChange={(e) =>
            void setFiltros({
              ano: e.target.value ? Number(e.target.value) : null,
            })
          }
          className={cn(SELECT, empilhado && "w-full")}
        >
          <option value="">
            {anoPadrao
              ? `${aba.rotuloAnoPadrao ?? "Mais recente"} (${anoPadrao})`
              : (aba.rotuloAnoPadrao ?? "Mais recente")}
          </option>
          {anos
            .filter((a) => a !== anoPadrao)
            .map((a) => (
              <option key={a} value={a}>
                {projecao.has(a) ? `${a} (projeção)` : a}
              </option>
            ))}
        </select>
      );
      break;
    case "recorte":
      controle = (
        <div
          className={cn(
            "flex flex-wrap items-center gap-2",
            empilhado && "grid",
          )}
        >
          <SegmentedControl<Recorte>
            rotulo={ROTULOS.recorte}
            tamanho={tamanho}
            className={largura}
            valor={filtros.recorte}
            onValorChange={(v) => void setFiltros({ recorte: v })}
            opcoes={[
              { valor: "br", rotulo: "Brasil" },
              { valor: "uf", rotulo: "UF" },
              { valor: "comparar", rotulo: "Comparar UFs" },
            ]}
          />
          {filtros.recorte === "uf" ? (
            <select
              aria-label="UF do recorte"
              value={filtros.uf ?? perfil.uf ?? ""}
              onChange={(e) => void setFiltros({ uf: e.target.value || null })}
              className={cn(SELECT, empilhado && "w-full")}
            >
              <option value="">Escolha a UF</option>
              {UFS_POR_NOME.map((u) => (
                <option key={u.sigla} value={u.sigla}>
                  {u.nome}
                </option>
              ))}
            </select>
          ) : null}
          {filtros.recorte === "comparar" ? (
            <EscolhaUfs
              filtros={filtros}
              setFiltros={setFiltros}
              empilhado={empilhado}
            />
          ) : null}
        </div>
      );
      break;
    case "unidade":
      controle = (
        <SegmentedControl<UnidadeRenda>
          rotulo={ROTULOS.unidade}
          tamanho={tamanho}
          className={largura}
          valor={filtros.unidade}
          onValorChange={(v) => void setFiltros({ unidade: v })}
          opcoes={[
            { valor: "per-capita", rotulo: "Per capita" },
            { valor: "domiciliar", rotulo: "Domiciliar" },
            { valor: "pessoal", rotulo: "Pessoal" },
          ]}
        />
      );
      break;
    case "conceito":
      controle = (
        <select
          aria-labelledby={id}
          value={filtros.conceito}
          onChange={(e) =>
            void setFiltros({ conceito: e.target.value as Filtros["conceito"] })
          }
          className={cn(SELECT, empilhado && "w-full")}
        >
          {CONCEITOS_IR.map((c) => (
            <option key={c} value={c}>
              {c === "RB4" ? "RB4 (padrão)" : c}
            </option>
          ))}
        </select>
      );
      break;
    case "faixa":
      controle = (
        <select
          aria-labelledby={id}
          value={filtros.faixa ?? ""}
          onChange={(e) => void setFiltros({ faixa: e.target.value || null })}
          className={cn(SELECT, empilhado && "w-full")}
        >
          <option value="">A da sua idade</option>
          {faixas.map((f) => (
            <option key={f} value={f}>
              {rotuloFaixa(f)}
            </option>
          ))}
        </select>
      );
      break;
    case "sexo":
      controle = (
        <SegmentedControl
          rotulo={ROTULOS.sexo}
          tamanho={tamanho}
          className={largura}
          valor={filtros.sexo ?? "todos"}
          onValorChange={(v) =>
            void setFiltros({
              sexo: v === "todos" ? null : (v as Filtros["sexo"]),
            })
          }
          opcoes={[
            // Sem escolha, vale o sexo do perfil; "Ambos" é a célula publicada com homens e mulheres.
            { valor: "todos", rotulo: "O do perfil" },
            { valor: "feminino", rotulo: "Feminino" },
            { valor: "masculino", rotulo: "Masculino" },
            { valor: "total", rotulo: "Ambos" },
          ]}
        />
      );
      break;
    case "moeda":
      controle = (
        <SegmentedControl<MoedaFiltro>
          rotulo={ROTULOS.moeda}
          tamanho={tamanho}
          className={largura}
          valor={filtros.moeda}
          onValorChange={(v) => void setFiltros({ moeda: v })}
          opcoes={[
            { valor: "usd-ppc", rotulo: "PPC" },
            { valor: "usd-cambio", rotulo: "Câmbio" },
          ]}
        />
      );
      break;
    case "escala":
      controle = (
        <SegmentedControl<Escala>
          rotulo={ROTULOS.escala}
          tamanho={tamanho}
          className={largura}
          valor={filtros.escala}
          onValorChange={(v) => void setFiltros({ escala: v })}
          opcoes={[
            { valor: "linear", rotulo: "Linear" },
            { valor: "log", rotulo: "Log" },
          ]}
        />
      );
      break;
    case "modo":
      controle = (
        <SegmentedControl<ModoExibicao>
          rotulo={ROTULOS.modo}
          tamanho={tamanho}
          className={largura}
          valor={filtros.modo}
          onValorChange={(v) => void setFiltros({ modo: v })}
          opcoes={[
            { valor: "percentil", rotulo: "Percentil" },
            { valor: "acima", rotulo: "Acima de N" },
            { valor: "cem", rotulo: "Se fossem 100" },
          ]}
        />
      );
      break;
  }

  // Na aba Patrimônio a faixa etária é a do SCF (EUA): idade de quem chefia a família.
  const rotulo =
    filtro === "faixa" && aba.slug === "patrimonio"
      ? "Faixa etária (EUA)"
      : ROTULOS[filtro];
  return (
    <div className="grid min-w-0 content-start gap-1">
      <Rotulo id={id}>{rotulo}</Rotulo>
      {controle}
    </div>
  );
}

/** Até 3 UFs para comparar: uma lista de escolha por posição, sem repetir UF. */
function EscolhaUfs({
  filtros,
  setFiltros,
  empilhado,
}: {
  filtros: Filtros;
  setFiltros: SetFiltros;
  empilhado: boolean;
}) {
  const posicoes = Array.from(
    { length: MAX_UFS_COMPARADAS },
    (_, i) => filtros.ufs[i] ?? "",
  );
  return (
    <div className={cn("flex flex-wrap gap-2", empilhado && "grid")}>
      {posicoes.map((sigla, i) => (
        <select
          key={i}
          aria-label={`UF ${i + 1} da comparação`}
          value={sigla}
          onChange={(e) => {
            const nova = [...posicoes];
            nova[i] = e.target.value;
            void setFiltros({ ufs: [...new Set(nova.filter(Boolean))] });
          }}
          className={cn(SELECT, empilhado && "w-full")}
        >
          <option value="">{i === 0 ? "Escolha a UF" : "Mais uma UF"}</option>
          {UFS_POR_NOME.filter(
            (u) => u.sigla === sigla || !filtros.ufs.includes(u.sigla),
          ).map((u) => (
            <option key={u.sigla} value={u.sigla}>
              {u.nome}
            </option>
          ))}
        </select>
      ))}
    </div>
  );
}

/** Quantos filtros da aba estão fora do padrão (para o botão "Filtros" do celular). */
function alterados(aba: Aba, filtros: Filtros): number {
  const padrao = {
    ...FILTROS_PADRAO,
    escala: aba.escalaPadrao ?? FILTROS_PADRAO.escala,
  };
  return aba.filtros.filter((f) => filtros[f] !== padrao[f]).length;
}

/**
 * Barra de filtros no topo do conteúdo: só os filtros que a aba usa, todos na URL. No desktop, os
 * controles ficam à vista; no celular, um botão abre um sheet com os mesmos controles empilhados.
 */
export function BarraFiltros({ aba }: { aba: Aba }) {
  const [filtros, setFiltros] = useQueryStates(parsersDaAba(aba), OPCOES_URL);
  const desktop = useMedia(CONSULTA_DESKTOP);
  if (aba.filtros.length === 0) return null;
  if (desktop === null)
    return <Skeleton className="my-3 h-11 w-full max-w-md sm:h-9" />;

  if (desktop) {
    return (
      <div
        role="group"
        aria-label="Filtros da aba"
        className="flex flex-wrap items-end gap-x-6 gap-y-3 py-3"
      >
        {aba.filtros.map((f) => (
          <ControleFiltro
            key={f}
            filtro={f}
            aba={aba}
            filtros={filtros}
            setFiltros={setFiltros}
            empilhado={false}
          />
        ))}
      </div>
    );
  }

  const n = alterados(aba, filtros);
  return (
    <div className="flex items-center gap-3 py-2">
      <Sheet>
        <SheetTrigger asChild>
          <Button variant="outline" size="sm">
            <SlidersHorizontal aria-hidden="true" />
            Filtros
            {n > 0 ? (
              <span className="tabular-nums text-muted-foreground">· {n}</span>
            ) : null}
          </Button>
        </SheetTrigger>
        <SheetContent aria-describedby={undefined}>
          <DialogTitle className="text-base font-semibold">
            Filtros — {aba.titulo}
          </DialogTitle>
          <div className="grid gap-5">
            {aba.filtros.map((f) => (
              <ControleFiltro
                key={f}
                filtro={f}
                aba={aba}
                filtros={filtros}
                setFiltros={setFiltros}
                empilhado
              />
            ))}
          </div>
        </SheetContent>
      </Sheet>
      <p className="min-w-0 truncate text-xs text-muted-foreground">
        {n > 0
          ? `${n} ${n === 1 ? "filtro alterado" : "filtros alterados"}`
          : "Filtros no padrão"}
      </p>
    </div>
  );
}
