import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { permissaoErrorResponse } from "@/lib/permissoes";
import { contextoDoUsuario, exigirEdicao } from "@/modules/operacao/contexto";
import { respostaErroOperacao } from "@/modules/operacao/erros";
import { agendarEnvio, cancelarEnvio, despacharEnvio, detalharEnvio, reabrirEnvio, type AlertaDoEnvio } from "@/modules/reposicao/envios";

const acaoSchema = z.discriminatedUnion("acao", [
  z.object({ acao: z.literal("agendar"), dataAgendada: z.string().trim().max(10), numeroEnvioMl: z.string().trim().max(40).nullable().optional() }),
  z.object({ acao: z.literal("despachar"), dataDespacho: z.string().trim().max(10) }),
  z.object({ acao: z.literal("cancelar") }),
  z.object({ acao: z.literal("reabrir") }),
]);

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const contexto = contextoDoUsuario(await verifyUserAtivo(request));
    const { id } = await params;
    return NextResponse.json({ envio: await detalharEnvio(contexto.contaId, id), podeAgir: contexto.podeEditar });
  } catch (error) {
    return permissaoErrorResponse(error) ?? respostaErroOperacao(error, "envio ao Full");
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const contexto = contextoDoUsuario(await verifyUserAtivo(request));
    exigirEdicao(contexto);
    const { id } = await params;
    const dados = acaoSchema.parse(await request.json());
    const autor = { id: contexto.userId, nome: contexto.nome };
    let alerta: AlertaDoEnvio | null = null;
    if (dados.acao === "agendar") alerta = await agendarEnvio(contexto.contaId, id, dados, autor);
    else if (dados.acao === "despachar") alerta = await despacharEnvio(contexto.contaId, id, dados, autor);
    else if (dados.acao === "cancelar") await cancelarEnvio(contexto.contaId, id, autor);
    else await reabrirEnvio(contexto.contaId, id, autor);
    return NextResponse.json({ envio: await detalharEnvio(contexto.contaId, id), alerta, podeAgir: true });
  } catch (error) {
    return permissaoErrorResponse(error) ?? respostaErroOperacao(error, "ação no envio ao Full");
  }
}
