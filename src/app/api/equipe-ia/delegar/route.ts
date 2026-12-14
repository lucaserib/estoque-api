import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AGENTES, IDS_AGENTES, type IdAgente } from "@/modules/equipeIa/agentes";
import { implementacaoDe } from "@/modules/equipeIa/agentes/registro";
import { agentesDaLoja } from "@/modules/equipeIa/configuracao";
import { limitarEquipe, respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";
import { pedirAoAgente } from "@/modules/equipeIa/quadro/pedidos";

export const dynamic = "force-dynamic";

const esquema = z.object({
  agente: z.enum(IDS_AGENTES as [IdAgente, ...IdAgente[]]),
  itemId: z.string().trim().min(1).max(80),
  titulo: z.string().trim().min(1).max(200),
});

async function quemAceita(contaId: string): Promise<IdAgente[]> {
  const estados = await agentesDaLoja(contaId);
  return estados.filter((e) => e.ligado && implementacaoDe(e.agente)?.pedidosQueAceita.includes("DELEGAR")).map((e) => e.agente);
}

export async function GET(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER");
    return NextResponse.json({ agentes: await quemAceita(usuario.contaId) });
  } catch (error) {
    return respostaErroEquipe(error, "delegar");
  }
}

export async function POST(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER", "editar");
    const limite = await limitarEquipe(usuario.id, "delegar", 30, 600);
    if (limite) return limite;
    const { agente, itemId, titulo } = esquema.parse(await request.json().catch(() => ({})));
    if (!(await quemAceita(usuario.contaId)).includes(agente)) {
      return NextResponse.json({ error: `${AGENTES[agente].nome} não está na sua equipe agora.`, codigo: "AGENTE_FORA" }, { status: 409 });
    }
    const resultado = await pedirAoAgente({
      contaId: usuario.contaId,
      de: "kubo",
      para: agente,
      tipo: "DELEGAR",
      dados: { instrucao: `Cuidar deste item da Central de controle: ${titulo}`, objetoTipo: "CONTROLE", objetoId: itemId },
      motivo: "Delegado pela pessoa na Central de controle",
      profundidade: 1,
      chave: `controle:${itemId}:${agente}:${new Date().toISOString().slice(0, 10)}`,
    });
    return NextResponse.json(resultado);
  } catch (error) {
    return respostaErroEquipe(error, "delegar");
  }
}
