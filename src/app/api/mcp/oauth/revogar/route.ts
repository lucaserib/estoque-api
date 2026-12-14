import { NextRequest } from "next/server";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { ipDe } from "@/modules/conta/auditoria";
import { desligado, jsonSemCache, lerCampos, respostaOAuth } from "@/modules/conector/http";
import { conectorLigado, revogarPorToken } from "@/modules/conector/oauth";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!conectorLigado()) return desligado();
  const limite = await checkRateLimit("conector-revogar", ipDe(request.headers) ?? "local", 60, 60);
  if (!limite.allowed) return rateLimitResponse(limite);
  try {
    const campos = await lerCampos(request);
    await revogarPorToken(campos.token ?? "", campos.client_id || null);
    return jsonSemCache({});
  } catch (error) {
    return respostaOAuth(error, "revogar");
  }
}
