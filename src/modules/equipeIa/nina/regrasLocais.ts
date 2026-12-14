import { z } from "zod";
import { normalizar } from "./classes";
import type { ContextoResposta } from "./contexto";

export const modeloRespostaSchema = z.object({
  id: z.string().trim().min(1).max(40),
  nome: z.string().trim().min(1).max(60),
  palavras: z.array(z.string().trim().min(2).max(40)).min(1).max(12),
  texto: z.string().trim().min(2).max(2000),
});

export type ModeloResposta = z.infer<typeof modeloRespostaSchema>;

export function lerModelosDeResposta(valor: unknown): ModeloResposta[] {
  const lido = z.array(modeloRespostaSchema).safeParse(valor);
  return lido.success ? lido.data : [];
}

const SO_ESTOQUE = /^(ola[,!. ]*)?(bom dia|boa tarde|boa noite)?[,!. ]*(ainda )?(tem|tem estoque|tem disponivel|esta disponivel|disponivel|tem a pronta entrega|tem pronta entrega|pronta entrega)[?!. ]*$/;

function saudacao(tom: string): string {
  return tom === "FORMAL" ? "Olá, tudo bem?" : "Olá!";
}

export function responderPorRegra(contexto: ContextoResposta, modelos: ModeloResposta[]): { texto: string; regra: string } | null {
  const pergunta = normalizar(contexto.pergunta).trim();
  for (const modelo of modelos) {
    const achou = modelo.palavras.some((palavra) => new RegExp(`\\b${normalizar(palavra).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(pergunta));
    if (achou) return { texto: modelo.texto, regra: `modelo:${modelo.id}` };
  }
  if (SO_ESTOQUE.test(pergunta)) {
    const estoque = contexto.anuncio.estoqueVendavel;
    if (contexto.anuncio.variacoes.length > 1) return null;
    const texto =
      estoque > 0
        ? `${saudacao(contexto.tom)} Temos sim, ${estoque} ${estoque === 1 ? "unidade disponível" : "unidades disponíveis"} para compra agora.`
        : `${saudacao(contexto.tom)} No momento este anúncio está sem estoque.`;
    return { texto, regra: "estoque" };
  }
  return null;
}
