/**
 * Preferência de tema: "sistema" (padrão), "claro" ou "escuro". Salva em localStorage; "sistema"
 * é a ausência de escolha e deixa `data-tema` fora do <html> (vale prefers-color-scheme).
 * `SCRIPT_TEMA` roda no <head>, antes da primeira pintura, e repete esta lógica em ES5 puro.
 */
import { tokenCor } from "@/lib/design/tokens";

export type Preferencia = "sistema" | "claro" | "escuro";
export const PREFERENCIAS: readonly Preferencia[] = ["sistema", "claro", "escuro"];
export const CHAVE_TEMA = "calculadora-social:tema:v1";

export function lerPreferencia(): Preferencia {
  try {
    const v = window.localStorage.getItem(CHAVE_TEMA);
    return v === "claro" || v === "escuro" ? v : "sistema";
  } catch {
    return "sistema";
  }
}

const COR_BARRA = { claro: tokenCor("background").claro, escuro: tokenCor("background").escuro } as const;

/** Aplica no <html> (e na cor da barra do navegador) e guarda a escolha. */
export function aplicarPreferencia(p: Preferencia): void {
  const raiz = document.documentElement;
  if (p === "sistema") raiz.removeAttribute("data-tema");
  else raiz.setAttribute("data-tema", p);
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    const original = (m.dataset.original ??= m.content);
    m.content = p === "sistema" ? original : COR_BARRA[p];
  });
  try {
    if (p === "sistema") window.localStorage.removeItem(CHAVE_TEMA);
    else window.localStorage.setItem(CHAVE_TEMA, p);
  } catch {
    /* armazenamento bloqueado: a escolha vale só nesta página */
  }
}

/** Script inline do <head>: lê a escolha salva e a aplica antes da pintura. */
export const SCRIPT_TEMA = `(function(){try{var t=localStorage.getItem(${JSON.stringify(CHAVE_TEMA)});if(t==="claro"||t==="escuro"){var d=document.documentElement;d.setAttribute("data-tema",t);var c=${JSON.stringify(COR_BARRA)};var m=document.querySelectorAll('meta[name="theme-color"]');for(var i=0;i<m.length;i++){m[i].dataset.original=m[i].content;m[i].content=c[t];}}}catch(e){}})();`;
