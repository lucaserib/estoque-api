import { NextRequest, NextResponse } from "next/server";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { exigirPermissao, exigirVisualizacao, permissaoErrorResponse } from "@/lib/permissoes";
import {
  ImpostoError,
  obterPerfilFiscal,
  salvarPerfilFiscal,
  tabelaDeAliquotas,
  type EntradaPerfilFiscal,
} from "@/modules/financeiro/impostos/servico";

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    exigirVisualizacao(user.role, "FINANCEIRO_VER");
    const [perfil, meses] = await Promise.all([obterPerfilFiscal(user.contaId), tabelaDeAliquotas(user.contaId)]);
    return NextResponse.json({ perfil, meses });
  } catch (error) {
    const permissaoResponse = permissaoErrorResponse(error);
    if (permissaoResponse) return permissaoResponse;
    console.error("Erro ao ler o perfil fiscal:", error);
    return NextResponse.json({ error: "Erro ao ler o perfil fiscal" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    exigirPermissao(user.role, "FINANCEIRO_EDITAR");
    const corpo = (await request.json().catch(() => ({}))) as EntradaPerfilFiscal;
    return NextResponse.json({ perfil: await salvarPerfilFiscal(user.contaId, corpo) });
  } catch (error) {
    const permissaoResponse = permissaoErrorResponse(error);
    if (permissaoResponse) return permissaoResponse;
    if (error instanceof ImpostoError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Erro ao salvar o perfil fiscal:", error);
    return NextResponse.json({ error: "Erro ao salvar o perfil fiscal" }, { status: 500 });
  }
}
