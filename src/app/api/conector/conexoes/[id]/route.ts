import { NextRequest, NextResponse } from "next/server";
import { verifyUser } from "@/helpers/verifyUser";
import { permissaoErrorResponse, podeEditar } from "@/lib/permissoes";
import { revogarConexaoDoUsuario } from "@/modules/conector/oauth";

export const dynamic = "force-dynamic";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const usuario = await verifyUser(request);
    const { id } = await params;
    const ok = await revogarConexaoDoUsuario({ id: usuario.id, contaId: usuario.contaId, administra: podeEditar(usuario.role, "INTEGRACOES_USUARIOS_ASSINATURA") }, id);
    if (!ok) return NextResponse.json({ error: "Conexão não encontrada." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return permissaoErrorResponse(error) ?? NextResponse.json({ error: "Não consegui desconectar." }, { status: 500 });
  }
}
