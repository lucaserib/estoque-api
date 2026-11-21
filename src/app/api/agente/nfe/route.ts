import { NextRequest, NextResponse } from "next/server";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { contextoDoAgente, exigirAgenteLigado, respostaErroAgente } from "@/modules/agente/http";
import { MAXIMO_ARQUIVOS, TAMANHO_MAXIMO_XML } from "@/modules/agente/nfe";
import { processarNotasDeCompra } from "@/modules/agente/notaDeCompra";
import { ErroAgente } from "@/modules/agente/sessao";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    await exigirAgenteLigado();
    const limite = await checkRateLimit("agente-nfe", user.id, 20, 3600);
    if (!limite.allowed) return rateLimitResponse(limite);
    const formulario = await request.formData();
    const arquivos = formulario.getAll("xml").filter((item): item is File => item instanceof File);
    if (arquivos.length > MAXIMO_ARQUIVOS) throw new ErroAgente(`Envie até ${MAXIMO_ARQUIVOS} notas por vez.`, 400, "NFE");
    if (arquivos.some((arquivo) => arquivo.size > TAMANHO_MAXIMO_XML)) throw new ErroAgente("Cada XML pode ter até 2 MB.", 400, "NFE");
    const lidos = await Promise.all(arquivos.map(async (arquivo) => ({ nome: arquivo.name.slice(0, 120), conteudo: await arquivo.text(), tamanho: arquivo.size })));
    const sessaoId = formulario.get("sessaoId");
    return NextResponse.json(
      await processarNotasDeCompra(contextoDoAgente(user), { sessaoId: typeof sessaoId === "string" && sessaoId ? sessaoId : null, arquivos: lidos })
    );
  } catch (error) {
    return respostaErroAgente(error, "nota de compra");
  }
}
