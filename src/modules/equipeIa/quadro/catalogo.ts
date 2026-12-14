import { z } from "zod";
import type { IdAgente } from "../agentes";

export const TIPOS_SINAL = [
  "PERGUNTA_NOVA",
  "MENSAGEM_NOVA",
  "PERGUNTA_REPETIDA",
  "RECLAMACAO_NOVA",
  "PRAZO_PERTO",
  "RUPTURA_PREVISTA",
  "COBERTURA_CURTA",
  "MARGEM_NEGATIVA",
  "ADS_SEM_LUCRO",
] as const;

export const TIPOS_PEDIDO = ["FICHA_INCOMPLETA", "FICHA_PRECISA_AVISO", "FORNECEDOR_COM_PROBLEMA", "PAUSAR_ADS_POR_RUPTURA", "NAO_BAIXAR_PRECO", "DELEGAR"] as const;

export type TipoSinal = (typeof TIPOS_SINAL)[number];
export type TipoPedido = (typeof TIPOS_PEDIDO)[number];

export const PROFUNDIDADE_MAXIMA = 3;
export const VALIDADE_SINAL_MS = 7 * 24 * 60 * 60 * 1000;

const idTexto = z.string().trim().min(1).max(80);
const TODOS: IdAgente[] = ["kubo", "nina", "caio", "duda", "teo", "lia", "beto"];

interface RotaDoPedido {
  de: IdAgente[];
  para: IdAgente[];
  dados: z.ZodTypeAny;
  titulo: (dados: Record<string, unknown>) => string;
}

export const ROTAS_DE_PEDIDO: Record<TipoPedido, RotaDoPedido> = {
  FICHA_INCOMPLETA: {
    de: ["nina"],
    para: ["lia"],
    dados: z.object({ mlItemId: idTexto, atributo: z.string().trim().min(1).max(80), perguntasIguais: z.number().int().min(1).max(1000) }),
    titulo: (d) => `Completar a ficha do anúncio ${String(d.mlItemId)}: ${String(d.atributo)}`,
  },
  FICHA_PRECISA_AVISO: {
    de: ["caio"],
    para: ["lia"],
    dados: z.object({ mlItemId: idTexto, aviso: z.string().trim().min(1).max(300) }),
    titulo: (d) => `Avisar na descrição do anúncio ${String(d.mlItemId)}`,
  },
  FORNECEDOR_COM_PROBLEMA: {
    de: ["caio"],
    para: ["beto"],
    dados: z.object({ produtoId: idTexto, motivo: z.string().trim().min(1).max(300), reclamacoes: z.number().int().min(1).max(1000) }),
    titulo: (d) => `Conferir o fornecedor do produto: ${String(d.motivo)}`,
  },
  PAUSAR_ADS_POR_RUPTURA: {
    de: ["beto"],
    para: ["teo"],
    dados: z.object({ mlItemId: idTexto, diasAteRuptura: z.number().int().min(0).max(365) }),
    titulo: (d) => `Pausar Ads do anúncio ${String(d.mlItemId)}: estoque acaba em ${String(d.diasAteRuptura)} dias`,
  },
  NAO_BAIXAR_PRECO: {
    de: ["beto"],
    para: ["duda"],
    dados: z.object({ mlItemId: idTexto, coberturaDias: z.number().min(0).max(3650) }),
    titulo: (d) => `Não baixar o preço do anúncio ${String(d.mlItemId)}: cobertura de ${String(d.coberturaDias)} dias`,
  },
  DELEGAR: {
    de: ["kubo"],
    para: TODOS,
    dados: z.object({ instrucao: z.string().trim().min(1).max(500), objetoTipo: z.string().trim().max(40).optional(), objetoId: z.string().trim().max(80).optional() }),
    titulo: (d) => String(d.instrucao).slice(0, 120),
  },
};

export function ehTipoPedido(valor: string): valor is TipoPedido {
  return (TIPOS_PEDIDO as readonly string[]).includes(valor);
}

export function ehTipoSinal(valor: string): valor is TipoSinal {
  return (TIPOS_SINAL as readonly string[]).includes(valor);
}

export interface SinalDaLoja {
  id: string;
  contaId: string;
  tipo: TipoSinal;
  origem: string;
  chave: string;
  dados: Record<string, unknown>;
}

export interface PedidoRecebido {
  id: string;
  contaId: string;
  de: IdAgente;
  para: IdAgente;
  tipo: TipoPedido;
  dados: Record<string, unknown>;
  motivo: string;
  profundidade: number;
}
