import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { permissaoErrorResponse } from "@/lib/permissoes";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { obterAcessoEquipe } from "@/modules/equipeIa/acesso";
import { desligado, jsonSemCache } from "@/modules/conector/http";
import { OAuthError, baseDoConector, conectorLigado, criarCodigo, recursoDoConector, validarPedidoDeAutorizacao } from "@/modules/conector/oauth";

export const dynamic = "force-dynamic";

const pedidoSchema = z.object({
  client_id: z.string().max(100).default(""),
  redirect_uri: z.string().max(2000).default(""),
  response_type: z.string().max(40).default(""),
  code_challenge: z.string().max(200).default(""),
  code_challenge_method: z.string().max(20).default(""),
  scope: z.string().max(200).nullable().default(null),
  state: z.string().max(1000).nullable().default(null),
  resource: z.string().max(2000).nullable().default(null),
});

const decisaoSchema = pedidoSchema.extend({ decisao: z.enum(["permitir", "negar"]) });

const TEXTO_DO_ESCOPO: Record<string, string> = {
  "loja:ler": "Ler vendas, margem, estoque, reposição, anúncios e tarefas da loja, com o seu papel no Skubo.",
  "equipe:propor": "Deixar sugestões em Aprovações. Nada é feito no Mercado Livre sem uma pessoa da loja.",
};

function lerPedido(origem: Record<string, unknown>) {
  return pedidoSchema.parse(origem);
}

async function validar(pedido: z.infer<typeof pedidoSchema>) {
  return validarPedidoDeAutorizacao({
    clientId: pedido.client_id,
    redirectUri: pedido.redirect_uri,
    responseType: pedido.response_type,
    desafio: pedido.code_challenge,
    metodo: pedido.code_challenge_method,
    escopo: pedido.scope,
    recurso: pedido.resource,
  });
}

function erroDoPedido(error: unknown) {
  if (error instanceof OAuthError) return jsonSemCache({ error: error.message, codigo: error.erro }, 400);
  const acesso = permissaoErrorResponse(error);
  if (acesso) return acesso;
  if (error instanceof z.ZodError) return jsonSemCache({ error: "Pedido de autorização incompleto.", codigo: "invalid_request" }, 400);
  console.error("[CONECTOR] autorizar", { erro: error instanceof Error ? error.name : "desconhecido" });
  return jsonSemCache({ error: "Não consegui abrir a autorização agora.", codigo: "server_error" }, 500);
}

function mesmaOrigem(request: NextRequest): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origem = request.headers.get("origin");
  if (!origem) return true;
  try {
    return new URL(origem).host === request.headers.get("host");
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {
  if (!conectorLigado()) return desligado();
  try {
    const usuario = await verifyUserAtivo(request);
    const pedido = lerPedido(Object.fromEntries(request.nextUrl.searchParams));
    const { cliente, escopos } = await validar(pedido);
    const equipe = escopos.includes("equipe:propor") ? (await obterAcessoEquipe(usuario.contaId)).disponivel : false;
    return jsonSemCache({
      cliente: cliente.nome,
      destino: new URL(pedido.redirect_uri).host,
      pessoa: usuario.email,
      escopos: escopos.map((id) => ({ id, texto: TEXTO_DO_ESCOPO[id], vale: id !== "equipe:propor" || equipe })),
    });
  } catch (error) {
    return erroDoPedido(error);
  }
}

export async function POST(request: NextRequest) {
  if (!conectorLigado()) return desligado();
  if (!mesmaOrigem(request) || !(request.headers.get("content-type") ?? "").includes("application/json")) {
    return jsonSemCache({ error: "Pedido recusado.", codigo: "access_denied" }, 403);
  }
  try {
    const usuario = await verifyUserAtivo(request);
    const limite = await checkRateLimit("conector-autorizar", usuario.id, 20, 3600);
    if (!limite.allowed) return rateLimitResponse(limite);
    const corpo = decisaoSchema.parse(await request.json().catch(() => ({})));
    const { cliente, escopos } = await validar(corpo);
    const volta = new URL(corpo.redirect_uri);
    if (corpo.state) volta.searchParams.set("state", corpo.state);
    volta.searchParams.set("iss", baseDoConector());
    if (corpo.decisao === "negar") {
      volta.searchParams.set("error", "access_denied");
      return jsonSemCache({ redirect: volta.toString() });
    }
    const codigo = await criarCodigo({ clienteId: cliente.id, userId: usuario.id, contaId: usuario.contaId, escopos, desafio: corpo.code_challenge, redirectUri: corpo.redirect_uri, recurso: recursoDoConector() });
    volta.searchParams.set("code", codigo);
    return jsonSemCache({ redirect: volta.toString() });
  } catch (error) {
    return erroDoPedido(error);
  }
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: { Allow: "GET, POST" } });
}
