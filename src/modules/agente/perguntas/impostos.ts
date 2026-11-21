import { z } from "zod";
import { RegimeTributario } from "@prisma/client";
import { lerPercentual, normalizar } from "../interpretacao/regras";
import { PAPEIS_DONO, type TipoPergunta } from "../tipos";
import { ROTULOS_FINAIS, botaoDeValor, botoesFinais, intencaoSemValor, perguntaDaConta } from "./comum";

function regimeDoTexto(texto: string): RegimeTributario | undefined {
  const base = normalizar(texto);
  if (/presumido/.test(base)) return "PRESUMIDO";
  if (/lucro real|\breal\b/.test(base)) return "REAL";
  if (/simples/.test(base)) return "SIMPLES";
  return undefined;
}

export const tipoImpostos: TipoPergunta = {
  chave: "impostos",
  titulo: "Impostos",
  papeis: PAPEIS_DONO,
  pesoPadrao: 10,
  textoPadrao: "Qual a sua alíquota de imposto sobre a venda? Ela entra na margem de cada venda.",
  botoesPadrao: { "simples-4": "Simples 4%", "simples-6": "Simples 6%", "simples-8": "Simples 8%", ...ROTULOS_FINAIS },
  variaveisDisponiveis: [],
  gerar(dados) {
    const etapa = dados.etapas.find((e) => e.id === 8);
    if (etapa?.status === "feito") return [];
    if (!etapa && (dados.configuracao.aliquotaImposto > 0 || dados.configuracao.regimeTributario !== "SIMPLES")) return [];
    return [perguntaDaConta("impostos", { critica: true, relevancia: 1 })];
  },
  botoes(_pergunta, rotulos) {
    return [
      botaoDeValor("simples-4", rotulos["simples-4"] ?? "Simples 4%", { aliquotaImposto: 0.04, regimeTributario: "SIMPLES" }),
      botaoDeValor("simples-6", rotulos["simples-6"] ?? "Simples 6%", { aliquotaImposto: 0.06, regimeTributario: "SIMPLES" }),
      botaoDeValor("simples-8", rotulos["simples-8"] ?? "Simples 8%", { aliquotaImposto: 0.08, regimeTributario: "SIMPLES" }),
      ...botoesFinais(rotulos),
    ];
  },
  campos() {
    return [
      { nome: "aliquotaImposto", rotulo: "Alíquota sobre a venda", tipo: "percentual", obrigatorio: true },
      {
        nome: "regimeTributario",
        rotulo: "Regime",
        tipo: "texto",
        obrigatorio: false,
        opcoes: [
          { valor: "SIMPLES", rotulo: "Simples Nacional" },
          { valor: "PRESUMIDO", rotulo: "Lucro Presumido" },
          { valor: "REAL", rotulo: "Lucro Real" },
        ],
      },
    ];
  },
  esquema: z.object({
    aliquotaImposto: z.number().min(0).max(0.4),
    regimeTributario: z.nativeEnum(RegimeTributario).optional(),
  }),
  interpretarPorRegra(texto) {
    const intencao = intencaoSemValor(texto);
    if (intencao) return intencao;
    const percentual = lerPercentual(texto);
    if (!percentual) return null;
    const regime = regimeDoTexto(texto);
    return {
      campos: { aliquotaImposto: percentual.valor, ...(regime ? { regimeTributario: regime } : {}) },
      confianca: percentual.confianca,
      intencao: "RESPOSTA",
      faltando: [],
    };
  },
  validar(campos) {
    const aliquota = campos.aliquotaImposto as number;
    const avisos = aliquota > 0.2 ? ["Alíquota alta para venda no varejo. Confere?"] : aliquota === 0 ? ["Alíquota zero: a margem vai sair sem imposto."] : [];
    return { erros: [], avisos };
  },
  paraOperacoes(campos) {
    return [
      {
        tipo: "CONFIGURACAO",
        campos: {
          aliquotaImposto: campos.aliquotaImposto as number,
          ...(campos.regimeTributario ? { regimeTributario: campos.regimeTributario as RegimeTributario } : {}),
        },
      },
    ];
  },
};
