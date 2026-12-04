"use client";

import { Copy, FileDown, Share2 } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/overlays";
import { notificar } from "@/components/ui/toast";
import { CAMADAS } from "@/lib/abas";
import { linhasDoPerfil, montarRelatorio } from "@/lib/relatorio/conteudo";
import type { CamadaComResultados } from "@/lib/resumos";
import { cenariosSaoPadrao } from "@/lib/state/cenarios";
import { linkCompartilhado } from "@/lib/state/compartilhar";
import { perfilVazio } from "@/lib/state/perfil";
import { usePerfil, usePosicaoDoPerfil } from "@/lib/state/perfil-contexto";

/** A URL da página sem fragmento: caminho e filtros (a query string nunca tem valores do perfil). */
function urlDaPagina(): string {
  return `${window.location.origin}${window.location.pathname}${window.location.search}`;
}

function Compartilhar() {
  const { perfil, cenarios } = usePerfil();
  const [aberto, setAberto] = React.useState(false);
  const [incluir, setIncluir] = React.useState(false);
  const [base, setBase] = React.useState("");
  const campo = React.useRef<HTMLInputElement>(null);
  const idCaixa = React.useId();
  const idIncluido = React.useId();
  const semValores = perfilVazio(perfil);
  const link = base ? linkCompartilhado(base, incluir, perfil, cenarios) : "";
  const incluidos = linhasDoPerfil(perfil);

  function abrir(valor: boolean) {
    setAberto(valor);
    if (valor) {
      // a cada vez: a URL atual e a caixa desmarcada (os valores só vão quando a pessoa pede)
      setBase(urlDaPagina());
      setIncluir(false);
    }
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      notificar({
        tom: "sucesso",
        titulo: "Link copiado",
        descricao: incluir
          ? "Com os seus valores: quem abrir o link verá o seu perfil."
          : "Só a aba e os filtros, sem os seus valores.",
      });
    } catch {
      campo.current?.select();
      notificar({
        tom: "aviso",
        titulo: "Não foi possível copiar",
        descricao: "O link está selecionado no campo: copie com Ctrl+C.",
      });
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={abrir}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="max-sm:size-11 max-sm:px-0"
          aria-label="Compartilhar"
        >
          <Share2 />
          <span className="hidden sm:inline">Compartilhar</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Compartilhar esta página</DialogTitle>
          <DialogDescription>
            O link leva a aba e os filtros. Os valores do seu perfil só entram
            se você marcar a caixa abaixo.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <label
            htmlFor={`${idCaixa}-link`}
            className="text-sm font-medium text-foreground"
          >
            Link
          </label>
          <Input
            id={`${idCaixa}-link`}
            ref={campo}
            readOnly
            value={link}
            onFocus={(e) => e.currentTarget.select()}
            className="font-mono text-xs"
          />
        </div>
        <div className="grid gap-2">
          <label
            htmlFor={idCaixa}
            className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-foreground sm:min-h-8"
          >
            <input
              id={idCaixa}
              type="checkbox"
              checked={incluir}
              disabled={semValores}
              aria-describedby={idIncluido}
              onChange={(e) => setIncluir(e.target.checked)}
              className="size-4 shrink-0 accent-primary"
            />
            Incluir meus valores
          </label>
          <div
            id={idIncluido}
            className="grid gap-1.5 text-xs text-muted-foreground"
          >
            {semValores ? (
              <p>O perfil está vazio: não há valores para incluir.</p>
            ) : (
              <>
                <p>Marcando a caixa, o link leva:</p>
                <ul className="grid gap-0.5 tabular-nums text-foreground-soft">
                  {incluidos.map((l) => (
                    <li key={l.rotulo}>
                      {l.rotulo}: {l.valor}
                    </li>
                  ))}
                  {cenariosSaoPadrao(cenarios) ? null : (
                    <li>os cenários da aba Comparar</li>
                  )}
                </ul>
                <p>
                  Os valores vão depois do “#” do link: o navegador não os envia
                  a servidor nenhum, e a página os passa para o perfil e os
                  apaga da barra de endereço ao abrir. Quem tiver o link verá
                  esses valores.
                </p>
              </>
            )}
          </div>
        </div>
        <Button onClick={() => void copiar()} disabled={!link}>
          <Copy />
          {incluir ? "Copiar link com os valores" : "Copiar link"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function ExportarPdf() {
  const { perfil } = usePerfil();
  const posicao = usePosicaoDoPerfil();
  const [gerando, setGerando] = React.useState(false);

  async function exportar() {
    if (posicao.vazio || !posicao.data) {
      notificar({
        tom: "aviso",
        titulo: posicao.vazio
          ? "Preencha o perfil para gerar o relatório"
          : "A sua posição ainda está sendo calculada",
        descricao: posicao.vazio
          ? "O relatório traz a sua posição em cada camada."
          : "Tente de novo em instantes.",
      });
      return;
    }
    setGerando(true);
    try {
      // carregado só agora: o jsPDF não pesa o carregamento inicial da página
      const { baixarPdf } = await import("@/lib/relatorio/pdf");
      const camadas = [...(posicao.data.camadas as CamadaComResultados[])].sort(
        (a, b) =>
          CAMADAS.indexOf(a.camada as never) -
          CAMADAS.indexOf(b.camada as never),
      );
      baixarPdf(
        montarRelatorio(camadas, perfil, posicao.data.release, new Date()),
        "calculadora-social-relatorio.pdf",
      );
      notificar({
        tom: "sucesso",
        titulo: "Relatório gerado",
        descricao:
          "O PDF foi gerado no seu navegador, sem enviar os seus valores.",
      });
    } catch (e) {
      notificar({
        tom: "erro",
        titulo: "Não foi possível gerar o PDF",
        descricao: e instanceof Error ? e.message : undefined,
      });
    } finally {
      setGerando(false);
    }
  }

  return (
    <Button
      variant="outline"
      size="sm"
      className="max-sm:size-11 max-sm:px-0"
      aria-label="Exportar PDF"
      title={
        posicao.vazio ? "Preencha o perfil para gerar o relatório" : undefined
      }
      disabled={posicao.vazio}
      carregando={gerando}
      onClick={() => void exportar()}
    >
      <FileDown />
      <span className="hidden sm:inline">Exportar PDF</span>
    </Button>
  );
}

/** Ações da página (todas as abas): compartilhar o link e exportar o relatório em PDF. */
export function BarraAcoes() {
  return (
    <div className="flex shrink-0 items-center gap-2 py-2 lg:py-3">
      <Compartilhar />
      <ExportarPdf />
    </div>
  );
}
