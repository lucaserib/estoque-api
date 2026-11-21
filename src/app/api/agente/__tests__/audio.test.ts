import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { verifyUserAtivoMock, obterEstadoMock, checkRateLimitMock } = vi.hoisted(() => ({
  verifyUserAtivoMock: vi.fn(),
  obterEstadoMock: vi.fn(),
  checkRateLimitMock: vi.fn(),
}));

vi.mock("@/helpers/verifyUserAtivo", () => ({ verifyUserAtivo: verifyUserAtivoMock }));
vi.mock("@/lib/prisma", () => ({ prisma: { configuracaoAgente: { findFirst: async () => null } } }));
vi.mock("@/lib/rateLimit", () => ({
  checkRateLimit: checkRateLimitMock,
  rateLimitResponse: () => new Response(null, { status: 429 }),
}));
vi.mock("@/modules/cadastro/contexto", () => ({ respostaErroCadastro: () => null }));
vi.mock("@/modules/agente/sessao", () => ({
  ErroAgente: class ErroAgente extends Error {
    constructor(
      mensagem: string,
      readonly status = 400,
      readonly codigo = "AGENTE"
    ) {
      super(mensagem);
    }
  },
  obterEstado: obterEstadoMock,
}));
vi.mock("@/modules/agente/preferencias", () => ({ podeAbrirSozinho: async () => false }));
vi.mock("@/modules/agente/limites", () => ({ motivoSemModelo: async () => null }));
vi.mock("@/modules/ia/uso", () => ({ registrarUsoIa: async () => undefined }));

const { GET: estado } = await import("../estado/route");
const { POST: transcrever } = await import("../transcrever/route");

const VARIAVEIS = ["AGENTE_AUDIO", "AGENTE_DESLIGADO", "STT_PROVEDOR", "VERCEL_ENV"];
const guardadas: Record<string, string | undefined> = {};

function pedirEstado() {
  return estado(new Request("http://localhost/api/agente/estado") as never);
}

function mandarAudio() {
  const corpo = new FormData();
  corpo.append("audio", new Blob([new Uint8Array(2000)], { type: "audio/webm" }), "resposta.webm");
  corpo.append("duracaoSegundos", "4");
  return transcrever(new Request("http://localhost/api/agente/transcrever", { method: "POST", body: corpo }) as never);
}

beforeEach(() => {
  for (const nome of VARIAVEIS) {
    guardadas[nome] = process.env[nome];
    delete process.env[nome];
  }
  process.env.STT_PROVEDOR = "falso";
  vi.clearAllMocks();
  verifyUserAtivoMock.mockResolvedValue({ id: "user-1", contaId: "conta-1", role: "ADMIN" });
  checkRateLimitMock.mockResolvedValue({ allowed: true });
  obterEstadoMock.mockResolvedValue({ ligado: true, nome: "Kubo", imagemUrl: null, percentual: 40, pendentes: 3, criticas: 0, proxima: null });
});

afterEach(() => {
  for (const nome of VARIAVEIS) {
    if (guardadas[nome] === undefined) delete process.env[nome];
    else process.env[nome] = guardadas[nome];
  }
});

describe("áudio do Kubo desligado (padrão)", () => {
  it("o estado não oferece microfone nem transcrição, mesmo com provedor configurado", async () => {
    const resposta = await pedirEstado();
    expect(resposta.status).toBe(200);
    expect(await resposta.json()).toMatchObject({ audio: false, transcricaoServidor: false, percentual: 40 });
  });

  it("a transcrição responde 404 sem gastar o limite de chamadas", async () => {
    const resposta = await mandarAudio();
    expect(resposta.status).toBe(404);
    expect(await resposta.json()).toMatchObject({ codigo: "AUDIO_DESLIGADO" });
    expect(checkRateLimitMock).not.toHaveBeenCalled();
  });
});

describe("AGENTE_AUDIO=1 liga o áudio", () => {
  it("o estado oferece o microfone e a transcrição do servidor", async () => {
    process.env.AGENTE_AUDIO = "1";
    expect(await (await pedirEstado()).json()).toMatchObject({ audio: true, transcricaoServidor: true });
  });

  it("a transcrição devolve o texto ouvido", async () => {
    process.env.AGENTE_AUDIO = "1";
    const resposta = await mandarAudio();
    expect(resposta.status).toBe(200);
    expect(await resposta.json()).toEqual({ texto: "doze reais" });
    expect(checkRateLimitMock).toHaveBeenCalledTimes(1);
  });
});
