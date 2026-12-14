import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { buscar } from "@/modules/equipeIa/conhecimento/busca";
import { ROTAS_DE_PEDIDO, ehTipoPedido } from "@/modules/equipeIa/quadro/catalogo";
import { definirFerramenta } from "./tipos";

const CAMADAS = {
  loja: ["MEMORIA_LOJA"],
  regras_ml: ["REGRA_ML"],
  skubo: ["BASE_SKUBO"],
  tudo: ["MEMORIA_LOJA", "REGRA_ML", "BASE_SKUBO"],
} as const;

export const buscarConhecimento = definirFerramenta({
  nome: "buscar_conhecimento",
  rotulo: "Procurando nas políticas e na memória da loja",
  descricao:
    "Busca nas políticas da loja (troca, garantia, nota fiscal, envio, horário), nas respostas que a loja já aprovou, nas regras do Mercado Livre que o Skubo segue e no manual do Skubo. Use para 'qual é a nossa política de troca', 'o que a gente costuma responder sobre voltagem', 'quantos caracteres cabem na resposta do ML'. Só lê.",
  esquema: z.object({
    consulta: z.string().trim().min(3).max(300).describe("O que procurar, em português."),
    onde: z.enum(["loja", "regras_ml", "skubo", "tudo"]).default("tudo").describe("loja = políticas e respostas aprovadas; regras_ml = regras do Mercado Livre; skubo = manual e ajuda."),
  }),
  permissao: null,
  async executar(contexto, entrada) {
    const trechos = await buscar(contexto.contaId, entrada.consulta, [...CAMADAS[entrada.onde]], 6);
    return {
      trechos: trechos.map((t) => ({ camada: t.camada, titulo: t.titulo, texto: t.texto.slice(0, 600) })),
      observacao: trechos.length ? null : "Nada encontrado com essas palavras. Tente outras ou diga que a loja ainda não tem isso escrito.",
    };
  },
});

export const quadroDaLoja = definirFerramenta({
  nome: "quadro_da_loja",
  rotulo: "Lendo o quadro da equipe",
  descricao:
    "O que os agentes da Equipe IA pediram uns aos outros (e o que ficou com a pessoa porque o agente não está na equipe) e os sinais que eles observaram na loja (cobertura curta, ruptura prevista, margem negativa, perguntas repetidas). Use para 'o que a equipe está pedindo', 'tem algo esperando alguém', 'o que o Beto viu no estoque'. Só lê.",
  esquema: z.object({}),
  permissao: "EQUIPE_IA_VER",
  async executar(contexto) {
    const [pedidos, sinais] = await Promise.all([
      prisma.pedidoEntreAgentes.findMany({
        where: { contaId: contexto.contaId, status: { in: ["ABERTO", "ACEITO", "PARA_PESSOA"] } },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.sinalLoja.findMany({ where: { contaId: contexto.contaId, validoAte: { gt: contexto.agora } }, orderBy: { createdAt: "desc" }, take: 20 }),
    ]);
    return {
      pedidos: pedidos.map((p) => ({
        de: p.de,
        para: p.para,
        tipo: p.tipo,
        titulo: ehTipoPedido(p.tipo) ? ROTAS_DE_PEDIDO[p.tipo].titulo(p.dados as Record<string, unknown>) : p.tipo,
        situacao: p.status === "PARA_PESSOA" ? "ficou com a pessoa" : p.status === "ACEITO" ? "aceito pelo agente" : "aberto",
        criadoEm: p.createdAt.toISOString(),
      })),
      sinais: sinais.map((s) => ({ tipo: s.tipo, origem: s.origem, dados: s.dados, criadoEm: s.createdAt.toISOString() })),
    };
  },
});
