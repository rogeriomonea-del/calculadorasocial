/**
 * Classes compartilhadas pelos componentes de components/ui.
 *
 * As variantes `estado-hover`, `estado-foco` e `estado-ativo` (tailwind.config.ts) valem tanto
 * para o estado real quanto para `data-forcar="hover|foco|ativo"`, que a página /_design usa
 * para mostrar os estados lado a lado.
 */

/** Anel de foco: 2 px em `ring`, recuo de 2 px na cor do fundo. */
export const ANEL_FOCO =
  "outline-none estado-foco:ring-2 estado-foco:ring-ring estado-foco:ring-offset-2 estado-foco:ring-offset-background";

/** Anel de foco sem recuo, para campos (a borda já separa do fundo). */
export const ANEL_FOCO_CAMPO =
  "outline-none estado-foco:border-ring estado-foco:ring-1 estado-foco:ring-ring";

/** Campo de formulário: borda `input` (3:1), fundo da página, números tabulares. */
export const CAMPO = [
  "w-full rounded-md border border-input bg-background text-sm text-foreground tabular-nums",
  "transition-colors placeholder:text-muted-foreground",
  "aria-[invalid=true]:border-destructive",
  "disabled:cursor-not-allowed disabled:opacity-50",
  ANEL_FOCO_CAMPO,
].join(" ");

/** Altura de controle: 44 px no celular (alvo de toque), compacta a partir de `sm`. */
export const ALTURA_CONTROLE = "h-11 sm:h-9";

/** Painel flutuante (popover, menu, tooltip grande). */
export const PAINEL_FLUTUANTE =
  "border-0 bg-surface-raised text-foreground-soft shadow-overlay";

export type EstadoForcado = "hover" | "foco" | "ativo";
