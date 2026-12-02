import { NextResponse, type NextRequest } from "next/server";

import { destinoDaApi } from "@/lib/api/proxy";

/**
 * Rewrite de /api/v1/* para API_URL. Fica no middleware (e não em `rewrites()` do next.config) porque
 * o `next start` lê os rewrites do manifesto gerado no build: aqui a variável é lida em tempo de
 * execução, e o mesmo build serve qualquer API. Nada é logado: nem a query, nem o corpo.
 */
export function middleware(req: NextRequest) {
  const destino = destinoDaApi(req.nextUrl.pathname, req.nextUrl.search, process.env.API_URL);
  return destino ? NextResponse.rewrite(destino) : NextResponse.next();
}

export const config = { matcher: ["/api/v1/:caminho*"] };
