import { Prisma, type NivelAgente } from "@prisma/client";
import { AGENTES, type IdAgente } from "./agentes";

export const MODULOS_DO_CICLO_20_NO_CODIGO = {
  freteEstimado: false,
  liquido: false,
} as const;

function campoExiste(modelo: string, campo?: string): boolean {
  const encontrado = Prisma.dmmf.datamodel.models.find((m) => m.name === modelo);
  if (!encontrado) return false;
  return campo ? encontrado.fields.some((f) => f.name === campo) : true;
}

export interface DependenciaCiclo20 {
  id: string;
  descricao: string;
  presente: () => boolean;
}

export const DEPENDENCIAS_CICLO_20: DependenciaCiclo20[] = [
  {
    id: "conferencia-dinheiro",
    descricao: "Conferência do dinheiro (Ciclo 20, Fase 1)",
    presente: () => MODULOS_DO_CICLO_20_NO_CODIGO.liquido && campoExiste("VendaCanal", "diferencaLiquido"),
  },
  {
    id: "frete-estimado",
    descricao: "Frete estimado (Ciclo 20, Fase 3)",
    presente: () => MODULOS_DO_CICLO_20_NO_CODIGO.freteEstimado,
  },
  {
    id: "devolucao",
    descricao: "Devolução por unidade (Ciclo 20, Fase 4)",
    presente: () => campoExiste("VendaCanalItem", "unidadesDevolvidas") && campoExiste("VendaCanal", "devolucaoSituacao"),
  },
  {
    id: "ads-por-lucro",
    descricao: "Mercado Ads por lucro (Ciclo 20, Fase 5)",
    presente: () => campoExiste("RecomendacaoAds"),
  },
];

export function dependenciasFaltando(): DependenciaCiclo20[] {
  return DEPENDENCIAS_CICLO_20.filter((d) => !d.presente());
}

export function nivelMaximoPermitido(agente: IdAgente): NivelAgente {
  if (AGENTES[agente].dependeDoCiclo20 && dependenciasFaltando().length > 0) return "OBSERVA";
  return "FAZ_COM_LIMITE";
}

export interface ProntidaoAgente {
  agente: IdAgente;
  disponivel: boolean;
  nivelMaximo: NivelAgente;
  motivos: string[];
}

export function prontidaoDosAgentes(): ProntidaoAgente[] {
  const faltando = dependenciasFaltando();
  return (Object.keys(AGENTES) as IdAgente[]).map((agente) => {
    const definicao = AGENTES[agente];
    const motivos: string[] = [];
    if (!definicao.disponivel) motivos.push("Chega na Entrega B da Equipe IA.");
    if (definicao.dependeDoCiclo20 && faltando.length > 0) {
      motivos.push(`Travado em Observa até o Ciclo 20 entrar: falta ${faltando.map((d) => d.descricao).join(", ")}.`);
    }
    return { agente, disponivel: definicao.disponivel, nivelMaximo: nivelMaximoPermitido(agente), motivos };
  });
}
