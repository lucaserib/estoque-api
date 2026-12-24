import { NextRequest, NextResponse } from "next/server";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { podeVer } from "@/lib/permissoes";
import { obterOfertaComEquipeDaConta } from "@/modules/comercial/ofertaComEquipe";
import { respostaErroEquipe } from "@/modules/equipeIa/http";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const usuario = await verifyUserAtivo(request);
    if (!podeVer(usuario.role, "EQUIPE_IA_VER")) return NextResponse.json({ equipe: null });
    const oferta = await obterOfertaComEquipeDaConta(usuario.contaId);
    return NextResponse.json({
      equipe: oferta && {
        frase: oferta.incluida,
        nomes: oferta.nomes,
        plural: oferta.plural,
        creditosMes: oferta.creditosMes,
        gastoResposta: oferta.gastoResposta,
        gastoOrdem: oferta.gastoOrdem,
        passoSeguinte: oferta.passoSeguinte,
      },
    });
  } catch (error) {
    return respostaErroEquipe(error, "incluida");
  }
}
