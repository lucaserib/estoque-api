import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { podeEditar } from "@/lib/permissoes";
import { obterConfiguracaoComercial, pacotesAtivos } from "@/modules/comercial/configuracao";
import { saldoCreditos } from "@/modules/ia/creditos";
import { planoDaConta } from "@/modules/equipeIa/plano";
import { equipeDoPlano } from "@/modules/equipeIa/agentesDoPlano";
import { respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER");
    const [configuracao, plano, assinatura, saldo, pedido] = await Promise.all([
      obterConfiguracaoComercial(),
      planoDaConta(usuario.contaId),
      prisma.assinaturaEquipeIa.findUnique({ where: { contaId: usuario.contaId } }),
      saldoCreditos(usuario.contaId),
      prisma.pedidoImplantacao.findFirst({ where: { contaId: usuario.contaId }, orderBy: { createdAt: "desc" }, select: { situacao: true, createdAt: true } }),
    ]);
    const oferta = configuracao.equipeIa;
    return NextResponse.json({
      planos: oferta.planos.filter((p) => p.ativo).map(({ id, nome, descricao, precoCentavos, creditosMes, contasMl, beneficios, incluido }) => ({ id, nome, descricao, precoCentavos, creditosMes, contasMl, beneficios, incluido, equipe: equipeDoPlano(oferta, id) })),
      gastoPorTrabalho: oferta.gastoPorTrabalho,
      teste: oferta.teste,
      implantacao: oferta.implantacao,
      chavePropriaAVenda: oferta.chavePropria.ativo,
      textos: oferta.textos,
      pacotes: pacotesAtivos(configuracao).map(({ id, nome, perguntas, precoCentavos, destaque }) => ({ id, nome, perguntas, precoCentavos, destaque })),
      validadePacoteDias: configuracao.iaValidadeDiasCompra,
      atual: { planoId: plano.planoId, nome: plano.nome, origem: plano.origem, creditosDoCiclo: plano.creditosDoCiclo, renovaEm: plano.ciclo.fim.toISOString(), testeAte: plano.testeAte?.toISOString() ?? null },
      assinatura: assinatura
        ? { plano: assinatura.plano, status: assinatura.status, periodoFim: assinatura.periodoFim?.toISOString() ?? null, planoProximoCiclo: assinatura.planoProximoCiclo, canceladaEm: assinatura.canceladaEm?.toISOString() ?? null }
        : null,
      saldo,
      implantacaoPedida: pedido ? { situacao: pedido.situacao, em: pedido.createdAt.toISOString() } : null,
      podeAssinar: podeEditar(usuario.role, "INTEGRACOES_USUARIOS_ASSINATURA"),
      emailVerificado: Boolean(usuario.emailVerificadoEm),
    });
  } catch (error) {
    return respostaErroEquipe(error, "planos");
  }
}
