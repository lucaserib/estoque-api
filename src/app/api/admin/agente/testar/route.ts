import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { testarResposta } from "@/modules/admin/agente";

const esquema = z.object({
  contaId: z.string().min(1),
  papel: z.enum(["ADMIN", "COMPRAS", "ESTOQUE", "VENDAS", "LEITURA"]).default("ADMIN"),
  perguntaChave: z.string().max(200).nullable().optional(),
  texto: z.string().max(1000).nullable().optional(),
});

export async function POST(request: NextRequest) {
  try {
    await verifyAdminPlataforma(request);
    const corpo = esquema.safeParse(await request.json().catch(() => ({})));
    if (!corpo.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    return NextResponse.json(await testarResposta(corpo.data));
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao testar o Kubo");
  }
}
