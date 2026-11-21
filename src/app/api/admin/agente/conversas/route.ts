import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { listarConversas } from "@/modules/admin/agente";

function data(valor: string | null): Date | null {
  if (!valor) return null;
  const lida = new Date(valor);
  return Number.isNaN(lida.getTime()) ? null : lida;
}

export async function GET(request: NextRequest) {
  try {
    await verifyAdminPlataforma(request);
    const p = request.nextUrl.searchParams;
    const concluida = p.get("concluida");
    return NextResponse.json(
      await listarConversas({
        busca: p.get("busca"),
        desde: data(p.get("desde")),
        ate: data(p.get("ate")),
        concluida: concluida === "sim" ? true : concluida === "nao" ? false : null,
        comChamado: p.get("comChamado") === "sim",
        pagina: Number(p.get("pagina")) || 1,
      })
    );
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao listar conversas do Kubo");
  }
}
