import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const registrarUsoIa = vi.fn(async () => undefined);
vi.mock("@/modules/ia/uso", () => ({ registrarUsoIa }));

const { TranscricaoError, audioDoAgenteLigado, custoEstimadoCentavos, provedorDeTranscricao, transcreverAudio } = await import("../transcricao");

const contexto = { contaId: "conta-stt", userId: "user-stt", papel: "ADMIN" as const };
const VARIAVEIS = ["AGENTE_AUDIO", "STT_PROVEDOR", "ELEVENLABS_API_KEY", "OPENAI_API_KEY", "VERCEL_ENV", "STT_MODELO", "STT_PRECO_MINUTO_CENTAVOS"];
const guardadas: Record<string, string | undefined> = {};

function audio(bytes = 2000, tipo = "audio/webm;codecs=opus") {
  return new Blob([new Uint8Array(bytes)], { type: tipo });
}

beforeEach(() => {
  for (const nome of VARIAVEIS) {
    guardadas[nome] = process.env[nome];
    delete process.env[nome];
  }
  vi.clearAllMocks();
});

afterEach(() => {
  for (const nome of VARIAVEIS) {
    if (guardadas[nome] === undefined) delete process.env[nome];
    else process.env[nome] = guardadas[nome];
  }
  vi.unstubAllGlobals();
});

describe("áudio do Kubo", () => {
  it("fica desligado até AGENTE_AUDIO=1, mesmo com provedor de transcrição configurado", () => {
    process.env.STT_PROVEDOR = "falso";
    expect(audioDoAgenteLigado()).toBe(false);
    process.env.AGENTE_AUDIO = "0";
    expect(audioDoAgenteLigado()).toBe(false);
    process.env.AGENTE_AUDIO = "1";
    expect(audioDoAgenteLigado()).toBe(true);
    process.env.AGENTE_AUDIO = " sim ";
    expect(audioDoAgenteLigado()).toBe(true);
  });
});

describe("provedor de transcrição", () => {
  it("só liga com o provedor escolhido e a chave dele", () => {
    expect(provedorDeTranscricao()).toBeNull();
    process.env.STT_PROVEDOR = "elevenlabs";
    expect(provedorDeTranscricao()).toBeNull();
    process.env.ELEVENLABS_API_KEY = "chave";
    expect(provedorDeTranscricao()).toBe("elevenlabs");
    process.env.STT_PROVEDOR = "openai";
    expect(provedorDeTranscricao()).toBeNull();
    process.env.OPENAI_API_KEY = "chave";
    expect(provedorDeTranscricao()).toBe("openai");
  });

  it("o falso funciona fora da Vercel e nunca na produção dela", () => {
    process.env.STT_PROVEDOR = "falso";
    expect(provedorDeTranscricao()).toBe("falso");
    process.env.VERCEL_ENV = "preview";
    expect(provedorDeTranscricao()).toBe("falso");
    process.env.VERCEL_ENV = "production";
    expect(provedorDeTranscricao()).toBeNull();
  });

  it("custo por minuto só existe quando o preço está configurado", () => {
    expect(custoEstimadoCentavos(30)).toBeNull();
    process.env.STT_PRECO_MINUTO_CENTAVOS = "2,4";
    expect(custoEstimadoCentavos(30)).toBe(1);
    expect(custoEstimadoCentavos(60)).toBe(2);
  });
});

describe("transcreverAudio", () => {
  it("o falso devolve texto fixo, sem custo, e registra o uso do Kubo", async () => {
    process.env.STT_PROVEDOR = "falso";
    await expect(transcreverAudio(contexto, audio(), { nomeArquivo: "a.webm", duracaoSegundos: 4 })).resolves.toBe("doze reais");
    expect(registrarUsoIa).toHaveBeenCalledWith(
      expect.objectContaining({ contaId: "conta-stt", recurso: "AGENTE_TRANSCRICAO", sucesso: true, custoMicroCentavos: 0, modelo: "falso:falso" })
    );
  });

  it("recusa áudio vazio, grande demais ou de formato estranho", async () => {
    process.env.STT_PROVEDOR = "falso";
    await expect(transcreverAudio(contexto, audio(0), { nomeArquivo: "a.webm", duracaoSegundos: 1 })).rejects.toMatchObject({ codigo: "VAZIO" });
    await expect(transcreverAudio(contexto, audio(6 * 1024 * 1024 + 1), { nomeArquivo: "a.webm", duracaoSegundos: 1 })).rejects.toMatchObject({
      codigo: "GRANDE",
    });
    await expect(transcreverAudio(contexto, audio(10, "video/mp4"), { nomeArquivo: "a.mp4", duracaoSegundos: 1 })).rejects.toMatchObject({
      codigo: "FORMATO",
    });
  });

  it("sem provedor avisa que não está configurado", async () => {
    await expect(transcreverAudio(contexto, audio(), { nomeArquivo: "a.webm", duracaoSegundos: 1 })).rejects.toBeInstanceOf(TranscricaoError);
  });

  it("ElevenLabs recebe o modelo e o idioma e o custo sai do preço por minuto", async () => {
    process.env.STT_PROVEDOR = "elevenlabs";
    process.env.ELEVENLABS_API_KEY = "chave-eleven";
    process.env.STT_PRECO_MINUTO_CENTAVOS = "6";
    const fetchFalso = vi.fn(async () => new Response(JSON.stringify({ text: " uns 18 reais " }), { status: 200 }));
    vi.stubGlobal("fetch", fetchFalso);
    await expect(transcreverAudio(contexto, audio(), { nomeArquivo: "a.webm", duracaoSegundos: 30 })).resolves.toBe("uns 18 reais");
    const [url, init] = fetchFalso.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.elevenlabs.io/v1/speech-to-text");
    expect(init.headers).toMatchObject({ "xi-api-key": "chave-eleven" });
    const corpo = init.body as FormData;
    expect(corpo.get("model_id")).toBe("scribe_v2");
    expect(corpo.get("language_code")).toBe("por");
    expect(registrarUsoIa).toHaveBeenCalledWith(expect.objectContaining({ custoMicroCentavos: 3_000_000, modelo: "elevenlabs:scribe_v2", sucesso: true }));
  });

  it("OpenAI usa o gpt-transcribe com a lista de idiomas; erro HTTP vira falha registrada", async () => {
    process.env.STT_PROVEDOR = "openai";
    process.env.OPENAI_API_KEY = "chave-openai";
    const fetchFalso = vi.fn(async () => new Response("erro", { status: 500 }));
    vi.stubGlobal("fetch", fetchFalso);
    await expect(transcreverAudio(contexto, audio(), { nomeArquivo: "a.webm", duracaoSegundos: 5 })).rejects.toMatchObject({ codigo: "HTTP_500" });
    const [url, init] = fetchFalso.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.openai.com/v1/audio/transcriptions");
    const corpo = init.body as FormData;
    expect(corpo.get("model")).toBe("gpt-transcribe");
    expect(corpo.getAll("languages[]")).toEqual(["pt"]);
    expect(corpo.has("language")).toBe(false);
    expect(registrarUsoIa).toHaveBeenCalledWith(expect.objectContaining({ sucesso: false, codigoErro: "HTTP_500" }));
  });

  it("modelo antigo da OpenAI escolhido no STT_MODELO usa o campo de idioma único", async () => {
    process.env.STT_PROVEDOR = "openai";
    process.env.OPENAI_API_KEY = "chave-openai";
    process.env.STT_MODELO = "gpt-4o-mini-transcribe";
    const fetchFalso = vi.fn(async () => new Response(JSON.stringify({ text: "doze" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchFalso);
    await expect(transcreverAudio(contexto, audio(), { nomeArquivo: "a.webm", duracaoSegundos: 3 })).resolves.toBe("doze");
    const corpo = (fetchFalso.mock.calls[0] as unknown as [string, RequestInit])[1].body as FormData;
    expect(corpo.get("language")).toBe("pt");
    expect(corpo.get("response_format")).toBe("json");
    expect(corpo.has("languages[]")).toBe(false);
  });
});
