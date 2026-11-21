import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { detalharConversa } from "@/modules/admin/agente";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await verifyAdminPlataforma(request);
    const { id } = await params;
    return NextResponse.json(await detalharConversa(id));
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao abrir a conversa");
  }
}
