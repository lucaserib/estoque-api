import { NextRequest, NextResponse } from "next/server";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { permissaoErrorResponse } from "@/lib/permissoes";
import { contextoDoUsuario } from "@/modules/operacao/contexto";
import { respostaErroOperacao } from "@/modules/operacao/erros";
import { diaDe } from "@/modules/reposicao/dominio/dias";
import { fraseDoLimite } from "@/modules/reposicao/dominio/textos";
import { prazosAbertos } from "@/modules/reposicao/envios";
import { quadroDeReposicaoAtual } from "@/modules/reposicao/quadro";

export async function GET(request: NextRequest) {
  try {
    const contexto = contextoDoUsuario(await verifyUserAtivo(request));
    const agora = new Date();
    const hoje = diaDe(agora);
    const [prazos, quadro] = await Promise.all([prazosAbertos(contexto.contaId, agora, 7), quadroDeReposicaoAtual(contexto.contaId)]);
    return NextResponse.json({
      prazos: prazos.map((prazo) => ({ ...prazo, limiteTexto: fraseDoLimite(hoje, prazo.limite) })),
      quadro: quadro ? { id: quadro.id, nome: quadro.nome, href: `/operacao/quadros/${quadro.id}` } : null,
    });
  } catch (error) {
    return permissaoErrorResponse(error) ?? respostaErroOperacao(error, "prazos de reposição");
  }
}
