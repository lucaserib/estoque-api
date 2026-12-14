import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { linkAbsoluto } from "@/modules/email/config";
import { limitarEquipe, respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";
import { gerarReuniao, reuniaoPublica, type DadosDaReuniao } from "@/modules/equipeIa/reuniao";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER");
    const pedida = request.nextUrl.searchParams.get("semana");
    const reunioes = await prisma.reuniaoSemanal.findMany({ where: { contaId: usuario.contaId }, orderBy: { semana: "desc" }, take: 12, select: { semana: true, dados: true } });
    const atual = (pedida ? reunioes.find((r) => r.semana === pedida) : reunioes[0]) ?? null;
    const [configuracao, dono, perfil] = await Promise.all([
      prisma.configuracaoGeral.findUnique({ where: { userId: usuario.contaId }, select: { nomeLoja: true, logoUrl: true } }),
      prisma.user.findUnique({ where: { id: usuario.contaId }, select: { name: true } }),
      prisma.perfilCliente.findUnique({ where: { contaId: usuario.contaId }, select: { codigoIndicacao: true } }),
    ]);
    return NextResponse.json({
      semanas: reunioes.map((r) => r.semana),
      atual: atual ? reuniaoPublica(atual.dados as unknown as DadosDaReuniao, usuario.podeVerCusto) : null,
      loja: { nome: configuracao?.nomeLoja ?? dono?.name ?? null, logoUrl: configuracao?.logoUrl ?? null },
      podeVerCusto: usuario.podeVerCusto,
      linkIndicacao: perfil?.codigoIndicacao ? linkAbsoluto(`/r/${perfil.codigoIndicacao}`) : null,
    });
  } catch (error) {
    return respostaErroEquipe(error, "reuniao");
  }
}

export async function POST(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_CONFIGURAR", "editar");
    const limite = await limitarEquipe(usuario.id, "reuniao", 6, 600);
    if (limite) return limite;
    const dados = await gerarReuniao(usuario.contaId);
    return NextResponse.json(reuniaoPublica(dados, usuario.podeVerCusto), { status: 201 });
  } catch (error) {
    return respostaErroEquipe(error, "reuniao");
  }
}
