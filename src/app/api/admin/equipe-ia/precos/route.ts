import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { ErroAdmin, respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { auditar, exigirMotivo, ipDoAdmin } from "@/modules/admin/auditoria";
import { invalidarDisjuntor } from "@/modules/equipeIa/orcamento";
import { invalidarTabelaPrecos, obterTabelaPrecos, salvarTabelaPrecos } from "@/modules/ia/precos";

export const dynamic = "force-dynamic";

export async function PUT(request: NextRequest) {
  try {
    const admin = await verifyAdminPlataforma(request);
    const corpo = await request.json().catch(() => ({}));
    const motivo = exigirMotivo(corpo?.motivo);
    invalidarTabelaPrecos();
    const antes = await obterTabelaPrecos();
    let nova;
    try {
      nova = await salvarTabelaPrecos(corpo?.tabela, admin.email, motivo);
    } catch (error) {
      if (error instanceof ZodError) throw new ErroAdmin(`${error.issues[0]?.path.join(".") ?? ""}: ${error.issues[0]?.message ?? "tabela inválida"}`.replace(/^: /, ""));
      throw error;
    }
    invalidarDisjuntor();
    await auditar({ adminEmail: admin.email, acao: "IA_TABELA_PRECOS", alvoTipo: "TABELA_PRECOS_IA", alvoId: String(nova.versao), antes, depois: nova, motivo, ip: ipDoAdmin(request.headers) });
    return NextResponse.json({ tabela: nova });
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao salvar a tabela de preços");
  }
}
