import type { UserRole } from "@prisma/client";
import type { z } from "zod";
import type { DadosFila } from "./dados";
import type { OperacaoAgente } from "./operacoes";

export const CHAVES_TIPO = [
  "impostos",
  "custo",
  "fornecedor",
  "fornecedor-lote",
  "principal",
  "prazo",
  "preco",
  "ean",
  "vinculo",
  "produto-faltando",
  "prazo-padrao",
  "despesas-fixas",
  "meta",
  "margem-negativa",
  "sincronizar-anuncios",
  "estoque-divergente",
  "conectar-mercado-livre",
  "conectar-bling",
  "venda-incompleta",
  "vinculo-nfe",
  "custo-lote",
  "abertura-fornecedores",
  "abertura-nota",
  "abertura-aliquota",
] as const;

export type ChaveTipoPergunta = (typeof CHAVES_TIPO)[number];

export interface ContextoAgente {
  contaId: string;
  userId: string;
  papel: UserRole;
}

export type ValorVariavel = string | number;

export interface PerguntaConfiguracao {
  chave: string;
  tipo: ChaveTipoPergunta;
  critica: boolean;
  relevancia: number;
  prioridade: number;
  alvo: {
    produtoId?: string;
    produtoIds?: string[];
    fornecedorId?: string;
    anuncioId?: string;
  };
  variaveis: Record<string, ValorVariavel>;
  apoio: Record<string, unknown>;
}

export type AcaoBotao = "RESPONDER" | "PULAR" | "NAO_SEI" | "ABRIR" | "FORMULARIO" | "CONFIRMAR_SEM_GRAVAR";

export interface BotaoResposta {
  id: string;
  rotulo: string;
  acao: AcaoBotao;
  campos?: Record<string, unknown>;
  href?: string;
}

export type TipoCampo = "dinheiro" | "dias" | "percentual" | "texto" | "inteiro" | "ean" | "fornecedor" | "produto" | "lista-produtos";

export interface CampoFormulario {
  nome: string;
  rotulo: string;
  tipo: TipoCampo;
  obrigatorio: boolean;
  ajuda?: string;
  opcoes?: Array<{ valor: string; rotulo: string }>;
}

export interface ResultadoRegra {
  campos: Record<string, unknown>;
  confianca: "ALTA" | "MEDIA" | "BAIXA";
  intencao: "RESPOSTA" | "PULAR" | "NAO_SEI" | "DUVIDA" | "CONFIRMAR";
  faltando: string[];
}

export interface ValidacaoNegocio {
  erros: string[];
  avisos: string[];
}

export interface ApoioInterpretacao {
  fornecedores: Array<{ id: string; nome: string }>;
}

export interface TipoPergunta {
  chave: ChaveTipoPergunta;
  titulo: string;
  papeis: UserRole[];
  pesoPadrao: number;
  textoPadrao: string;
  botoesPadrao: Record<string, string>;
  variaveisDisponiveis: string[];
  somenteAcao?: boolean;
  respostaUnica?: boolean;
  diasDoPuloAoConfirmar?: number;
  gerar(dados: DadosFila): PerguntaConfiguracao[];
  botoes(pergunta: PerguntaConfiguracao, rotulos: Record<string, string>): BotaoResposta[];
  campos(pergunta: PerguntaConfiguracao): CampoFormulario[];
  esquema: z.ZodType<Record<string, unknown>>;
  interpretarPorRegra?(texto: string, pergunta: PerguntaConfiguracao, apoio: ApoioInterpretacao): ResultadoRegra | null;
  validar?(campos: Record<string, unknown>, pergunta: PerguntaConfiguracao): ValidacaoNegocio;
  paraOperacoes?(campos: Record<string, unknown>, pergunta: PerguntaConfiguracao): OperacaoAgente[];
}

export const PAPEIS_CUSTO: UserRole[] = ["ADMIN", "COMPRAS"];
export const PAPEIS_VENDA: UserRole[] = ["ADMIN", "VENDAS"];
export const PAPEIS_PRODUTO: UserRole[] = ["ADMIN", "COMPRAS"];
export const PAPEIS_DONO: UserRole[] = ["ADMIN"];
export const PAPEIS_TODOS: UserRole[] = ["ADMIN", "COMPRAS", "ESTOQUE", "VENDAS"];
