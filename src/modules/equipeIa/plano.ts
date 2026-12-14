import { prisma } from "@/lib/prisma";
import { obterConfiguracaoComercial } from "@/modules/comercial/configuracao";
import { MICRO_POR_CENTAVO } from "@/modules/ia/precos";
import { cicloDoMes, type CicloOrcamento } from "./orcamento";
import { planoIncluido, tetoEmCentavos, type OfertaEquipeIa } from "./oferta";
import { assinaturaVigente, testeAtivo } from "./assinatura";
import { agentesDoPlanoId } from "./agentesDoPlano";
import type { IdAgente } from "./agentes";

export type OrigemPlano = "INCLUIDO" | "ASSINATURA" | "TESTE";

export interface PlanoDaConta {
  planoId: string;
  nome: string;
  origem: OrigemPlano;
  ciclo: CicloOrcamento;
  creditosDoCiclo: number;
  tetoMicro: number;
  temCreditoPago: boolean;
  testeAte: Date | null;
  oferta: OfertaEquipeIa;
  chavePropria?: boolean;
}

export const PLANO_CHAVE_PROPRIA = "chave-propria";

export async function obterOfertaEquipe(): Promise<OfertaEquipeIa> {
  return (await obterConfiguracaoComercial()).equipeIa;
}

export async function temCreditoComprado(contaId: string, agora: Date): Promise<boolean> {
  const lote = await prisma.loteCreditoIa.findFirst({
    where: { contaId, origem: "COMPRA", validoAte: { gt: agora }, quantidadeRestante: { gt: 0 } },
    select: { id: true },
  });
  return Boolean(lote);
}

export async function planoDaConta(contaId: string, agora: Date = new Date()): Promise<PlanoDaConta> {
  const [oferta, config, pago, teste, assinatura] = await Promise.all([
    obterOfertaEquipe(),
    prisma.configuracaoEquipeIa.findUnique({ where: { contaId }, select: { tetoMicroManual: true } }),
    temCreditoComprado(contaId, agora),
    testeAtivo(contaId, agora),
    prisma.assinaturaEquipeIa.findUnique({ where: { contaId } }),
  ]);
  const teto = (creditos: number) =>
    config?.tetoMicroManual !== null && config?.tetoMicroManual !== undefined ? Number(config.tetoMicroManual) : tetoEmCentavos(creditos, oferta) * MICRO_POR_CENTAVO;
  if (assinatura && assinaturaVigente(assinatura, agora) && assinatura.plano === PLANO_CHAVE_PROPRIA) {
    return {
      planoId: PLANO_CHAVE_PROPRIA,
      nome: "Chave própria",
      origem: "ASSINATURA",
      ciclo: { chave: `plano:${assinatura.periodoInicio!.toISOString()}`, inicio: assinatura.periodoInicio!, fim: assinatura.periodoFim! },
      creditosDoCiclo: 0,
      tetoMicro: 0,
      temCreditoPago: false,
      testeAte: null,
      oferta,
      chavePropria: true,
    };
  }
  if (assinatura && assinaturaVigente(assinatura, agora)) {
    const plano = oferta.planos.find((p) => p.id === assinatura.plano);
    return {
      planoId: assinatura.plano,
      nome: plano?.nome ?? assinatura.plano,
      origem: "ASSINATURA",
      ciclo: { chave: `plano:${assinatura.periodoInicio!.toISOString()}`, inicio: assinatura.periodoInicio!, fim: assinatura.periodoFim! },
      creditosDoCiclo: assinatura.creditosMes,
      tetoMicro: teto(assinatura.creditosMes),
      temCreditoPago: true,
      testeAte: null,
      oferta,
    };
  }
  const incluido = planoIncluido(oferta);
  const creditos = (incluido?.creditosMes ?? 0) + (teste?.creditos ?? 0);
  return {
    planoId: teste ? "teste" : incluido?.id ?? "nenhum",
    nome: teste ? "Teste grátis" : incluido?.nome ?? "Sem plano",
    origem: teste ? "TESTE" : "INCLUIDO",
    ciclo: cicloDoMes(agora),
    creditosDoCiclo: creditos,
    tetoMicro: teto(creditos),
    temCreditoPago: pago,
    testeAte: teste?.ate ?? null,
    oferta,
  };
}

export async function garantirCreditosIncluidos(contaId: string, plano: PlanoDaConta, agora: Date = new Date()): Promise<boolean> {
  if (plano.origem !== "INCLUIDO") return false;
  const incluido = planoIncluido(plano.oferta);
  if (!incluido || incluido.creditosMes <= 0) return false;
  const ligada = await prisma.configuracaoEquipeIa.findUnique({ where: { contaId }, select: { ligada: true } });
  if (!ligada?.ligada) return false;
  const { concederLote } = await import("@/modules/ia/creditos");
  const { novo } = await concederLote(
    {
      contaId,
      origem: "PLANO",
      quantidade: incluido.creditosMes,
      validoAte: plano.ciclo.fim,
      chaveIdempotencia: `equipe-incluido:${contaId}:${plano.ciclo.chave}`,
      descricao: `${incluido.nome} da Equipe IA: ${incluido.creditosMes} créditos do mês`,
    },
    agora
  );
  return novo;
}

export async function agentesDoPlano(contaId: string, agora: Date = new Date()): Promise<IdAgente[]> {
  const plano = await planoDaConta(contaId, agora);
  return agentesDoPlanoId(plano.oferta, plano.planoId);
}
