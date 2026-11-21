import { RecursoIa } from "@prisma/client";
import { registrarUsoIa } from "@/modules/ia/uso";
import type { ContextoAgente } from "./tipos";

export type ProvedorTranscricao = "elevenlabs" | "openai" | "falso";

export const DURACAO_MAXIMA_SEGUNDOS = 60;
export const TAMANHO_MAXIMO_BYTES = 6 * 1024 * 1024;
export const TIPOS_DE_AUDIO = ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav", "audio/x-m4a", "audio/aac"];
const TIMEOUT_MS = 30_000;
const MODELOS_OPENAI_ANTIGOS = ["whisper-1", "gpt-4o-transcribe", "gpt-4o-mini-transcribe"];

export function audioDoAgenteLigado(): boolean {
  return ["1", "true", "sim"].includes(process.env.AGENTE_AUDIO?.trim().toLowerCase() ?? "");
}

export function provedorDeTranscricao(): ProvedorTranscricao | null {
  const escolhido = process.env.STT_PROVEDOR?.trim().toLowerCase();
  if (escolhido === "falso" && process.env.VERCEL_ENV !== "production") return "falso";
  if (escolhido === "elevenlabs" && process.env.ELEVENLABS_API_KEY?.trim()) return "elevenlabs";
  if (escolhido === "openai" && process.env.OPENAI_API_KEY?.trim()) return "openai";
  return null;
}

function modeloDeTranscricao(provedor: ProvedorTranscricao): string {
  const configurado = process.env.STT_MODELO?.trim();
  if (configurado) return configurado;
  return provedor === "elevenlabs" ? "scribe_v2" : provedor === "openai" ? "gpt-transcribe" : "falso";
}

export class TranscricaoError extends Error {
  constructor(mensagem: string, readonly codigo: string) {
    super(mensagem);
    this.name = "TranscricaoError";
  }
}

async function chamarElevenLabs(audio: Blob, nome: string, modelo: string, sinal: AbortSignal): Promise<string> {
  const corpo = new FormData();
  corpo.append("file", audio, nome);
  corpo.append("model_id", modelo);
  corpo.append("language_code", "por");
  const resposta = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
    method: "POST",
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY!.trim() },
    body: corpo,
    signal: sinal,
  });
  if (!resposta.ok) throw new TranscricaoError("O serviço de transcrição recusou o áudio.", `HTTP_${resposta.status}`);
  const dados = (await resposta.json()) as { text?: unknown };
  return typeof dados.text === "string" ? dados.text : "";
}

async function chamarOpenAi(audio: Blob, nome: string, modelo: string, sinal: AbortSignal): Promise<string> {
  const corpo = new FormData();
  corpo.append("file", audio, nome);
  corpo.append("model", modelo);
  if (MODELOS_OPENAI_ANTIGOS.includes(modelo)) {
    corpo.append("language", "pt");
    corpo.append("response_format", "json");
  } else {
    corpo.append("languages[]", "pt");
  }
  const resposta = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY!.trim()}` },
    body: corpo,
    signal: sinal,
  });
  if (!resposta.ok) throw new TranscricaoError("O serviço de transcrição recusou o áudio.", `HTTP_${resposta.status}`);
  const dados = (await resposta.json()) as { text?: unknown };
  return typeof dados.text === "string" ? dados.text : "";
}

export function custoEstimadoCentavos(segundos: number): number | null {
  const porMinuto = Number(process.env.STT_PRECO_MINUTO_CENTAVOS?.replace(",", "."));
  if (!Number.isFinite(porMinuto) || porMinuto <= 0) return null;
  return Math.max(1, Math.round((segundos / 60) * porMinuto));
}

export async function transcreverAudio(
  contexto: ContextoAgente,
  audio: Blob,
  opcoes: { nomeArquivo: string; duracaoSegundos: number }
): Promise<string> {
  const provedor = provedorDeTranscricao();
  if (!provedor) throw new TranscricaoError("A transcrição de áudio não está configurada.", "SEM_PROVEDOR");
  if (audio.size === 0) throw new TranscricaoError("O áudio veio vazio.", "VAZIO");
  if (audio.size > TAMANHO_MAXIMO_BYTES) throw new TranscricaoError("Áudio grande demais. Grave até 60 segundos.", "GRANDE");
  const tipoBase = audio.type.split(";")[0];
  if (audio.type && !TIPOS_DE_AUDIO.includes(tipoBase)) throw new TranscricaoError("Formato de áudio não aceito.", "FORMATO");
  const segundos = Math.min(DURACAO_MAXIMA_SEGUNDOS, Math.max(1, Math.round(opcoes.duracaoSegundos || 1)));
  const modelo = modeloDeTranscricao(provedor);
  const inicio = Date.now();
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), TIMEOUT_MS);
  try {
    const texto =
      provedor === "falso"
        ? "doze reais"
        : provedor === "elevenlabs"
          ? await chamarElevenLabs(audio, opcoes.nomeArquivo, modelo, controle.signal)
          : await chamarOpenAi(audio, opcoes.nomeArquivo, modelo, controle.signal);
    await registrarUsoIa({
      contaId: contexto.contaId,
      autorId: contexto.userId,
      recurso: RecursoIa.AGENTE_TRANSCRICAO,
      modelo: `${provedor}:${modelo}`,
      uso: null,
      duracaoMs: Date.now() - inicio,
      sucesso: true,
      custoCentavos: provedor === "falso" ? 0 : custoEstimadoCentavos(segundos),
    });
    return texto.trim().slice(0, 1000);
  } catch (error) {
    await registrarUsoIa({
      contaId: contexto.contaId,
      autorId: contexto.userId,
      recurso: RecursoIa.AGENTE_TRANSCRICAO,
      modelo: `${provedor}:${modelo}`,
      uso: null,
      duracaoMs: Date.now() - inicio,
      sucesso: false,
      codigoErro: error instanceof TranscricaoError ? error.codigo : controle.signal.aborted ? "TIMEOUT" : "ERRO_INTERNO",
    });
    if (error instanceof TranscricaoError) throw error;
    throw new TranscricaoError("Não consegui transcrever o áudio agora. Tente de novo ou escreva.", "FALHA");
  } finally {
    clearTimeout(relogio);
  }
}
