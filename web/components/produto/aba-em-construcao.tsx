import { Construction } from "lucide-react";

import { EmptyState } from "@/components/ui/feedback";
import { abaPorSlug } from "@/lib/abas";

import { ListaCamadas } from "./status-camadas";

/** Aba ainda não construída: o que ela vai mostrar e, já agora, em quais camadas o perfil tem resultado. */
export function AbaEmConstrucao({ slug }: { slug: string }) {
  const aba = abaPorSlug(slug);
  return (
    <section aria-labelledby="titulo-aba" className="max-w-3xl">
      <h1 id="titulo-aba" className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
        {aba.titulo}
      </h1>
      <p className="mt-2 max-w-prose text-base leading-relaxed text-foreground-soft">{aba.resumo}</p>
      <EmptyState
        icone={<Construction />}
        titulo="Em construção"
        descricao="Esta aba chega num dos próximos lotes. O perfil que você preencher já vale para ela."
        className="py-6"
      />
      {aba.camadas.length ? (
        <>
          <h2 className="mb-4 mt-2 text-sm font-semibold text-foreground">Camadas de dados desta aba</h2>
          <ListaCamadas camadas={aba.camadas} />
        </>
      ) : null}
    </section>
  );
}
