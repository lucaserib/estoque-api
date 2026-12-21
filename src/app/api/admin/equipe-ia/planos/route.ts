import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { auditar, exigirMotivo, ipDoAdmin } from "@/modules/admin/auditoria";
import { custoMedidoPorCredito } from "@/modules/admin/equipeIa/agentes";
import { custoPorTipoDeTrabalho } from "@/modules/equipeIa/custoPorTipo";
import {
  invalidarConfiguracaoComercial,
  listarVersoesConfiguracao,
  obterConfiguracaoComercial,
  pacotesAtivos,
  salvarConfiguracaoComercial,
} from "@/modules/comercial/configuracao";
import { revalidarPaginasDaOferta } from "@/modules/comercial/revalidarOferta";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    await verifyAdminPlataforma(request);
    invalidarConfiguracaoComercial();
    const [atual, versoes, medido, porTipo] = await Promise.all([obterConfiguracaoComercial(), listarVersoesConfiguracao(10), custoMedidoPorCredito(30), custoPorTipoDeTrabalho(30)]);
    return NextResponse.json({
      versao: atual.versao,
      oferta: atual.equipeIa,
      pacotes: pacotesAtivos(atual).map(({ id, nome, perguntas, precoCentavos }) => ({ id, nome, creditos: perguntas, precoCentavos })),
      precoSkuboCentavos: atual.precoMensalCentavos,
      custoMedido: medido,
      custoPorTipo: porTipo,
      versoes: versoes.map((v) => ({ versao: v.versao, vigenteDesde: v.vigenteDesde.toISOString(), criadaPor: v.criadaPor, observacao: v.observacao })),
    });
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao ler os planos da Equipe IA");
  }
}

export async function PUT(request: NextRequest) {
  try {
    const admin = await verifyAdminPlataforma(request);
    const corpo = await request.json().catch(() => ({}));
    const motivo = exigirMotivo(corpo?.motivo);
    invalidarConfiguracaoComercial();
    const atual = await obterConfiguracaoComercial();
    const { versao: _versao, vigenteDesde: _desde, criadaPor: _criadaPor, observacao: _observacao, ...dados } = atual;
    void _versao;
    void _desde;
    void _criadaPor;
    void _observacao;
    const nova = await salvarConfiguracaoComercial({ ...dados, equipeIa: corpo?.oferta }, admin.email, motivo);
    revalidarPaginasDaOferta();
    await auditar({
      adminEmail: admin.email,
      acao: "EQUIPE_IA_PLANOS",
      alvoTipo: "CONFIGURACAO_COMERCIAL",
      alvoId: String(nova.versao),
      antes: atual.equipeIa,
      depois: nova.equipeIa,
      motivo,
      ip: ipDoAdmin(request.headers),
    });
    return NextResponse.json({ versao: nova.versao, oferta: nova.equipeIa });
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao salvar os planos da Equipe IA");
  }
}
