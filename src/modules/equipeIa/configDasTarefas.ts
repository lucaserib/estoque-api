import type { RecursoIa } from "@prisma/client";
import type { EsforcoIa } from "@/modules/ia/config";

export const ESFORCO_DO_RECURSO: Partial<Record<RecursoIa, EsforcoIa>> = {
  EQUIPE_RESPOSTA: "low",
  EQUIPE_CONFERENCIA: "low",
  EQUIPE_ORDEM: "medium",
  EQUIPE_RESUMO: "low",
  EQUIPE_EXPLICACAO: "low",
};

export const CACHE_DO_RECURSO: Partial<Record<RecursoIa, "5m" | "1h">> = {
  EQUIPE_RESPOSTA: "5m",
  EQUIPE_CONFERENCIA: "5m",
  EQUIPE_ORDEM: "5m",
  EQUIPE_RESUMO: "5m",
  EQUIPE_EXPLICACAO: "5m",
};
