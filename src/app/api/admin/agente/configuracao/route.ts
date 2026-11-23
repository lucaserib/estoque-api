import { NextRequest, NextResponse } from "next/server";
import { VARIACOES_PADRAO } from "@/modules/agente/variacoes";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { auditar, exigirMotivo, ipDoAdmin } from "@/modules/admin/auditoria";
import { metricasPorTipo } from "@/modules/admin/agente";
import {
  agenteDesligadoPorAmbiente,
  limparCacheConfiguracaoAgente,
  listarVersoesAgente,
  obterConfiguracaoAgente,
  salvarConfiguracaoAgente,
} from "@/modules/agente/configuracao";
import { TIPOS_PERGUNTA } from "@/modules/agente/perguntas";
import { audioDoAgenteLigado, provedorDeTranscricao } from "@/modules/agente/transcricao";
import { tetoMensalCentavos } from "@/modules/agente/limites";

export async function GET(request: NextRequest) {
  try {
    await verifyAdminPlataforma(request);
    limparCacheConfiguracaoAgente();
    const [atual, versoes, metricas] = await Promise.all([obterConfiguracaoAgente(), listarVersoesAgente(), metricasPorTipo()]);
    const tipos = Object.values(TIPOS_PERGUNTA).map((t) => ({
      chave: t.chave,
      titulo: t.titulo,
      papeis: t.papeis,
      somenteAcao: Boolean(t.somenteAcao),
      textoPadrao: t.textoPadrao,
      variacoesPadrao: VARIACOES_PADRAO[t.chave] ?? [],
      botoesPadrao: t.botoesPadrao,
      pesoPadrao: t.pesoPadrao,
      variaveis: t.variaveisDisponiveis,
    }));
    return NextResponse.json({
      atual,
      versoes,
      tipos,
      metricas,
      ambiente: {
        desligadoPorAmbiente: agenteDesligadoPorAmbiente(),
        audio: audioDoAgenteLigado(),
        transcricao: provedorDeTranscricao(),
        tetoMensalCentavos: tetoMensalCentavos(),
      },
    });
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao ler a configuração do Kubo");
  }
}

export async function PUT(request: NextRequest) {
  try {
    const admin = await verifyAdminPlataforma(request);
    const corpo = await request.json().catch(() => ({}));
    const motivo = exigirMotivo(corpo?.motivo);
    limparCacheConfiguracaoAgente();
    const antes = await obterConfiguracaoAgente();
    const nova = await salvarConfiguracaoAgente(corpo?.configuracao, admin.email, motivo);
    await auditar({
      adminEmail: admin.email,
      acao: "AGENTE_CONFIGURACAO_SALVA",
      alvoTipo: "CONFIGURACAO_AGENTE",
      alvoId: String(nova.versao),
      antes,
      depois: nova,
      motivo,
      ip: ipDoAdmin(request.headers),
    });
    return NextResponse.json({ configuracao: nova });
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao salvar a configuração do Kubo");
  }
}
