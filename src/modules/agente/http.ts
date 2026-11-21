import { NextResponse } from "next/server";
import { ZodError } from "zod";
import type { UserRole } from "@prisma/client";
import { permissaoErrorResponse } from "@/lib/permissoes";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { respostaErroCadastro } from "@/modules/cadastro/contexto";
import { agenteDesligadoPorAmbiente, obterConfiguracaoAgente } from "./configuracao";
import { ErroAgente } from "./sessao";
import { TranscricaoError } from "./transcricao";
import type { ContextoAgente } from "./tipos";

export const LIMITE_POR_USUARIO = 60;
export const JANELA_LIMITE_SEGUNDOS = 600;
const STATUS_DA_TRANSCRICAO: Record<string, number> = { AUDIO_DESLIGADO: 404, SEM_PROVEDOR: 503 };

export function contextoDoAgente(user: { id: string; contaId: string; role: UserRole }): ContextoAgente {
  return { contaId: user.contaId, userId: user.id, papel: user.role };
}

export async function exigirAgenteLigado(): Promise<void> {
  const configuracao = await obterConfiguracaoAgente();
  if (!configuracao.ligado || agenteDesligadoPorAmbiente()) {
    throw new ErroAgente("O Kubo está desligado no momento.", 503, "DESLIGADO");
  }
}

export async function limitarAgente(userId: string): Promise<NextResponse | null> {
  const limite = await checkRateLimit("agente", userId, LIMITE_POR_USUARIO, JANELA_LIMITE_SEGUNDOS);
  return limite.allowed ? null : rateLimitResponse(limite);
}

export function respostaErroAgente(error: unknown, contexto: string): NextResponse {
  const acesso = permissaoErrorResponse(error);
  if (acesso) return acesso;
  const cadastro = respostaErroCadastro(error);
  if (cadastro) return cadastro;
  if (error instanceof ErroAgente) return NextResponse.json({ error: error.message, codigo: error.codigo }, { status: error.status });
  if (error instanceof TranscricaoError) {
    return NextResponse.json({ error: error.message, codigo: error.codigo }, { status: STATUS_DA_TRANSCRICAO[error.codigo] ?? 400 });
  }
  if (error instanceof ZodError) return NextResponse.json({ error: "Dados inválidos.", detalhes: error.issues.slice(0, 5) }, { status: 400 });
  console.error(`[AGENTE] ${contexto}:`, error);
  return NextResponse.json({ error: "Não consegui fazer isso agora. Tente de novo." }, { status: 500 });
}
