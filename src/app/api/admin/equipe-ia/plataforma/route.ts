import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { auditar, exigirMotivo, ipDoAdmin } from "@/modules/admin/auditoria";
import { IDS_AGENTES } from "@/modules/equipeIa/agentes";
import { salvarConfiguracaoPlataforma } from "@/modules/equipeIa/configuracao";
import { invalidarDisjuntor } from "@/modules/equipeIa/orcamento";
import { vazaoSchema } from "@/modules/equipeIa/vazao";

export const dynamic = "force-dynamic";

const agenteSchema = z.object({
  ligado: z.boolean(),
  nivelMaximo: z.enum(["OBSERVA", "SUGERE", "FAZ_COM_LIMITE"]),
  modelo: z.enum(["RAPIDO", "PRINCIPAL"]),
});

const esquema = z.object({
  ligada: z.boolean().optional(),
  liberarTodas: z.boolean().optional(),
  contasLiberadas: z.array(z.string().trim().min(1).max(200)).max(500).optional(),
  agentes: z.record(z.enum(IDS_AGENTES as [string, ...string[]]), agenteSchema).optional(),
  vazao: vazaoSchema.partial().optional(),
  motivo: z.string(),
});

export async function PATCH(request: NextRequest) {
  try {
    const admin = await verifyAdminPlataforma(request);
    const corpo = esquema.safeParse(await request.json().catch(() => ({})));
    if (!corpo.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    const motivo = exigirMotivo(corpo.data.motivo);
    const { motivo: _motivo, ...mudanca } = corpo.data;
    void _motivo;
    const { antes, depois } = await salvarConfiguracaoPlataforma(mudanca as Parameters<typeof salvarConfiguracaoPlataforma>[0], admin.email);
    invalidarDisjuntor();
    await auditar({
      adminEmail: admin.email,
      acao: mudanca.ligada === false ? "EQUIPE_IA_DESLIGAR_TUDO" : "EQUIPE_IA_PLATAFORMA",
      alvoTipo: "EQUIPE_IA",
      alvoId: "global",
      antes,
      depois,
      motivo,
      ip: ipDoAdmin(request.headers),
    });
    return NextResponse.json({ plataforma: depois });
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao salvar a configuração da Equipe IA");
  }
}
