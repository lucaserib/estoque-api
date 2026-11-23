import { NextRequest, NextResponse } from "next/server";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { exigirPermissao, permissaoErrorResponse } from "@/lib/permissoes";
import {
  ImpostoError,
  removerAliquotaMensal,
  salvarAliquotaMensal,
  type EntradaAliquotaMensal,
} from "@/modules/financeiro/impostos/servico";

export async function PUT(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    exigirPermissao(user.role, "FINANCEIRO_EDITAR");
    const corpo = (await request.json().catch(() => ({}))) as EntradaAliquotaMensal;
    const salvo = await salvarAliquotaMensal(user.contaId, corpo);
    return NextResponse.json({ aliquota: salvo });
  } catch (error) {
    const permissaoResponse = permissaoErrorResponse(error);
    if (permissaoResponse) return permissaoResponse;
    if (error instanceof ImpostoError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Erro ao salvar a alíquota do mês:", error);
    return NextResponse.json({ error: "Erro ao salvar a alíquota do mês" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    exigirPermissao(user.role, "FINANCEIRO_EDITAR");
    const competencia = new URL(request.url).searchParams.get("competencia") ?? "";
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(competencia)) {
      return NextResponse.json({ error: "Competência no formato AAAA-MM" }, { status: 400 });
    }
    await removerAliquotaMensal(user.contaId, competencia);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const permissaoResponse = permissaoErrorResponse(error);
    if (permissaoResponse) return permissaoResponse;
    console.error("Erro ao remover a alíquota do mês:", error);
    return NextResponse.json({ error: "Erro ao remover a alíquota do mês" }, { status: 500 });
  }
}
