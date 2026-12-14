import { NextResponse } from "next/server";
import { conectorLigado, metadadosDoServidorDeAutorizacao } from "@/modules/conector/oauth";
import { desligado } from "@/modules/conector/http";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!conectorLigado()) return desligado();
  return NextResponse.json(metadadosDoServidorDeAutorizacao(), { headers: { "Cache-Control": "public, max-age=3600" } });
}
