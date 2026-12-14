import { NextResponse } from "next/server";
import { conectorLigado, metadadosDoRecursoProtegido } from "@/modules/conector/oauth";
import { desligado } from "@/modules/conector/http";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!conectorLigado()) return desligado();
  return NextResponse.json(metadadosDoRecursoProtegido(), { headers: { "Cache-Control": "public, max-age=3600" } });
}
