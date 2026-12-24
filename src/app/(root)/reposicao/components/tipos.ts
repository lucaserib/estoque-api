import type { PontoEmTexto, PrazoEmTexto, SituacaoDoEnvio } from "@/modules/reposicao/dominio/textos";

export type StatusDaReposicao = "ok" | "atencao" | "critico";
export type TipoDeAnuncio = "full" | "local" | "ambos";
export type SituacaoDoPrazo = NonNullable<PrazoEmTexto["situacao"]>;
export type PontoDaLinhaDoTempo = PontoEmTexto;

export interface EnvioDoPrazo {
  agendarAte: string;
  despacharAte: string;
  disponivelAte: string;
  ruptura: string;
  quantidade: number;
  faltaNoGalpao: number;
}

export interface CompraDoPrazo {
  comprarAte: string;
  motivo: "RUPTURA_NO_GALPAO" | "ENVIO_AO_FULL";
  ruptura: string;
  unidadesEmFalta: number;
}

export interface PrazoDoItem extends PrazoEmTexto {
  rupturaFull: string | null;
  rupturaGalpao: string | null;
  envio: EnvioDoPrazo | null;
  compra: CompraDoPrazo | null;
}

export interface EnvioAbertoDoItem {
  id: string;
  numero: number;
  situacao: Extract<SituacaoDoEnvio, "A_AGENDAR" | "AGENDADO" | "A_CAMINHO" | "RECEBENDO">;
}

export interface LadoDaReposicao {
  necessaria: boolean;
  quantidadeSugerida: number;
  diasRestantes: number;
  status: StatusDaReposicao;
  custoTotal: number;
}

export interface ItemDaReposicao {
  produtoId: string;
  produtoNome: string;
  sku: string;
  custoMedio: number;
  tipoAnuncio: TipoDeAnuncio;
  estoqueLocal: number;
  estoqueFull: number;
  estoqueFullDisponivel: number;
  estoqueFullEmTransito: number;
  estoqueFullIndisponivel: number;
  estoqueTotal: number;
  mediaVendasPeriodo: number;
  mediaDiaria: number;
  analysisPeriodDays: number;
  statusGeral: StatusDaReposicao;
  dataRupturaPrevista: string | null;
  reposicaoFull: LadoDaReposicao | null;
  reposicaoLocal: LadoDaReposicao;
  custoTotalReposicao: number;
  custoIndefinido: boolean;
  vendaDiaFull?: number;
  vendaDiaGalpao?: number;
  prazo?: PrazoDoItem | null;
  envioAberto?: EnvioAbertoDoItem | null;
}

export interface ResumoDaReposicao {
  total: number;
  critico: number;
  atencao: number;
  ok: number;
  custoTotalCritico: number;
  custoTotalAtencao: number;
  custoTotalGeral: number;
  atrasados?: number;
  agirHoje?: number;
  estaSemana?: number;
  emDia?: number;
}

export interface RespostaDaReposicao {
  success: boolean;
  results: ItemDaReposicao[];
  summary: ResumoDaReposicao;
  parcial?: boolean;
  hoje?: string;
}
