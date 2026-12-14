import { after, NextRequest, NextResponse } from "next/server";
import { registrarEvento as registrarEventoDoFunil } from "@/modules/clientes/eventos";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { obterAcessoEquipe } from "@/modules/equipeIa/acesso";
import { ligarAgente, obterConfiguracaoDaLoja } from "@/modules/equipeIa/configuracao";
import { VERSAO_TERMOS_EQUIPE } from "@/modules/equipeIa/termos";
import { respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";
import { rodarFilaDepoisDoAviso } from "@/modules/equipeIa/rodarFila";

const corpoSchema = z.object({ aceitoTermos: z.literal(true, { errorMap: () => ({ message: "Aceite os termos da Equipe IA para ligar a Nina." }) }) });

export async function POST(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_CONFIGURAR", "editar");
    corpoSchema.parse(await request.json().catch(() => ({})));
    const acesso = await obterAcessoEquipe(usuario.contaId);
    if (!acesso.disponivel) return NextResponse.json({ error: acesso.texto, codigo: acesso.motivo }, { status: 403 });
    await obterConfiguracaoDaLoja(usuario.contaId);
    await prisma.configuracaoEquipeIa.update({
      where: { contaId: usuario.contaId },
      data: { ligada: true, termosVersao: VERSAO_TERMOS_EQUIPE, termosAceitosPor: usuario.id, termosAceitosEm: new Date(), primeiraVisitaEm: new Date() },
    });
    const { concederTesteDaEquipe } = await import("@/modules/equipeIa/assinatura");
    await concederTesteDaEquipe(usuario.contaId);
    await ligarAgente(usuario.contaId, "nina", true, usuario.id);
    await registrarEventoDoFunil(usuario.contaId, "EQUIPE_LIGADA", { userId: usuario.id });
    after(() => rodarFilaDepoisDoAviso().catch(() => undefined));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respostaErroEquipe(error, "primeira-visita");
  }
}
