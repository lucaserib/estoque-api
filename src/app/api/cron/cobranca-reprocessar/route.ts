import { NextRequest, NextResponse } from "next/server";
import { reprocessarCobranca } from "@/modules/cobranca/roteador";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET || request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  try {
    return NextResponse.json(await reprocessarCobranca(new Date()));
  } catch (error) {
    console.error("[CRON_COBRANCA_REPROCESSAR] Falha:", error);
    return NextResponse.json({ error: "Falha ao reprocessar os avisos de pagamento" }, { status: 500 });
  }
}
