import { prisma } from "@/lib/prisma";
import type { ConfiguracaoAgente } from "./configuracao";
import { agenteDesligadoPorAmbiente } from "./configuracao";
import { inicioDoDiaEmSaoPaulo } from "./limites";
import type { ContextoAgente } from "./tipos";

export interface PreferenciasAgente {
  abrirSozinho: boolean;
}

export async function lerPreferenciasAgente(userId: string): Promise<PreferenciasAgente> {
  const usuario = await prisma.user.findUnique({ where: { id: userId }, select: { agenteAbrirSozinho: true } });
  return { abrirSozinho: usuario?.agenteAbrirSozinho ?? true };
}

export async function salvarPreferenciasAgente(userId: string, preferencias: PreferenciasAgente): Promise<PreferenciasAgente> {
  await prisma.user.update({ where: { id: userId }, data: { agenteAbrirSozinho: preferencias.abrirSozinho } });
  return preferencias;
}

export async function podeAbrirSozinho(
  contexto: ContextoAgente,
  configuracao: Pick<ConfiguracaoAgente, "ligado" | "aberturaAutomatica">,
  criticas: number,
  agora: Date = new Date()
): Promise<boolean> {
  if (!configuracao.ligado || agenteDesligadoPorAmbiente() || !configuracao.aberturaAutomatica.ligada) return false;
  if (criticas === 0 || configuracao.aberturaAutomatica.maximoPorDia === 0) return false;
  const preferencias = await lerPreferenciasAgente(contexto.userId);
  if (!preferencias.abrirSozinho) return false;
  const hoje = await prisma.sessaoAgente.count({
    where: { userId: contexto.userId, origem: "AUTOMATICA", iniciadaEm: { gte: inicioDoDiaEmSaoPaulo(agora) } },
  });
  return hoje < configuracao.aberturaAutomatica.maximoPorDia;
}
