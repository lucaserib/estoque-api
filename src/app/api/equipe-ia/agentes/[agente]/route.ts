import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AGENTES, type IdAgente } from "@/modules/equipeIa/agentes";
import { definirNivel, ligarAgente } from "@/modules/equipeIa/configuracao";
import { montarPaginaDoAgente } from "@/modules/equipeIa/paginaDoAgente";
import { respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";
import { rodarFilaDepoisDoAviso } from "@/modules/equipeIa/rodarFila";

const corpoSchema = z.object({
  ligado: z.boolean().optional(),
  nivel: z.enum(["OBSERVA", "SUGERE", "FAZ_COM_LIMITE"]).optional(),
});

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ agente: string }> }) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER");
    const { agente } = await params;
    if (!Object.hasOwn(AGENTES, agente)) return NextResponse.json({ error: "Esse agente não existe.", codigo: "NAO_ENCONTRADO" }, { status: 404 });
    return NextResponse.json(await montarPaginaDoAgente(usuario, agente as IdAgente));
  } catch (error) {
    return respostaErroEquipe(error, "pagina-do-agente");
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ agente: string }> }) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_CONFIGURAR", "editar");
    const corpo = corpoSchema.parse(await request.json().catch(() => ({})));
    const { agente } = await params;
    if (corpo.ligado !== undefined) await ligarAgente(usuario.contaId, agente, corpo.ligado, usuario.id);
    if (corpo.nivel) await definirNivel(usuario.contaId, agente, corpo.nivel, usuario.id);
    if (corpo.ligado) after(() => rodarFilaDepoisDoAviso().catch(() => undefined));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respostaErroEquipe(error, "agente");
  }
}
