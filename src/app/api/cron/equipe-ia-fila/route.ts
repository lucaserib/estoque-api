import { NextRequest, NextResponse } from "next/server";
import { rodarFilaDaEquipe } from "@/modules/equipeIa/rodarFila";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET || request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  try {
    const resultado = await rodarFilaDaEquipe(40_000);
    return NextResponse.json(resultado);
  } catch (error) {
    console.error("[CRON_EQUIPE_IA_FILA] Falha", { erro: error instanceof Error ? error.name : "desconhecido" });
    return NextResponse.json({ error: "Falha ao processar a fila da Equipe IA" }, { status: 500 });
  }
}
