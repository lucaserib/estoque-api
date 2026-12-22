import { prisma } from "@/lib/prisma";
import { obterSituacaoConta } from "@/modules/conta/situacao";
import { modeloRapido } from "@/modules/ia/config";
import { obterTabelaPrecos, precoDoModelo } from "@/modules/ia/precos";
import { contasLiberadasDaEquipe, degustacaoGeralLigada, equipeIaLigadaNoServidor } from "./config";
import { obterConfiguracaoPlataforma, type ConfiguracaoPlataforma } from "./configuracao";

export type MotivoSemEquipe = "SERVIDOR" | "ADMIN" | "CONTA_NAO_LIBERADA" | "ASSINATURA_SKUBO" | "SEM_PRECO";

export interface EntradaAcesso {
  ligadaNoServidor: boolean;
  interruptorAdmin: boolean;
  contaLiberada: boolean;
  assinaturaSkuboAtiva: boolean;
  precoDoModeloRapido: boolean;
}

export function decidirAcesso(entrada: EntradaAcesso): MotivoSemEquipe | null {
  if (!entrada.ligadaNoServidor) return "SERVIDOR";
  if (!entrada.interruptorAdmin) return "ADMIN";
  if (!entrada.contaLiberada) return "CONTA_NAO_LIBERADA";
  if (!entrada.assinaturaSkuboAtiva) return "ASSINATURA_SKUBO";
  if (!entrada.precoDoModeloRapido) return "SEM_PRECO";
  return null;
}

export const TEXTO_DO_MOTIVO: Record<MotivoSemEquipe, string> = {
  SERVIDOR: "A Equipe IA ainda não foi ligada no Skubo.",
  ADMIN: "A Equipe IA está pausada pela equipe Skubo.",
  CONTA_NAO_LIBERADA: "A Equipe IA ainda não está liberada para a sua loja. O resto do Skubo segue funcionando normalmente.",
  ASSINATURA_SKUBO: "A equipe para quando a assinatura do Skubo não está ativa. Os dados ficam guardados.",
  SEM_PRECO: "A Equipe IA está sem a tabela de preços do modelo e não liga até ela ser cadastrada.",
};

export function contaEstaLiberada(contaId: string, email: string | null, plataforma: Pick<ConfiguracaoPlataforma, "liberarTodas" | "contasLiberadas">): boolean {
  if (plataforma.liberarTodas || degustacaoGeralLigada()) return true;
  const lista = new Set([...contasLiberadasDaEquipe(), ...plataforma.contasLiberadas.map((c) => c.toLowerCase())]);
  return lista.has(contaId.toLowerCase()) || Boolean(email && lista.has(email.toLowerCase()));
}

export interface AcessoEquipe {
  disponivel: boolean;
  motivo: MotivoSemEquipe | null;
  texto: string | null;
}

export function vemNaAssinatura(entrada: EntradaAcesso): boolean {
  return decidirAcesso({ ...entrada, assinaturaSkuboAtiva: true }) === null;
}

async function lerEntrada(contaId: string, agora: Date): Promise<EntradaAcesso> {
  const [plataforma, dono, situacao, tabela] = await Promise.all([
    obterConfiguracaoPlataforma(),
    prisma.user.findUnique({ where: { id: contaId }, select: { email: true } }),
    obterSituacaoConta(contaId, agora),
    obterTabelaPrecos(),
  ]);
  return {
    ligadaNoServidor: equipeIaLigadaNoServidor(),
    interruptorAdmin: plataforma.ligada,
    contaLiberada: contaEstaLiberada(contaId, dono?.email ?? null, plataforma),
    assinaturaSkuboAtiva: situacao.podeUsar,
    precoDoModeloRapido: precoDoModelo(tabela, modeloRapido()) !== null,
  };
}

export async function obterAcessoEquipe(contaId: string, agora: Date = new Date()): Promise<AcessoEquipe> {
  const motivo = decidirAcesso(await lerEntrada(contaId, agora));
  return { disponivel: motivo === null, motivo, texto: motivo ? TEXTO_DO_MOTIVO[motivo] : null };
}

export async function equipeVemNaAssinatura(contaId: string, agora: Date = new Date()): Promise<boolean> {
  return vemNaAssinatura(await lerEntrada(contaId, agora));
}
