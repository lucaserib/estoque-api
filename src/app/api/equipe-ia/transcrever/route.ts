import { NextRequest, NextResponse } from "next/server";
import { TranscricaoError, transcreverAudio } from "@/modules/agente/transcricao";
import { audioDaEquipeLigado, LIMITES_DE_AUDIO_DA_EQUIPE } from "@/modules/equipeIa/config";
import { obterAcessoEquipe } from "@/modules/equipeIa/acesso";
import { limitarEquipe, respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER", "editar");
    if (!audioDaEquipeLigado()) return NextResponse.json({ error: "O áudio da equipe está desligado.", codigo: "AUDIO_DESLIGADO" }, { status: 404 });
    const acesso = await obterAcessoEquipe(usuario.contaId);
    if (!acesso.disponivel) return NextResponse.json({ error: acesso.texto, codigo: acesso.motivo }, { status: 403 });
    const limite = await limitarEquipe(usuario.id, "transcrever", 20, 600);
    if (limite) return limite;
    const formulario = await request.formData();
    const audio = formulario.get("audio");
    if (!(audio instanceof Blob)) return NextResponse.json({ error: "Envie o áudio gravado.", codigo: "VAZIO" }, { status: 400 });
    const duracao = Number(formulario.get("duracaoSegundos") ?? 0);
    const texto = await transcreverAudio({ contaId: usuario.contaId, userId: usuario.id, papel: usuario.role }, audio, {
      nomeArquivo: audio instanceof File && audio.name ? audio.name : "pedido.webm",
      duracaoSegundos: Number.isFinite(duracao) ? duracao : 0,
      limites: LIMITES_DE_AUDIO_DA_EQUIPE,
      agente: "kubo",
    });
    return NextResponse.json({ texto });
  } catch (error) {
    if (error instanceof TranscricaoError) return NextResponse.json({ error: error.message, codigo: error.codigo }, { status: 422 });
    return respostaErroEquipe(error, "transcrever");
  }
}
