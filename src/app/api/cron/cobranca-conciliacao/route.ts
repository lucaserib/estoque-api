import { NextRequest, NextResponse } from "next/server";
import { conciliarPagamentos } from "@/modules/cobranca/conciliacao";
import { isMercadoPagoConfigured } from "@/services/mercadoPagoService";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET || request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  if (!isMercadoPagoConfigured()) return NextResponse.json({ ignorado: "Mercado Pago não configurado" });
  try {
    return NextResponse.json(await conciliarPagamentos(new Date(), 1));
  } catch (error) {
    console.error("[CRON_COBRANCA_CONCILIACAO] Falha:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Falha na conciliação" }, { status: 500 });
  }
}
