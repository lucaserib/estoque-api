import { NextRequest, NextResponse } from "next/server";
import { verifyUser } from "@/helpers/verifyUser";
import { permissaoErrorResponse, podeEditar } from "@/lib/permissoes";
import { prisma } from "@/lib/prisma";
import { obterAcessoEquipe } from "@/modules/equipeIa/acesso";
import { conectorLigado, listarConexoes, recursoDoConector } from "@/modules/conector/oauth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const usuario = await verifyUser(request);
    if (!conectorLigado()) return NextResponse.json({ ligado: false });
    const administra = podeEditar(usuario.role, "INTEGRACOES_USUARIOS_ASSINATURA");
    const desde = new Date(Date.now() - 30 * 86_400_000);
    const [todas, equipe] = await Promise.all([listarConexoes(usuario.contaId), obterAcessoEquipe(usuario.contaId)]);
    const visiveis = administra ? todas : todas.filter((c) => c.userId === usuario.id);
    const [pessoas, chamadas] = await Promise.all([
      prisma.user.findMany({ where: { id: { in: [...new Set(visiveis.map((c) => c.userId))] } }, select: { id: true, name: true, email: true } }),
      prisma.chamadaConector.groupBy({ by: ["conexaoId"], where: { conexaoId: { in: visiveis.map((c) => c.id) }, createdAt: { gte: desde } }, _count: { _all: true } }),
    ]);
    const nome = new Map(pessoas.map((p) => [p.id, p.name || p.email]));
    const total = new Map(chamadas.map((c) => [c.conexaoId, c._count._all]));
    return NextResponse.json({
      ligado: true,
      endereco: recursoDoConector(),
      equipe: equipe.disponivel,
      administra,
      conexoes: visiveis.map((c) => ({ ...c, pessoa: nome.get(c.userId) ?? "Pessoa removida", chamadas30Dias: total.get(c.id) ?? 0, minha: c.userId === usuario.id })),
    });
  } catch (error) {
    return permissaoErrorResponse(error) ?? NextResponse.json({ error: "Não consegui abrir as conexões." }, { status: 500 });
  }
}
