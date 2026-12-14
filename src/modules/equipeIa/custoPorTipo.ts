import { prisma } from "@/lib/prisma";
import { MICRO_POR_CENTAVO } from "@/modules/ia/precos";
import { AGENTE_DO_TESTE_ADMIN } from "./chamada";
import type { TipoGasto } from "./oferta";

export const TIPO_DE_GASTO_DO_TRABALHO: Record<string, TipoGasto> = {
  responder_pergunta: "resposta",
  responder_mensagem: "resposta",
  buscar_perguntas: "resposta",
  dossie_reclamacao: "dossie",
  prazos_reclamacoes: "dossie",
  revisao_fichas: "revisao",
  ficha_pedida: "revisao",
  precos_do_dia: "analise",
  ads_do_dia: "analise",
  ads_semanal: "analise",
  anotar_pedido: "analise",
  ordem: "ordem",
  resumo_do_dia: "resumo",
  estoque_e_full: "resumo",
};

export interface LinhaDeCustoPorTipo {
  tipo: string;
  trabalhos: number;
  custoMicroCentavos: bigint;
}

export interface CustoPorTipoDeGasto {
  custoPorTrabalhoCentavos: Partial<Record<TipoGasto, number>>;
  trabalhos: Partial<Record<TipoGasto, number>>;
}

export function custoMedioPorTipoDeGasto(linhas: LinhaDeCustoPorTipo[]): CustoPorTipoDeGasto {
  const soma = new Map<TipoGasto, { micro: bigint; trabalhos: number }>();
  for (const linha of linhas) {
    const gasto = TIPO_DE_GASTO_DO_TRABALHO[linha.tipo];
    if (!gasto || linha.trabalhos <= 0) continue;
    const atual = soma.get(gasto) ?? { micro: 0n, trabalhos: 0 };
    soma.set(gasto, { micro: atual.micro + linha.custoMicroCentavos, trabalhos: atual.trabalhos + linha.trabalhos });
  }
  const custoPorTrabalhoCentavos: Partial<Record<TipoGasto, number>> = {};
  const trabalhos: Partial<Record<TipoGasto, number>> = {};
  for (const [gasto, { micro, trabalhos: total }] of soma) {
    custoPorTrabalhoCentavos[gasto] = Math.round((Number(micro) / MICRO_POR_CENTAVO / total) * 1000) / 1000;
    trabalhos[gasto] = total;
  }
  return { custoPorTrabalhoCentavos, trabalhos };
}

export async function custoPorTipoDeTrabalho(dias = 30, agora: Date = new Date()): Promise<CustoPorTipoDeGasto> {
  const desde = new Date(agora.getTime() - dias * 86_400_000);
  const linhas = await prisma.$queryRaw<Array<{ tipo: string; trabalhos: bigint; custo: bigint | null }>>`
    SELECT t."tipo" AS tipo, COUNT(DISTINCT t."id") AS trabalhos, SUM(u."custoMicroCentavos") AS custo
    FROM "usos_ia" u
    JOIN "trabalhos_equipe_ia" t ON t."id" = u."trabalhoId"
    WHERE u."createdAt" >= ${desde} AND u."origemChave" = 'PLATAFORMA' AND (u."agente" IS NULL OR u."agente" <> ${AGENTE_DO_TESTE_ADMIN})
    GROUP BY t."tipo"`;
  return custoMedioPorTipoDeGasto(linhas.map((l) => ({ tipo: l.tipo, trabalhos: Number(l.trabalhos), custoMicroCentavos: BigInt(l.custo ?? 0) })));
}
