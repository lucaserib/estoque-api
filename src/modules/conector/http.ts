import { NextResponse } from "next/server";
import { OAuthError } from "./oauth";

const SEM_CACHE = { "Cache-Control": "no-store", Pragma: "no-cache" };

export function jsonSemCache(corpo: unknown, status = 200, extra: Record<string, string> = {}) {
  return NextResponse.json(corpo, { status, headers: { ...SEM_CACHE, ...extra } });
}

export function respostaOAuth(error: unknown, contexto: string) {
  if (error instanceof OAuthError) return jsonSemCache({ error: error.erro, error_description: error.message }, error.erro === "invalid_client" ? 401 : error.status);
  console.error(`[CONECTOR] ${contexto}`, { erro: error instanceof Error ? error.name : "desconhecido" });
  return jsonSemCache({ error: "server_error", error_description: "Falha interna." }, 500);
}

export function desligado() {
  return NextResponse.json({ error: "not_found" }, { status: 404 });
}

export async function lerCampos(request: Request): Promise<Record<string, string>> {
  const tipo = request.headers.get("content-type") ?? "";
  if (tipo.includes("application/json")) {
    const corpo = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(corpo).filter(([, v]) => typeof v === "string")) as Record<string, string>;
  }
  const texto = await request.text().catch(() => "");
  return Object.fromEntries(new URLSearchParams(texto));
}
