import { formatarValorCompacto } from "@/lib/charts/dados";
import { formatarInteiro, formatarPorcentagem } from "@/lib/format";
import type { BlocoLacunasReceita, LinhaFaixaTopo } from "@/lib/resumos";
import { cn } from "@/lib/utils";

/** 0,107% (três casas abaixo de 1%) ou 2,5% (uma casa). */
function pct(fracao: number): string {
  const pontos = fracao * 100;
  return formatarPorcentagem(pontos, pontos < 1 ? 3 : 1);
}

function limites(l: LinhaFaixaTopo): string {
  const de = l.de === null ? "—" : formatarValorCompacto(l.de, "BRL");
  if (l.aberta || l.ate === null) return `${de} ou mais`;
  return `${de} a ${formatarValorCompacto(l.ate, "BRL")}`;
}

/**
 * "O que este número não mostra": o que a Receita publica em faixas largas para quem está no topo.
 * Parágrafos e tabela vêm prontos de `blocoLacunasReceita`; a linha da faixa do usuário é destacada.
 */
export function BlocoLacunasReceitaView({
  bloco,
  className,
}: {
  bloco: BlocoLacunasReceita;
  className?: string;
}) {
  return (
    <section
      aria-labelledby="titulo-lacunas"
      className={cn("grid max-w-3xl gap-4", className)}
    >
      <h2
        id="titulo-lacunas"
        className="border-t border-border pt-8 font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl"
      >
        {bloco.titulo}
      </h2>
      <div className="grid gap-3">
        {bloco.paragrafos.map((p) => (
          <p
            key={p}
            className="max-w-prose text-base leading-relaxed text-foreground-soft"
          >
            {p}
          </p>
        ))}
      </div>
      <table className="w-full table-fixed border-collapse text-left text-sm tabular-nums">
        <caption className="pb-2 text-left text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          As faixas mais altas publicadas pela Receita (R$ por ano)
        </caption>
        <thead>
          <tr className="border-y border-border text-xs text-muted-foreground">
            <th scope="col" className="w-[24%] py-2 pl-2 pr-2 font-medium">
              Faixa (sal. mín.)
            </th>
            <th scope="col" className="w-[34%] py-2 pr-2 font-medium">
              De–até
            </th>
            <th scope="col" className="py-2 pr-2 text-right font-medium">
              Declarantes
            </th>
            <th
              scope="col"
              className="w-[18%] py-2 pr-2 text-right font-medium"
            >
              % do total
            </th>
          </tr>
        </thead>
        <tbody>
          {bloco.tabela.map((l) => (
            <tr
              key={l.rotulo}
              aria-current={l.doUsuario ? "true" : undefined}
              data-voce={l.doUsuario ? "true" : undefined}
              className={cn(
                "border-b border-border align-top",
                l.doUsuario
                  ? "bg-accent font-semibold text-accent-foreground"
                  : "text-foreground-soft",
              )}
            >
              <th scope="row" className="py-2.5 pl-2 pr-2 font-[inherit]">
                {l.rotulo}
                {l.doUsuario ? (
                  <span className="mt-0.5 block text-xs uppercase tracking-[0.16em]">
                    Você
                  </span>
                ) : null}
              </th>
              <td className="py-2.5 pr-2">{limites(l)}</td>
              <td className="py-2.5 pr-2 text-right">
                {l.suprimido ? "ao menos " : ""}
                {formatarInteiro(l.declarantes)}
              </td>
              <td className="py-2.5 pr-2 text-right">{pct(l.participacao)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
