import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { rastroDoTrabalho } from "@/modules/admin/equipeIa/rastro";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await verifyAdminPlataforma(request);
    const { id } = await params;
    return NextResponse.json(await rastroDoTrabalho(id));
  } catch (error) {
    if (error instanceof Error && error.message === "Trabalho não encontrado.") return NextResponse.json({ error: error.message }, { status: 404 });
    return respostaErroAdmin(error, "Erro ao abrir o rastro do trabalho");
  }
}
