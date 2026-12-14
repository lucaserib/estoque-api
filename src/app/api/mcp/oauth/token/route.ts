import { NextRequest } from "next/server";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { ipDe } from "@/modules/conta/auditoria";
import { desligado, jsonSemCache, lerCampos, respostaOAuth } from "@/modules/conector/http";
import { OAuthError, conectorLigado, recursoDoConector, renovar, trocarCodigo } from "@/modules/conector/oauth";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!conectorLigado()) return desligado();
  const limite = await checkRateLimit("conector-token", ipDe(request.headers) ?? "local", 60, 60);
  if (!limite.allowed) return rateLimitResponse(limite);
  try {
    const campos = await lerCampos(request);
    if (campos.resource && campos.resource.replace(/\/+$/, "") !== recursoDoConector()) throw new OAuthError("invalid_target", "Recurso desconhecido.");
    if (!campos.client_id) throw new OAuthError("invalid_client", "Falta o client_id.");
    if (campos.grant_type === "authorization_code") {
      return jsonSemCache(await trocarCodigo({ codigo: campos.code ?? "", clienteId: campos.client_id, redirectUri: campos.redirect_uri ?? "", verificador: campos.code_verifier ?? "" }));
    }
    if (campos.grant_type === "refresh_token") {
      return jsonSemCache(await renovar({ refreshToken: campos.refresh_token ?? "", clienteId: campos.client_id }));
    }
    throw new OAuthError("unsupported_grant_type", "Só aceitamos authorization_code e refresh_token.");
  } catch (error) {
    return respostaOAuth(error, "token");
  }
}
