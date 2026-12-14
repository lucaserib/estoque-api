import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { listarExecucoes } from "@/modules/admin/equipeIa/execucoes";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    await verifyAdminPlataforma(request);
    const busca = request.nextUrl.searchParams;
    const tipo = busca.get("tipo");
    return NextResponse.json(
      await listarExecucoes({
        status: busca.get("status"),
        tipo: tipo === "PERGUNTA" || tipo === "MENSAGEM" ? tipo : null,
        comErro: busca.get("erro") === "1",
        contaId: busca.get("conta"),
      })
    );
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao listar as execuções no Mercado Livre");
  }
}
