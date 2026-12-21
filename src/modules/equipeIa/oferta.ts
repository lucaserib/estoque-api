import { z } from "zod";
import { agentesDoPlanoId } from "./agentesDoPlano";
import { reaisDeCentavos, simularPlano } from "./simulador";

const idPlano = z.string().trim().regex(/^[a-z0-9-]{2,30}$/, "O id do plano usa só letras minúsculas, números e hífen.");

export const planoEquipeSchema = z.object({
  id: idPlano,
  nome: z.string().trim().min(1).max(40),
  descricao: z.string().trim().max(120),
  precoCentavos: z.number().int().min(0),
  creditosMes: z.number().int().min(0).max(100_000),
  contasMl: z.number().int().min(1).max(50),
  beneficios: z.array(z.string().trim().min(1).max(80)).max(6),
  incluido: z.boolean(),
  ativo: z.boolean(),
  aceitaPrejuizo: z.boolean(),
  motivoPrejuizo: z.string().trim().max(200).nullable(),
  agentes: z.array(z.enum(["kubo", "nina", "caio", "duda", "teo", "lia", "beto"])).max(7).optional(),
});

export const gastoPorTrabalhoSchema = z.object({
  resposta: z.number().int().min(0).max(50),
  explicacao: z.number().int().min(0).max(50),
  ordem: z.number().int().min(0).max(50),
  dossie: z.number().int().min(0).max(50),
  revisao: z.number().int().min(0).max(50),
  analise: z.number().int().min(0).max(50),
  resumo: z.number().int().min(0).max(50),
});

export const minutosPoupadosSchema = z.object({
  resposta: z.number().min(0).max(120),
  mensagem: z.number().min(0).max(120),
  dossie: z.number().min(0).max(240),
  ordem: z.number().min(0).max(120),
});

export const custosDaOfertaSchema = z.object({
  taxaPagamentoPercentual: z.number().min(0).max(30),
  impostoPercentual: z.number().min(0).max(40),
  infraCentavosPorLoja: z.number().int().min(0).max(100_000),
  usoTipicoPercentual: z.number().min(0).max(100),
  custoTipicoPorCreditoCentavos: z.number().min(0).max(100),
  custoPorTrabalhoCentavos: z
    .object({ resposta: z.number().min(0).max(1000), explicacao: z.number().min(0).max(1000), ordem: z.number().min(0).max(1000), dossie: z.number().min(0).max(1000), revisao: z.number().min(0).max(1000), analise: z.number().min(0).max(1000), resumo: z.number().min(0).max(1000) })
    .partial()
    .optional(),
});

export type CustosDaOferta = z.infer<typeof custosDaOfertaSchema>;

export const CUSTOS_PADRAO: CustosDaOferta = {
  taxaPagamentoPercentual: 4.99,
  impostoPercentual: 6,
  infraCentavosPorLoja: 200,
  usoTipicoPercentual: 40,
  custoTipicoPorCreditoCentavos: 1,
};

const fracao = z.number().min(0).max(1);

export const fracaoPorAgenteSchema = z.object({ kubo: fracao, nina: fracao, caio: fracao, duda: fracao, teo: fracao, lia: fracao, beto: fracao });

export const FRACAO_PADRAO: z.infer<typeof fracaoPorAgenteSchema> = { nina: 0.35, caio: 0.15, lia: 0.15, kubo: 0.1, duda: 0.1, teo: 0.1, beto: 0.05 };

export const ofertaEquipeIaSchema = z
  .object({
    planos: z.array(planoEquipeSchema).min(1).max(8),
    gastoPorTrabalho: gastoPorTrabalhoSchema,
    fatorTetoCentavosPorCredito: z.number().positive().max(100),
    teste: z.object({ dias: z.number().int().min(0).max(60), creditos: z.number().int().min(0).max(10_000) }),
    chavePropria: z.object({ precoCentavos: z.number().int().min(0), contasMl: z.number().int().min(1).max(50), ativo: z.boolean() }),
    implantacao: z.object({ precoCentavos: z.number().int().min(0), descricao: z.string().trim().max(240), ativo: z.boolean() }),
    minutosPoupados: minutosPoupadosSchema,
    custos: custosDaOfertaSchema.default(CUSTOS_PADRAO),
    fracaoPorAgente: fracaoPorAgenteSchema.default(FRACAO_PADRAO),
    textos: z.object({ titulo: z.string().trim().min(1).max(80), subtitulo: z.string().trim().max(240) }),
  })
  .superRefine((dados, ctx) => {
    const ids = dados.planos.map((p) => p.id);
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", path: ["planos"], message: "Cada plano precisa de um id diferente." });
    if (dados.planos.filter((p) => p.incluido).length > 1) {
      ctx.addIssue({ code: "custom", path: ["planos"], message: "Só um plano pode vir incluído na assinatura do Skubo." });
    }
    dados.planos.forEach((plano, indice) => {
      if (!plano.ativo || plano.incluido) return;
      if (plano.aceitaPrejuizo && !plano.motivoPrejuizo?.trim()) {
        ctx.addIssue({ code: "custom", path: ["planos", indice, "motivoPrejuizo"], message: `${plano.nome}: escreva o motivo de aceitar prejuízo.` });
        return;
      }
      const piorCaso = simularPlano(plano, dados, { agentes: agentesDoPlanoId(dados, plano.id) }).piorCaso.sobraCentavos;
      if (piorCaso < 0 && !plano.aceitaPrejuizo) {
        ctx.addIssue({
          code: "custom",
          path: ["planos", indice, "precoCentavos"],
          message: `${plano.nome}: no pior caso o plano dá prejuízo de ${reaisDeCentavos(-piorCaso)} por loja. Ajuste preço, créditos ou teto, ou marque "aceito prejuízo" com o motivo.`,
        });
      }
    });
  });

export type PlanoEquipe = z.infer<typeof planoEquipeSchema>;
export type GastoPorTrabalho = z.infer<typeof gastoPorTrabalhoSchema>;
export type TipoGasto = keyof GastoPorTrabalho;
export type OfertaEquipeIa = z.infer<typeof ofertaEquipeIaSchema>;

function plano(id: string, nome: string, descricao: string, precoCentavos: number, creditosMes: number, contasMl: number, beneficios: string[], incluido = false): PlanoEquipe {
  return { id, nome, descricao, precoCentavos, creditosMes, contasMl, beneficios, incluido, ativo: true, aceitaPrejuizo: false, motivoPrejuizo: null };
}

export const OFERTA_PADRAO: OfertaEquipeIa = {
  planos: [
    plano("degustacao", "Degustação", "Incluída na assinatura do Skubo.", 0, 30, 1, ["Para conhecer a equipe com perguntas reais"], true),
    plano("essencial", "Essencial", "Para a loja que começa a perder pergunta.", 5900, 500, 1, ["Uma conta do Mercado Livre", "Aprovação no celular", "Resumo todo dia às 8h"]),
    plano("profissional", "Profissional", "Para quem vende todo dia e cuida de preço e Ads.", 12900, 1500, 2, [
      "Até 2 contas do Mercado Livre",
      "Agentes que fazem dentro do limite",
      "Resumo todo dia às 8h",
    ]),
    plano("escala", "Escala", "Para a operação com equipe e muitos pedidos.", 29700, 4000, 5, ["Até 5 contas do Mercado Livre", "Agentes que fazem dentro do limite", "Atendimento prioritário"]),
  ],
  gastoPorTrabalho: { resposta: 1, explicacao: 1, ordem: 5, dossie: 5, revisao: 5, analise: 5, resumo: 0 },
  fatorTetoCentavosPorCredito: 4.5,
  teste: { dias: 7, creditos: 60 },
  chavePropria: { precoCentavos: 4900, contasMl: 2, ativo: false },
  implantacao: { precoCentavos: 49700, descricao: "Duas chamadas de vídeo, custos e limites configurados e 14 dias de acompanhamento.", ativo: true },
  minutosPoupados: { resposta: 4, mensagem: 5, dossie: 20, ordem: 5 },
  custos: CUSTOS_PADRAO,
  fracaoPorAgente: FRACAO_PADRAO,
  textos: {
    titulo: "Contrate a equipe do tamanho da loja",
    subtitulo: "O que muda entre os planos é quem entra na equipe e quanto trabalho cabe no mês. Sem cobrança surpresa: quando os créditos acabam, a equipe avisa e para.",
  },
};

export function lerOferta(valor: unknown): OfertaEquipeIa {
  const lido = ofertaEquipeIaSchema.safeParse(valor);
  return lido.success ? lido.data : OFERTA_PADRAO;
}

export function tetoEmCentavos(creditos: number, oferta: Pick<OfertaEquipeIa, "fatorTetoCentavosPorCredito">): number {
  return Math.round(creditos * oferta.fatorTetoCentavosPorCredito);
}

export function planoIncluido(oferta: Pick<OfertaEquipeIa, "planos">): PlanoEquipe | null {
  return oferta.planos.find((p) => p.incluido && p.ativo) ?? null;
}
