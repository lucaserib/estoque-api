import Anthropic, { AuthenticationError, PermissionDeniedError } from "@anthropic-ai/sdk";
import { prisma } from "@/lib/prisma";
import { decryptToken, encryptToken } from "@/lib/tokenCrypto";
import { usarProvedorFalso } from "./config";

export type SituacaoChave = "PENDENTE" | "ATIVA" | "INVALIDA" | "SEM_SALDO";

export class ChavePropriaError extends Error {
  constructor(
    mensagem: string,
    readonly status: 400 | 403 | 404 | 409 | 503 = 400,
    readonly codigo = "CHAVE_PROPRIA"
  ) {
    super(mensagem);
    this.name = "ChavePropriaError";
  }
}

export function chavePropriaDisponivel(): boolean {
  return Boolean(process.env.TOKEN_ENCRYPTION_KEY?.trim());
}

export function conferirFormatoDaChave(chave: string): { ok: true } | { ok: false; motivo: string } {
  const valor = chave ?? "";
  if (/^sk-ant-(oat|ort|sid)/.test(valor.trim())) {
    return { ok: false, motivo: "Essa é uma chave da assinatura da Claude (login), que a Anthropic não permite usar em outro app. Crie uma chave de API no Console da Anthropic e cole aqui." };
  }
  if (!valor.trim()) return { ok: false, motivo: "Cole a chave de API." };
  if (/\s/.test(valor.trim())) return { ok: false, motivo: "A chave não tem espaço. Copie de novo do Console da Anthropic." };
  if (!valor.trim().startsWith("sk-ant-api")) return { ok: false, motivo: "Só aceitamos chave de API do Console da Anthropic, que começa com sk-ant-api." };
  if (valor.trim().length < 60) return { ok: false, motivo: "A chave parece incompleta. Copie de novo do Console da Anthropic." };
  return { ok: true };
}

export type TestadorDeChave = (apiKey: string) => Promise<SituacaoChave>;

export const testarChaveNaAnthropic: TestadorDeChave = async (apiKey) => {
  if (usarProvedorFalso()) return apiKey.includes("invalida") ? "INVALIDA" : "ATIVA";
  try {
    await new Anthropic({ apiKey, timeout: 15_000, maxRetries: 0 }).models.list({ limit: 1 });
    return "ATIVA";
  } catch (error) {
    if (error instanceof AuthenticationError || error instanceof PermissionDeniedError) return "INVALIDA";
    throw new ChavePropriaError("Não consegui falar com a Anthropic agora. Tente de novo em instantes.", 503, "ANTHROPIC_FORA");
  }
};

export interface SituacaoPublica {
  disponivel: boolean;
  temChave: boolean;
  final: string | null;
  situacao: SituacaoChave | null;
  testadaEm: string | null;
  limiteMensalDolares: number | null;
}

export async function situacaoDaChave(contaId: string): Promise<SituacaoPublica> {
  const linha = await prisma.credencialIaConta.findUnique({ where: { contaId }, select: { final: true, situacao: true, testadaEm: true, limiteMensalDolarCentavos: true } });
  return {
    disponivel: chavePropriaDisponivel(),
    temChave: Boolean(linha),
    final: linha?.final ?? null,
    situacao: (linha?.situacao as SituacaoChave | undefined) ?? null,
    testadaEm: linha?.testadaEm?.toISOString() ?? null,
    limiteMensalDolares: linha?.limiteMensalDolarCentavos === null || linha?.limiteMensalDolarCentavos === undefined ? null : linha.limiteMensalDolarCentavos / 100,
  };
}

export async function salvarChavePropria(entrada: { contaId: string; chave: string; autorId: string; limiteMensalDolares: number | null; testador?: TestadorDeChave }): Promise<SituacaoPublica> {
  if (!chavePropriaDisponivel()) throw new ChavePropriaError("A chave própria ainda não está disponível.", 503, "CHAVE_PROPRIA_DESLIGADA");
  const formato = conferirFormatoDaChave(entrada.chave);
  if (!formato.ok) throw new ChavePropriaError(formato.motivo, 400, "CHAVE_INVALIDA");
  const chave = entrada.chave.trim();
  const situacao = await (entrada.testador ?? testarChaveNaAnthropic)(chave);
  const dados = {
    chaveCifrada: encryptToken(chave),
    final: chave.slice(-4),
    situacao,
    testadaEm: new Date(),
    erro: situacao === "INVALIDA" ? "A Anthropic recusou a chave." : null,
    limiteMensalDolarCentavos: entrada.limiteMensalDolares === null ? null : Math.round(entrada.limiteMensalDolares * 100),
    criadaPor: entrada.autorId,
  };
  await prisma.credencialIaConta.upsert({ where: { contaId: entrada.contaId }, create: { contaId: entrada.contaId, ...dados }, update: dados });
  if (situacao === "INVALIDA") throw new ChavePropriaError("A Anthropic recusou a chave. Confira se ela está ativa no Console e cole de novo.", 400, "CHAVE_RECUSADA");
  return situacaoDaChave(entrada.contaId);
}

export async function apagarChavePropria(contaId: string): Promise<void> {
  await prisma.credencialIaConta.deleteMany({ where: { contaId } });
}

export async function chaveAtivaDaConta(contaId: string): Promise<{ apiKey: string; limiteMensalDolarCentavos: number | null } | null> {
  if (!chavePropriaDisponivel()) return null;
  const linha = await prisma.credencialIaConta.findUnique({ where: { contaId } });
  if (!linha || linha.situacao !== "ATIVA") return null;
  return { apiKey: decryptToken(linha.chaveCifrada), limiteMensalDolarCentavos: linha.limiteMensalDolarCentavos };
}

export async function marcarFalhaDaChave(contaId: string, situacao: "INVALIDA" | "SEM_SALDO", agora: Date = new Date()): Promise<void> {
  const { count } = await prisma.credencialIaConta.updateMany({ where: { contaId, situacao: "ATIVA" }, data: { situacao, erro: situacao === "SEM_SALDO" ? "Sem saldo na Anthropic." : "A Anthropic recusou a chave.", testadaEm: agora } });
  if (count === 0) return;
  await prisma.configuracaoEquipeIa.updateMany({ where: { contaId }, data: { pausada: true } });
  await prisma.notification.create({
    data: {
      userId: contaId,
      type: "EQUIPE",
      title: situacao === "SEM_SALDO" ? "A chave da Anthropic ficou sem saldo" : "A Anthropic recusou a chave da loja",
      body: situacao === "SEM_SALDO" ? "A equipe pausou. Ponha saldo no Console da Anthropic e despause a equipe na Sala." : "A equipe pausou. Cole uma chave nova em Chave própria e despause a equipe na Sala.",
      link: "/equipe-ia/chave-propria",
    },
  });
}
