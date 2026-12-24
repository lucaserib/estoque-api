import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { exigirPermissao, permissaoErrorResponse, podeEditar } from "@/lib/permissoes";
import { CAMPOS_CONFIGURACAO } from "@/modules/cadastro/conta";
import { obterPrazosDaLoja, prazosDaLojaSchema, salvarPrazosDaLoja } from "@/modules/reposicao/prazosDaLoja";

export async function GET(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    return NextResponse.json({ ...(await obterPrazosDaLoja(user.contaId)), podeEditar: podeEditar(user.role, CAMPOS_CONFIGURACAO.avgDeliveryDaysPadrao) });
  } catch (error) {
    const resposta = permissaoErrorResponse(error);
    if (resposta) return resposta;
    console.error("[REPOSICAO] Prazos da loja:", error);
    return NextResponse.json({ error: "Não foi possível carregar os prazos agora." }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    exigirPermissao(user.role, CAMPOS_CONFIGURACAO.avgDeliveryDaysPadrao);
    const entrada = prazosDaLojaSchema.parse(await request.json());
    return NextResponse.json({ ...(await salvarPrazosDaLoja(user.contaId, entrada)), podeEditar: true });
  } catch (error) {
    const resposta = permissaoErrorResponse(error);
    if (resposta) return resposta;
    if (error instanceof ZodError) return NextResponse.json({ error: error.issues[0]?.message ?? "Dados inválidos." }, { status: 400 });
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Corpo da requisição inválido." }, { status: 400 });
    console.error("[REPOSICAO] Salvar prazos da loja:", error);
    return NextResponse.json({ error: "Não foi possível salvar os prazos agora." }, { status: 500 });
  }
}
