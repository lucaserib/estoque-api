import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ImplantacaoIndisponivelError, pedirImplantacaoPaga } from "@/modules/cobranca/linhas/implantacao";
import { limitarEquipe, respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

const corpoSchema = z.object({
  contato: z.string().trim().min(5, "Diga como falar com você (telefone ou e-mail).").max(120),
  melhorHorario: z.string().trim().max(120).nullish(),
  observacao: z.string().trim().max(600).nullish(),
});

export async function POST(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "INTEGRACOES_USUARIOS_ASSINATURA", "editar");
    const limite = await limitarEquipe(usuario.id, "implantacao", 3, 3600);
    if (limite) return limite;
    if (!usuario.emailVerificadoEm) return NextResponse.json({ error: "Confirme seu e-mail antes de contratar. Use o aviso no topo da tela.", codigo: "EMAIL_NAO_VERIFICADO" }, { status: 403 });
    const corpo = corpoSchema.parse(await request.json().catch(() => ({})));
    const resultado = await pedirImplantacaoPaga({ usuario: { id: usuario.id, contaId: usuario.contaId, email: usuario.email ?? "" }, ...corpo });
    return NextResponse.json(resultado, { status: 201 });
  } catch (error) {
    if (error instanceof ImplantacaoIndisponivelError) return NextResponse.json({ error: error.message, codigo: error.codigo }, { status: error.status });
    return respostaErroEquipe(error, "implantacao");
  }
}
