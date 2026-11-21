import { NextRequest, NextResponse } from "next/server";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { obterConfiguracaoAgente } from "@/modules/agente/configuracao";
import { contextoDoAgente, exigirAgenteLigado, limitarAgente, respostaErroAgente } from "@/modules/agente/http";
import { motivoSemModelo } from "@/modules/agente/limites";
import { audioDoAgenteLigado, TranscricaoError, transcreverAudio } from "@/modules/agente/transcricao";

export const maxDuration = 45;

export async function POST(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    await exigirAgenteLigado();
    if (!audioDoAgenteLigado()) throw new TranscricaoError("O áudio do Kubo ainda não está disponível. Escreva a resposta, por favor.", "AUDIO_DESLIGADO");
    const limite = await limitarAgente(user.id);
    if (limite) return limite;
    const contexto = contextoDoAgente(user);
    const motivo = await motivoSemModelo(contexto.contaId, await obterConfiguracaoAgente());
    if (motivo && motivo !== "IA_INDISPONIVEL") throw new TranscricaoError("Agora não consigo ouvir áudio. Escreva a resposta, por favor.", "SEM_PROVEDOR");
    const formulario = await request.formData();
    const audio = formulario.get("audio");
    if (!(audio instanceof Blob)) throw new TranscricaoError("Envie o áudio gravado.", "VAZIO");
    const duracao = Number(formulario.get("duracaoSegundos") ?? 0);
    const texto = await transcreverAudio(contexto, audio, {
      nomeArquivo: audio instanceof File && audio.name ? audio.name : "resposta.webm",
      duracaoSegundos: Number.isFinite(duracao) ? duracao : 0,
    });
    return NextResponse.json({ texto });
  } catch (error) {
    return respostaErroAgente(error, "transcrever");
  }
}
