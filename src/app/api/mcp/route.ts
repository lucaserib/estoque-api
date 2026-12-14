import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { responderMcp } from "@/modules/conector/mcp";
import { autenticarAcesso, baseDoConector, conectorLigado, ESCOPOS_DO_CONECTOR, recursoDoConector } from "@/modules/conector/oauth";
import { desligado } from "@/modules/conector/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function naoAutorizado(comToken: boolean) {
  const partes = [`resource_metadata="${baseDoConector()}/.well-known/oauth-protected-resource"`, `scope="${ESCOPOS_DO_CONECTOR.join(" ")}"`];
  if (comToken) partes.unshift(`error="invalid_token"`);
  return NextResponse.json(
    { jsonrpc: "2.0", id: null, error: { code: -32001, message: "Conecte o Skubo de novo para continuar." } },
    { status: 401, headers: { "WWW-Authenticate": `Bearer ${partes.join(", ")}`, "Cache-Control": "no-store" } }
  );
}

function limiteEstourado(segundos: number) {
  return NextResponse.json(
    { jsonrpc: "2.0", id: null, error: { code: -32002, message: "Muitas consultas seguidas ao Skubo. Espere um pouco e tente de novo." } },
    { status: 429, headers: { "Retry-After": String(segundos) } }
  );
}

export async function POST(request: NextRequest) {
  if (!conectorLigado()) return desligado();
  const cabecalho = request.headers.get("authorization") ?? "";
  const token = /^Bearer\s+(.+)$/i.exec(cabecalho)?.[1]?.trim() ?? "";
  const sessao = token ? await autenticarAcesso(token, recursoDoConector()) : null;
  if (!sessao) return naoAutorizado(Boolean(token));

  const [porMinuto, porDia] = await Promise.all([
    checkRateLimit("conector-minuto", sessao.conexao.id, 60, 60),
    checkRateLimit("conector-dia", sessao.conexao.id, 1000, 86_400),
  ]);
  if (!porMinuto.allowed) return limiteEstourado(60);
  if (!porDia.allowed) return limiteEstourado(3600);

  const corpo = await request.json().catch(() => undefined);
  if (corpo === undefined) return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON inválido." } }, { status: 400 });
  if (Array.isArray(corpo)) return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Lotes não são aceitos." } }, { status: 400 });

  try {
    const resposta = await responderMcp(corpo, sessao);
    if (resposta === null) return new NextResponse(null, { status: 202 });
    return NextResponse.json(resposta, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[CONECTOR] mcp", { conta: sessao.usuario.contaId, erro: error instanceof Error ? error.name : "desconhecido" });
    const id = corpo && typeof corpo === "object" && "id" in corpo ? (corpo as { id: string | number | null }).id : null;
    return NextResponse.json({ jsonrpc: "2.0", id, error: { code: -32603, message: "Falha interna no Skubo." } }, { status: 500 });
  }
}

function semGet() {
  return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
}

export const GET = semGet;
export const DELETE = semGet;
