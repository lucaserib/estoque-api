import { NextRequest, NextResponse } from "next/server";
import { limparConversasAntigas } from "@/modules/ia/conversas";
import { retencaoDias } from "@/modules/ia/config";
import { limparContadoresVencidos } from "@/lib/rateLimit";
import { limparTokensVencidos } from "@/modules/usuarios/tokens";
import { limparDadosDoAgente } from "@/modules/agente/retencao";
import { apagarDadosDeVolume, limparDadosDaEquipe } from "@/modules/equipeIa/retencao";
import { recalcularOntem } from "@/modules/equipeIa/resumoDiario";
import { sincronizarBaseDeConhecimento } from "@/modules/equipeIa/conhecimento/base";
import { limparDadosDoConector } from "@/modules/conector/oauth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET || request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  try {
    const apagadas = await limparConversasAntigas();
    const [contadoresApagados, tokensApagados, agente, equipe, volume, resumos, conhecimento, conector] = await Promise.all([
      limparContadoresVencidos().catch(() => 0),
      limparTokensVencidos().catch(() => 0),
      limparDadosDoAgente().catch(() => null),
      limparDadosDaEquipe().catch(() => null),
      apagarDadosDeVolume().catch(() => null),
      recalcularOntem().catch(() => null),
      sincronizarBaseDeConhecimento().catch(() => null),
      limparDadosDoConector().catch(() => null),
    ]);
    console.info("[CRON_IA_LIMPEZA] Limpeza concluída", { apagadas, retencaoDias: retencaoDias(), contadoresApagados, tokensApagados, agente, equipe, volume, resumos, conhecimento, conector });
    return NextResponse.json({ apagadas, retencaoDias: retencaoDias(), contadoresApagados, tokensApagados, agente, equipe });
  } catch (error) {
    console.error("[CRON_IA_LIMPEZA] Falha", { erro: error instanceof Error ? error.name : "desconhecido" });
    return NextResponse.json({ error: "Falha ao limpar conversas" }, { status: 500 });
  }
}
