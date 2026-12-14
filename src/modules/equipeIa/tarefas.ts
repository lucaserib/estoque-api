import type { RecursoIa } from "@prisma/client";
import type { IdAgente } from "./agentes";
import { VERSAO_PROMPT_EXPLICACAO } from "./explicar";
import { VERSAO_PROMPT_KUBO } from "./kubo/prompt";
import { VERSAO_PROMPT_RESUMO } from "./kubo/resumo";
import { VERSAO_PROMPT_CONFERENCIA, VERSAO_PROMPT_NINA } from "./nina/prompt";
import type { TipoGasto } from "./oferta";

export interface TarefaDeModelo {
  id: string;
  agente: IdAgente;
  rotulo: string;
  recurso: RecursoIa;
  versaoPrompt: string;
  modelo: "DO_AGENTE" | "RAPIDO";
  gasto: TipoGasto | null;
  observacao: string;
}

export const TAREFAS_DE_MODELO: TarefaDeModelo[] = [
  {
    id: "nina.resposta",
    agente: "nina",
    rotulo: "Rascunho da resposta ao comprador",
    recurso: "EQUIPE_RESPOSTA",
    versaoPrompt: VERSAO_PROMPT_NINA,
    modelo: "DO_AGENTE",
    gasto: "resposta",
    observacao: "Com o rápido, a resposta que não passa na conferência é reescrita pelo principal.",
  },
  {
    id: "nina.conferencia",
    agente: "nina",
    rotulo: "Segunda conferência nas perguntas de risco",
    recurso: "EQUIPE_CONFERENCIA",
    versaoPrompt: VERSAO_PROMPT_CONFERENCIA,
    modelo: "RAPIDO",
    gasto: null,
    observacao: "Sempre o rápido. Já está incluída no crédito da resposta.",
  },
  {
    id: "kubo.ordem",
    agente: "kubo",
    rotulo: "Pedido ao Kubo, por texto ou áudio",
    recurso: "EQUIPE_ORDEM",
    versaoPrompt: VERSAO_PROMPT_KUBO,
    modelo: "DO_AGENTE",
    gasto: "ordem",
    observacao: "Com o principal, cai para o rápido quando o teto da loja passa de 80%.",
  },
  {
    id: "kubo.resumo",
    agente: "kubo",
    rotulo: "Resumo do dia",
    recurso: "EQUIPE_RESUMO",
    versaoPrompt: VERSAO_PROMPT_RESUMO,
    modelo: "RAPIDO",
    gasto: "resumo",
    observacao: "Sempre o rápido. Os números são feitos por código; o modelo só escreve.",
  },
  {
    id: "explicacao",
    agente: "nina",
    rotulo: "Explicação de uma proposta",
    recurso: "EQUIPE_EXPLICACAO",
    versaoPrompt: VERSAO_PROMPT_EXPLICACAO,
    modelo: "RAPIDO",
    gasto: "explicacao",
    observacao: "Sempre o rápido, com o agente da proposta.",
  },
];
