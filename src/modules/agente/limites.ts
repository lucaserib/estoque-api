import type { RecursoIa } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { emailsAdminPlataforma } from "@/lib/adminPlataforma";
import { iaConfigurada, iaDesligada } from "@/modules/ia/config";
import { RECURSOS_DO_AGENTE } from "@/modules/ia/uso";
import { MICRO_POR_CENTAVO, somarCustoMicroCentavos } from "@/modules/ia/precos";
import { inicioDoMes } from "@/modules/financeiro/dominio/periodo";
import { enviarEmailSemFalhar } from "@/modules/email/enviar";
import { agenteDesligadoPorAmbiente, type ConfiguracaoAgente } from "./configuracao";

export const TETO_MENSAL_PADRAO_CENTAVOS = 10_000;
export const LIMIAR_AVISO_TETO = 0.8;

export type MotivoSemModelo = "DESLIGADO" | "IA_INDISPONIVEL" | "LIMITE_CONTA" | "TETO_PLATAFORMA";

export function tetoMensalCentavos(): number {
  const valor = Number(process.env.AGENTE_TETO_MENSAL_CENTAVOS?.trim());
  return Number.isFinite(valor) && valor > 0 ? Math.round(valor) : TETO_MENSAL_PADRAO_CENTAVOS;
}

export function inicioDoDiaEmSaoPaulo(agora: Date): Date {
  const dia = agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  return new Date(`${dia}T00:00:00-03:00`);
}

export async function chamadasDeHoje(contaId: string, recursos: RecursoIa[] = RECURSOS_DO_AGENTE, agora: Date = new Date()): Promise<number> {
  return prisma.usoIa.count({
    where: { userId: contaId, recurso: { in: recursos }, createdAt: { gte: inicioDoDiaEmSaoPaulo(agora) } },
  });
}

export async function custoDoAgenteNoMes(agora: Date = new Date()): Promise<number> {
  const micro = await somarCustoMicroCentavos({ recurso: { in: RECURSOS_DO_AGENTE }, agente: null, createdAt: { gte: inicioDoMes(agora) } });
  return micro / MICRO_POR_CENTAVO;
}

function mesDeReferencia(agora: Date): string {
  return agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
}

export async function situacaoDoTeto(agora: Date = new Date()): Promise<{ custo: number; teto: number; fracao: number }> {
  const [custo, teto] = [await custoDoAgenteNoMes(agora), tetoMensalCentavos()];
  const fracao = custo / Math.max(1, teto);
  if (fracao >= LIMIAR_AVISO_TETO) {
    const mes = mesDeReferencia(agora);
    const percentual = Math.round(fracao * 100);
    for (const email of emailsAdminPlataforma()) {
      await enviarEmailSemFalhar({
        modelo: "aviso-plataforma",
        para: email,
        categoria: "TRANSACIONAL",
        chaveIdempotencia: `agente-teto-${fracao >= 1 ? 100 : 80}:${mes}:${email}`,
        dados: {
          titulo: fracao >= 1 ? "O Kubo parou de usar IA neste mês" : "O Kubo passou de 80% do teto de IA do mês",
          texto:
            fracao >= 1
              ? `O custo estimado de IA do Kubo chegou a ${percentual}% do teto mensal (AGENTE_TETO_MENSAL_CENTAVOS). Até o mês virar, ele segue só com botões, regras locais e formulário.`
              : `O custo estimado de IA do Kubo está em ${percentual}% do teto mensal (AGENTE_TETO_MENSAL_CENTAVOS). Ao chegar em 100%, ele segue só com botões, regras locais e formulário.`,
          link: "/admin/agente",
          rotuloLink: "Ver o Kubo no admin",
        },
      });
    }
  }
  return { custo, teto, fracao };
}

export async function motivoSemModelo(
  contaId: string,
  configuracao: Pick<ConfiguracaoAgente, "ligado" | "limiteDiarioPorConta">,
  agora: Date = new Date()
): Promise<MotivoSemModelo | null> {
  if (!configuracao.ligado || agenteDesligadoPorAmbiente()) return "DESLIGADO";
  if (iaDesligada() || !iaConfigurada()) return "IA_INDISPONIVEL";
  if ((await chamadasDeHoje(contaId, RECURSOS_DO_AGENTE, agora)) >= configuracao.limiteDiarioPorConta) return "LIMITE_CONTA";
  if ((await situacaoDoTeto(agora)).fracao >= 1) return "TETO_PLATAFORMA";
  return null;
}
