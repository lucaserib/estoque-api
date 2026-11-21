import { NextRequest, NextResponse } from "next/server";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { agenteDesligadoPorAmbiente, obterConfiguracaoAgente } from "@/modules/agente/configuracao";
import { contextoDoAgente, respostaErroAgente } from "@/modules/agente/http";
import { podeAbrirSozinho } from "@/modules/agente/preferencias";
import { obterEstado } from "@/modules/agente/sessao";
import { audioDoAgenteLigado, provedorDeTranscricao } from "@/modules/agente/transcricao";

export async function GET(request: NextRequest) {
  try {
    const contexto = contextoDoAgente(await verifyUserAtivo(request));
    const configuracao = await obterConfiguracaoAgente();
    if (!configuracao.ligado || agenteDesligadoPorAmbiente()) {
      return NextResponse.json({ ligado: false });
    }
    const estado = await obterEstado(contexto);
    const audio = audioDoAgenteLigado();
    return NextResponse.json({
      ...estado,
      saudacao: configuracao.saudacao,
      abrirSozinho: await podeAbrirSozinho(contexto, configuracao, estado.criticas),
      atrasoSegundos: configuracao.aberturaAutomatica.atrasoSegundos,
      audio,
      transcricaoServidor: audio && provedorDeTranscricao() !== null,
    });
  } catch (error) {
    return respostaErroAgente(error, "estado");
  }
}
