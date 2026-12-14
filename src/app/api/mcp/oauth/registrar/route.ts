import { NextRequest } from "next/server";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { ipDe } from "@/modules/conta/auditoria";
import { desligado, jsonSemCache, respostaOAuth } from "@/modules/conector/http";
import { conectorLigado, registrarCliente } from "@/modules/conector/oauth";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!conectorLigado()) return desligado();
  const limite = await checkRateLimit("conector-registrar", ipDe(request.headers) ?? "local", 20, 3600);
  if (!limite.allowed) return rateLimitResponse(limite);
  try {
    const corpo = (await request.json().catch(() => ({}))) as { client_name?: unknown; redirect_uris?: unknown };
    const cliente = await registrarCliente({ nome: typeof corpo.client_name === "string" ? corpo.client_name : null, redirectUris: corpo.redirect_uris });
    return jsonSemCache(
      {
        client_id: cliente.clientId,
        client_id_issued_at: Math.floor(Date.now() / 1000),
        client_name: cliente.nome,
        redirect_uris: cliente.redirectUris,
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      },
      201
    );
  } catch (error) {
    return respostaOAuth(error, "registrar");
  }
}
