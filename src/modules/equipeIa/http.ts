import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { verifyUserAtivo, type VerifiedUserAtivo } from "@/helpers/verifyUserAtivo";
import { exigirPermissao, exigirVisualizacao, permissaoErrorResponse, podeVer, type AcaoPermissao } from "@/lib/permissoes";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { AprendizadoRecusadoError } from "./aprendizados";
import { PlanoNaoIncluiError } from "./agentesDoPlano";
import { NivelNaoLiberadoError } from "./configuracao";
import { PropostaNaoEncontradaError } from "./decisoes";
import { LimiteDeVazaoError } from "./vazao";

export interface UsuarioDaEquipe extends VerifiedUserAtivo {
  podeVerCusto: boolean;
}

export async function usuarioDaEquipe(request: NextRequest, acao: AcaoPermissao, modo: "ver" | "editar" = "ver"): Promise<UsuarioDaEquipe> {
  const usuario = await verifyUserAtivo(request);
  if (modo === "ver") exigirVisualizacao(usuario.role, acao);
  else exigirPermissao(usuario.role, acao);
  return { ...usuario, podeVerCusto: podeVer(usuario.role, "VER_CUSTO") };
}

export async function limitarEquipe(usuarioId: string, nome: string, requisicoes = 30, janelaSegundos = 600): Promise<NextResponse | null> {
  const limite = await checkRateLimit(`equipe-ia-${nome}`, usuarioId, requisicoes, janelaSegundos);
  return limite.allowed ? null : rateLimitResponse(limite);
}

export function respostaErroEquipe(error: unknown, contexto: string): NextResponse {
  const acesso = permissaoErrorResponse(error);
  if (acesso) return acesso;
  if (error instanceof ZodError) {
    return NextResponse.json({ error: error.issues[0]?.message ?? "Pedido inválido.", codigo: "INVALIDO" }, { status: 400 });
  }
  if (error instanceof PropostaNaoEncontradaError) return NextResponse.json({ error: error.message, codigo: error.code }, { status: 404 });
  if (error instanceof PlanoNaoIncluiError) return NextResponse.json({ error: error.message, codigo: error.code }, { status: 402 });
  if (error instanceof NivelNaoLiberadoError) return NextResponse.json({ error: error.message, codigo: error.code }, { status: 409 });
  if (error instanceof LimiteDeVazaoError) {
    const segundos = Math.max(1, Math.ceil(error.esperaMs / 1000));
    return NextResponse.json(
      { error: `O Mercado Livre pediu um tempo. Tente de novo em ${segundos} s.`, codigo: "VAZAO" },
      { status: 429, headers: { "Retry-After": String(segundos) } }
    );
  }
  if (error instanceof AprendizadoRecusadoError) return NextResponse.json({ error: error.message, codigo: error.code }, { status: 422 });
  console.error(`[EQUIPE_IA] Falha em ${contexto}`, { erro: error instanceof Error ? error.name : "desconhecido", mensagem: error instanceof Error ? error.message.slice(0, 200) : null });
  return NextResponse.json({ error: "Não deu certo agora. Tente de novo em instantes.", codigo: "ERRO_INTERNO" }, { status: 500 });
}
