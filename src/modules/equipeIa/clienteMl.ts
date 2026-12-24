import { prisma } from "@/lib/prisma";
import { fetchMlWithBackoff } from "@/lib/mlFetch";
import { limitesDeVazao } from "./configuracao";
import { esperaDoRetryAfter, exigirVazao, LimiteDeVazaoError } from "./vazao";
import { MercadoLivreService } from "@/services/mercadoLivreService";
import { removerSegredosDoTexto } from "@/modules/financeiro/diagnostico/ciclo19/anonimizar";
import { mlProvedorFalso } from "./config";
import { resumirReputacao, type ReputacaoResumida } from "./diagnostico/ciclo22";
import { lerOperacaoDeRecebimento, type OperacaoDeRecebimento } from "@/modules/reposicao/dominio/recebimento";

const ML = "https://api.mercadolibre.com";
const TEMPO_ESCRITA_MS = 15_000;

export interface PerguntaNoMl {
  id: string;
  status: string;
  texto: string | null;
  resposta: string | null;
  itemId: string | null;
  compradorId: string | null;
  criadaEm: string | null;
}

export interface MensagemNoMl {
  id: string;
  deUsuarioId: string | null;
  texto: string;
  criadaEm: string | null;
}

export interface ConversaNoMl {
  packId: string;
  bloqueada: boolean;
  motivoBloqueio: string | null;
  mensagens: MensagemNoMl[];
}

export interface AnuncioNoMl {
  itemId: string;
  titulo: string;
  atributos: Array<{ nome: string; valor: string }>;
  descricao: string;
  variacoes: Array<{ nome: string; estoque: number }>;
  garantia: string | null;
  estoqueVendavel: number;
  frete: { gratis: boolean; logistica: string | null };
  disponibilidade: string | null;
  status: string | null;
  fotos: number;
}

export interface MensagemAvulsaNoMl {
  id: string;
  packId: string | null;
  deUsuarioId: string | null;
}

export interface RespostaEscrita {
  status: number;
  corpo: unknown;
}

export class TempoEsgotadoMlError extends Error {
  constructor(mensagem = "O Mercado Livre não respondeu a tempo.") {
    super(mensagem);
    this.name = "TempoEsgotadoMlError";
  }
}

export interface ClienteMl {
  lerPergunta(contaMlId: string, perguntaId: string): Promise<PerguntaNoMl | null>;
  responderPergunta(contaMlId: string, perguntaId: string, texto: string): Promise<RespostaEscrita>;
  lerConversa(contaMlId: string, packId: string, vendedorId: string): Promise<ConversaNoMl | null>;
  enviarMensagem(contaMlId: string, packId: string, vendedorId: string, compradorId: string, texto: string): Promise<RespostaEscrita>;
  listarPerguntasSemResposta(contaMlId: string, vendedorId: string, desde: Date): Promise<PerguntaNoMl[]>;
  lerAnuncio(contaMlId: string, itemId: string): Promise<AnuncioNoMl | null>;
  lerMensagem(contaMlId: string, mensagemId: string): Promise<MensagemAvulsaNoMl | null>;
  lerCompradorDoPacote(contaMlId: string, packId: string): Promise<string | null>;
  listarPerguntasRespondidas(contaMlId: string, vendedorId: string, limite: number): Promise<PerguntaNoMl[]>;
  lerReputacao(contaMlId: string, vendedorId: string): Promise<ReputacaoResumida | null>;
  listarReclamacoesAbertas(contaMlId: string, vendedorId: string): Promise<ReclamacaoNoMl[]>;
  lerReclamacao(contaMlId: string, reclamacaoId: string): Promise<ReclamacaoNoMl | null>;
  enviarMensagemNaReclamacao(contaMlId: string, reclamacaoId: string, texto: string): Promise<RespostaEscrita>;
  atualizarDescricao(contaMlId: string, itemId: string, texto: string): Promise<RespostaEscrita>;
  listarRecebimentosDoFull(contaMlId: string, vendedorId: string, desde: Date, ate: Date): Promise<OperacaoDeRecebimento[] | null>;
}

const PAGINAS_DE_RECEBIMENTOS = 20;
const JANELA_DE_RECEBIMENTOS_DIAS = 60;

function diaDaConsulta(data: Date): string {
  return data.toISOString().slice(0, 10);
}

export class TokenMlInvalidoError extends Error {
  readonly code = "TOKEN_ML_INVALIDO";

  constructor() {
    super("O Mercado Livre recusou o acesso da conta. Reconecte a conta em Integrações.");
    this.name = "TokenMlInvalidoError";
  }
}

export interface AcaoDaReclamacao {
  acao: string;
  prazoEm: string | null;
  obrigatoria: boolean;
}

export interface MensagemDaReclamacao {
  de: "COMPRADOR" | "VENDEDOR" | "MEDIADOR";
  texto: string;
  em: string | null;
}

export interface ReclamacaoNoMl {
  id: string;
  pedidoId: string | null;
  status: string;
  etapa: string | null;
  motivoId: string | null;
  acoes: AcaoDaReclamacao[];
  prazoEm: string | null;
  podeEnviarMensagem: boolean;
  resolucoes: string[];
  mensagens: MensagemDaReclamacao[];
  criadaEm: string | null;
}

function dataIso(valor: unknown): string | null {
  if (typeof valor !== "string" || !valor) return null;
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? null : data.toISOString();
}

export function lerReclamacaoDoMl(corpo: unknown, mensagens: unknown, resolucoes: unknown): ReclamacaoNoMl | null {
  const bruto = registro(corpo);
  if (bruto.id === undefined || bruto.id === null) return null;
  const jogadores = (Array.isArray(bruto.players) ? bruto.players : []).map((p) => registro(p));
  const vendedor = jogadores.find((j) => j.role === "respondent");
  const acoes = (Array.isArray(vendedor?.available_actions) ? vendedor.available_actions : []).map((a) => {
    const acao = registro(a);
    return { acao: String(acao.action ?? ""), prazoEm: dataIso(acao.due_date), obrigatoria: acao.mandatory === true };
  }).filter((a) => a.acao);
  const comPrazo = (lista: AcaoDaReclamacao[]) => lista.map((a) => a.prazoEm).filter((p): p is string => Boolean(p)).sort();
  const prazoEm = comPrazo(acoes.filter((a) => a.obrigatoria))[0] ?? comPrazo(acoes)[0] ?? null;
  const papel: Record<string, MensagemDaReclamacao["de"]> = { complainant: "COMPRADOR", respondent: "VENDEDOR", mediator: "MEDIADOR" };
  return {
    id: String(bruto.id),
    pedidoId: bruto.resource === "order" && bruto.resource_id !== undefined ? String(bruto.resource_id) : null,
    status: String(bruto.status ?? "opened"),
    etapa: typeof bruto.stage === "string" ? bruto.stage : null,
    motivoId: typeof bruto.reason_id === "string" ? bruto.reason_id : null,
    acoes,
    prazoEm,
    podeEnviarMensagem: acoes.some((a) => a.acao === "send_message_to_complainant"),
    resolucoes: (Array.isArray(resolucoes) ? resolucoes : [])
      .map((r) => registro(r))
      .filter((r) => r.player_role === "complainant" && typeof r.expected_resolution === "string")
      .map((r) => String(r.expected_resolution)),
    mensagens: (Array.isArray(mensagens) ? mensagens : [])
      .map((m) => registro(m))
      .filter((m) => typeof m.message === "string" && m.message)
      .map((m) => ({ de: papel[String(m.sender_role)] ?? "MEDIADOR", texto: String(m.message).slice(0, 1000), em: dataIso(m.date_created) })),
    criadaEm: dataIso(bruto.date_created),
  };
}

const LOGISTICAS: Record<string, string> = { fulfillment: "Full", self_service: "Flex", cross_docking: "Coleta", drop_off: "Agência", xd_drop_off: "Agência" };

export function lerAnuncioDoMl(corpo: unknown, descricao: unknown): AnuncioNoMl | null {
  const item = registro(corpo);
  if (!item.id) return null;
  const atributos = (Array.isArray(item.attributes) ? item.attributes : [])
    .map((a) => registro(a))
    .filter((a) => a.name && a.value_name)
    .map((a) => ({ nome: String(a.name), valor: String(a.value_name) }))
    .slice(0, 40);
  const termos = (Array.isArray(item.sale_terms) ? item.sale_terms : []).map((t) => registro(t));
  const termo = (id: string) => termos.find((t) => t.id === id)?.value_name;
  const variacoes = (Array.isArray(item.variations) ? item.variations : []).map((v) => {
    const variacao = registro(v);
    const combinacoes = (Array.isArray(variacao.attribute_combinations) ? variacao.attribute_combinations : []).map((c) => String(registro(c).value_name ?? ""));
    return { nome: combinacoes.filter(Boolean).join(" / ") || "Variação", estoque: Number(variacao.available_quantity ?? 0) };
  });
  const frete = registro(item.shipping);
  const fabricacao = termo("MANUFACTURING_TIME");
  return {
    itemId: String(item.id),
    titulo: String(item.title ?? ""),
    atributos,
    descricao: String(registro(descricao).plain_text ?? "").slice(0, 3000),
    variacoes,
    garantia: termo("WARRANTY_TIME") ? `${termo("WARRANTY_TYPE") ?? "Garantia"}: ${termo("WARRANTY_TIME")}` : typeof item.warranty === "string" ? item.warranty : null,
    estoqueVendavel: Number(item.available_quantity ?? 0),
    frete: { gratis: Boolean(frete.free_shipping), logistica: LOGISTICAS[String(frete.logistic_type ?? "")] ?? null },
    disponibilidade: fabricacao ? `Prazo de fabricação: ${fabricacao}` : null,
    status: item.status ? String(item.status) : null,
    fotos: Array.isArray(item.pictures) ? item.pictures.length : 0,
  };
}

function registro(valor: unknown): Record<string, unknown> {
  return valor && typeof valor === "object" ? (valor as Record<string, unknown>) : {};
}

export function lerPerguntaDoMl(corpo: unknown): PerguntaNoMl | null {
  const bruto = registro(corpo);
  if (bruto.id === undefined || bruto.id === null) return null;
  const resposta = registro(bruto.answer);
  const de = registro(bruto.from);
  return {
    id: String(bruto.id),
    status: String(bruto.status ?? "UNANSWERED").toUpperCase(),
    texto: typeof bruto.text === "string" ? bruto.text : null,
    resposta: typeof resposta.text === "string" ? resposta.text : null,
    itemId: bruto.item_id ? String(bruto.item_id) : null,
    compradorId: de.id !== undefined && de.id !== null ? String(de.id) : null,
    criadaEm: bruto.date_created ? String(bruto.date_created) : null,
  };
}

export function lerConversaDoMl(packId: string, corpo: unknown): ConversaNoMl {
  const bruto = registro(corpo);
  const status = registro(bruto.conversation_status);
  const bloqueio = status.status && String(status.status).toLowerCase() !== "active" ? String(status.substatus ?? status.status) : null;
  const mensagens = Array.isArray(bruto.messages) ? (bruto.messages as unknown[]) : [];
  return {
    packId,
    bloqueada: Boolean(bloqueio),
    motivoBloqueio: bloqueio,
    mensagens: mensagens.map((m) => {
      const mensagem = registro(m);
      const de = registro(mensagem.from);
      const datas = registro(mensagem.message_date);
      return {
        id: String(mensagem.id ?? ""),
        deUsuarioId: de.user_id !== undefined ? String(de.user_id) : null,
        texto: typeof mensagem.text === "string" ? mensagem.text : String(registro(mensagem.text).plain ?? ""),
        criadaEm: datas.created ? String(datas.created) : mensagem.date_created ? String(mensagem.date_created) : null,
      };
    }),
  };
}

async function lerJson(resposta: Response): Promise<unknown> {
  const texto = await resposta.text();
  try {
    return JSON.parse(texto);
  } catch {
    return removerSegredosDoTexto(texto.slice(0, 300));
  }
}

async function obterGet(contaMlId: string, caminho: string): Promise<{ status: number; corpo: unknown }> {
  const limites = await limitesDeVazao();
  await exigirVazao("ml:app", limites.mlAppPorSegundo, 1_000);
  await exigirVazao(`ml:vendedor:${contaMlId}`, limites.mlVendedorPorSegundo, 1_000);
  const token = await MercadoLivreService.getValidToken(contaMlId);
  const resposta = await fetchMlWithBackoff(`${ML}${caminho}`, { method: "GET", headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } }, 0);
  if (resposta.status === 429) throw new LimiteDeVazaoError(esperaDoRetryAfter(resposta.headers.get("retry-after")));
  if (resposta.status === 401) throw new TokenMlInvalidoError();
  return { status: resposta.status, corpo: await lerJson(resposta) };
}

async function escrever(contaMlId: string, caminho: string, corpo: unknown, metodo: "POST" | "PUT" = "POST"): Promise<RespostaEscrita> {
  const token = await MercadoLivreService.getValidToken(contaMlId);
  try {
    const resposta = await fetch(`${ML}${caminho}`, {
      method: metodo,
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(TEMPO_ESCRITA_MS),
    });
    return { status: resposta.status, corpo: await lerJson(resposta) };
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError" || error.name === "TypeError")) {
      throw new TempoEsgotadoMlError();
    }
    throw error;
  }
}

const clienteReal: ClienteMl = {
  async lerPergunta(contaMlId, perguntaId) {
    const { status, corpo } = await obterGet(contaMlId, `/questions/${encodeURIComponent(perguntaId)}?api_version=4`);
    if (status === 404) return null;
    if (status >= 400) throw new Error(`Mercado Livre respondeu ${status} ao ler a pergunta.`);
    return lerPerguntaDoMl(corpo);
  },
  async responderPergunta(contaMlId, perguntaId, texto) {
    return escrever(contaMlId, "/answers", { question_id: Number(perguntaId), text: texto });
  },
  async lerConversa(contaMlId, packId, vendedorId) {
    const { status, corpo } = await obterGet(
      contaMlId,
      `/messages/packs/${encodeURIComponent(packId)}/sellers/${encodeURIComponent(vendedorId)}?tag=post_sale&mark_as_read=false`
    );
    if (status === 404) return null;
    if (status >= 400) throw new Error(`Mercado Livre respondeu ${status} ao ler a conversa.`);
    return lerConversaDoMl(packId, corpo);
  },
  async enviarMensagem(contaMlId, packId, vendedorId, compradorId, texto) {
    return escrever(contaMlId, `/messages/packs/${encodeURIComponent(packId)}/sellers/${encodeURIComponent(vendedorId)}?tag=post_sale`, {
      from: { user_id: vendedorId },
      to: { user_id: compradorId },
      text: texto,
    });
  },
  async lerAnuncio(contaMlId, itemId) {
    const [item, descricao] = await Promise.all([
      obterGet(contaMlId, `/items/${encodeURIComponent(itemId)}?include_attributes=all`),
      obterGet(contaMlId, `/items/${encodeURIComponent(itemId)}/description`),
    ]);
    if (item.status >= 400) return null;
    return lerAnuncioDoMl(item.corpo, descricao.status < 400 ? descricao.corpo : null);
  },
  async lerMensagem(contaMlId, mensagemId) {
    const { status, corpo } = await obterGet(contaMlId, `/messages/${encodeURIComponent(mensagemId)}?tag=post_sale`);
    if (status >= 400) return null;
    const bruto = registro(corpo);
    const mensagem = Array.isArray(bruto.messages) ? registro(bruto.messages[0]) : bruto;
    const recursos = (Array.isArray(mensagem.message_resources) ? mensagem.message_resources : []).map((r) => registro(r));
    const pacote = recursos.find((r) => r.name === "packs") ?? recursos.find((r) => r.name === "orders");
    return {
      id: String(mensagem.id ?? mensagemId),
      packId: pacote?.id !== undefined ? String(pacote.id) : null,
      deUsuarioId: registro(mensagem.from).user_id !== undefined ? String(registro(mensagem.from).user_id) : null,
    };
  },
  async listarPerguntasRespondidas(contaMlId, vendedorId, limite) {
    const { status, corpo } = await obterGet(
      contaMlId,
      `/questions/search?seller_id=${encodeURIComponent(vendedorId)}&api_version=4&status=ANSWERED&sort_fields=date_created&sort_types=DESC&limit=${Math.min(50, limite)}`
    );
    if (status >= 400) return [];
    const lista = Array.isArray(registro(corpo).questions) ? (registro(corpo).questions as unknown[]) : [];
    return lista.map(lerPerguntaDoMl).filter((p): p is PerguntaNoMl => p !== null);
  },
  async lerCompradorDoPacote(contaMlId, packId) {
    const pacote = await obterGet(contaMlId, `/packs/${encodeURIComponent(packId)}`);
    const pedidos = pacote.status < 400 && Array.isArray(registro(pacote.corpo).orders) ? (registro(pacote.corpo).orders as unknown[]) : [];
    const pedidoId = pedidos.length > 0 ? String(registro(pedidos[0]).id ?? packId) : packId;
    const pedido = await obterGet(contaMlId, `/orders/${encodeURIComponent(pedidoId)}`);
    if (pedido.status >= 400) return null;
    const comprador = registro(registro(pedido.corpo).buyer);
    return comprador.id !== undefined ? String(comprador.id) : null;
  },
  async listarPerguntasSemResposta(contaMlId, vendedorId, desde) {
    const perguntas: PerguntaNoMl[] = [];
    for (let offset = 0; offset < 500; offset += 50) {
      const { status, corpo } = await obterGet(
        contaMlId,
        `/questions/search?seller_id=${encodeURIComponent(vendedorId)}&api_version=4&status=UNANSWERED&sort_fields=date_created&sort_types=DESC&limit=50&offset=${offset}`
      );
      if (status >= 400) throw new Error(`Mercado Livre respondeu ${status} ao buscar perguntas.`);
      const pagina = Array.isArray(registro(corpo).questions) ? (registro(corpo).questions as unknown[]) : [];
      for (const item of pagina) {
        const pergunta = lerPerguntaDoMl(item);
        if (!pergunta) continue;
        if (pergunta.criadaEm && new Date(pergunta.criadaEm).getTime() < desde.getTime()) return perguntas;
        perguntas.push(pergunta);
      }
      if (pagina.length < 50) break;
    }
    return perguntas;
  },
  async lerReputacao(contaMlId, vendedorId) {
    const { status, corpo } = await obterGet(contaMlId, `/users/${encodeURIComponent(vendedorId)}`);
    if (status >= 400) return null;
    return resumirReputacao(corpo);
  },
  async listarReclamacoesAbertas(contaMlId, vendedorId) {
    const { status, corpo } = await obterGet(contaMlId, `/post-purchase/v1/claims/search?player_role=respondent&player_user_id=${encodeURIComponent(vendedorId)}&status=opened&limit=50`);
    if (status >= 400) throw new Error(`Mercado Livre respondeu ${status} ao buscar reclamações.`);
    const lista = Array.isArray(registro(corpo).data) ? (registro(corpo).data as unknown[]) : [];
    return lista.map((item) => lerReclamacaoDoMl(item, [], [])).filter((r): r is ReclamacaoNoMl => r !== null);
  },
  async lerReclamacao(contaMlId, reclamacaoId) {
    const id = encodeURIComponent(reclamacaoId);
    const [detalhe, mensagens, resolucoes] = await Promise.all([
      obterGet(contaMlId, `/post-purchase/v1/claims/${id}`),
      obterGet(contaMlId, `/post-purchase/v1/claims/${id}/messages`),
      obterGet(contaMlId, `/post-purchase/v1/claims/${id}/expected-resolutions`),
    ]);
    if (detalhe.status === 404) return null;
    if (detalhe.status >= 400) throw new Error(`Mercado Livre respondeu ${detalhe.status} ao ler a reclamação.`);
    return lerReclamacaoDoMl(detalhe.corpo, mensagens.status < 400 ? mensagens.corpo : [], resolucoes.status < 400 ? resolucoes.corpo : []);
  },
  async enviarMensagemNaReclamacao(contaMlId, reclamacaoId, texto) {
    return escrever(contaMlId, `/post-purchase/v1/claims/${encodeURIComponent(reclamacaoId)}/actions/send-message`, { receiver_role: "complainant", message: texto });
  },
  async atualizarDescricao(contaMlId, itemId, texto) {
    return escrever(contaMlId, `/items/${encodeURIComponent(itemId)}/description`, { plain_text: texto }, "PUT");
  },
  async listarRecebimentosDoFull(contaMlId, vendedorId, desde, ate) {
    const inicio = new Date(Math.max(desde.getTime(), ate.getTime() - JANELA_DE_RECEBIMENTOS_DIAS * 86_400_000));
    const base = `/stock/fulfillment/operations/search?seller_id=${encodeURIComponent(vendedorId)}&type=inbound_reception&date_from=${diaDaConsulta(inicio)}&date_to=${diaDaConsulta(ate)}`;
    const operacoes: OperacaoDeRecebimento[] = [];
    let scroll: string | null = null;
    for (let pagina = 0; pagina < PAGINAS_DE_RECEBIMENTOS; pagina++) {
      const { status, corpo } = await obterGet(contaMlId, scroll ? `${base}&scroll=${encodeURIComponent(scroll)}` : base);
      if (status !== 200) return null;
      const resposta = registro(corpo);
      if (!Array.isArray(resposta.results)) return null;
      if (resposta.results.length === 0) break;
      for (const bruta of resposta.results) {
        const lida = lerOperacaoDeRecebimento(bruta);
        if (lida) operacoes.push(lida);
      }
      const proximo = registro(resposta.paging).scroll;
      if (typeof proximo !== "string" || proximo === "" || proximo === scroll) break;
      scroll = proximo;
    }
    return operacoes;
  },
};

interface EstadoFalso {
  respostas: Map<string, string>;
  mensagens: Map<string, MensagemNoMl[]>;
  falhas: string[];
  mensagensDeReclamacao: Map<string, string[]>;
  tokensRevogados: Set<string>;
  descricoes: Map<string, string>;
  recebimentosDoFull: Map<string, unknown[]>;
}

const memoria = globalThis as typeof globalThis & { __mlFalsoEquipe?: EstadoFalso };

export function chaveDoMlFalso(contaMlId: string, id: string): string {
  return `${contaMlId}:${id}`;
}

export function estadoDoMlFalso(): EstadoFalso {
  memoria.__mlFalsoEquipe ??= { respostas: new Map(), mensagens: new Map(), falhas: [], mensagensDeReclamacao: new Map(), tokensRevogados: new Set(), descricoes: new Map(), recebimentosDoFull: new Map() };
  memoria.__mlFalsoEquipe.mensagensDeReclamacao ??= new Map();
  memoria.__mlFalsoEquipe.tokensRevogados ??= new Set();
  memoria.__mlFalsoEquipe.descricoes ??= new Map();
  memoria.__mlFalsoEquipe.recebimentosDoFull ??= new Map();
  return memoria.__mlFalsoEquipe;
}

const clienteFalso: ClienteMl = {
  async lerPergunta(contaMlId, perguntaId) {
    const linha = await prisma.perguntaMl.findUnique({ where: { mercadoLivreAccountId_mlQuestionId: { mercadoLivreAccountId: contaMlId, mlQuestionId: perguntaId } } });
    if (!linha) return null;
    const resposta = estadoDoMlFalso().respostas.get(chaveDoMlFalso(contaMlId, perguntaId)) ?? (linha.status === "ANSWERED" ? linha.resposta : null);
    return {
      id: perguntaId,
      status: resposta ? "ANSWERED" : linha.status,
      texto: linha.texto,
      resposta,
      itemId: linha.mlItemId,
      compradorId: linha.compradorId,
      criadaEm: linha.criadaNoMlEm.toISOString(),
    };
  },
  async responderPergunta(contaMlId, perguntaId, texto) {
    const estado = estadoDoMlFalso();
    const chave = chaveDoMlFalso(contaMlId, perguntaId);
    if (estado.falhas[0] === "tempo") {
      estado.falhas.shift();
      estado.respostas.set(chave, texto);
      throw new TempoEsgotadoMlError();
    }
    if (estado.falhas[0] === "erro500") {
      estado.falhas.shift();
      return { status: 500, corpo: { message: "internal_error" } };
    }
    if (estado.falhas[0] === "recusa400") {
      estado.falhas.shift();
      return { status: 400, corpo: { message: "the answer contains forbidden words" } };
    }
    if (estado.respostas.has(chave)) return { status: 400, corpo: { message: "question already answered" } };
    estado.respostas.set(chave, texto);
    return { status: 200, corpo: { id: Number(perguntaId), status: "ANSWERED" } };
  },
  async lerConversa(contaMlId, packId) {
    const linha = await prisma.conversaMl.findUnique({ where: { mercadoLivreAccountId_packId: { mercadoLivreAccountId: contaMlId, packId } } });
    if (!linha) return null;
    const enviadas = estadoDoMlFalso().mensagens.get(chaveDoMlFalso(contaMlId, packId)) ?? [];
    const doComprador: MensagemNoMl[] = linha.ultimaMensagem
      ? [{ id: linha.ultimaMensagemId ?? "m0", deUsuarioId: linha.compradorId, texto: linha.ultimaMensagem, criadaEm: linha.ultimaMensagemEm?.toISOString() ?? null }]
      : [];
    return { packId, bloqueada: linha.bloqueada, motivoBloqueio: linha.motivoBloqueio, mensagens: [...doComprador, ...enviadas] };
  },
  async enviarMensagem(contaMlId, packId, vendedorId, _compradorId, texto) {
    const chave = chaveDoMlFalso(contaMlId, packId);
    const lista = estadoDoMlFalso().mensagens.get(chave) ?? [];
    lista.push({ id: `falsa-${lista.length + 1}`, deUsuarioId: vendedorId, texto, criadaEm: new Date().toISOString() });
    estadoDoMlFalso().mensagens.set(chave, lista);
    return { status: 201, corpo: { id: `falsa-${lista.length}` } };
  },
  async lerAnuncio(contaMlId, itemId) {
    const anuncio = await prisma.produtoMercadoLivre.findFirst({ where: { mercadoLivreAccountId: contaMlId, mlItemId: itemId } });
    if (!anuncio) return null;
    return {
      itemId,
      titulo: anuncio.mlTitle,
      atributos: [],
      descricao: estadoDoMlFalso().descricoes.get(chaveDoMlFalso(contaMlId, itemId)) ?? "",
      variacoes: [],
      garantia: null,
      estoqueVendavel: anuncio.mlAvailableQuantity ?? 0,
      frete: { gratis: Boolean(anuncio.mlFreeShipping), logistica: null },
      disponibilidade: null,
      status: anuncio.mlStatus,
      fotos: anuncio.mlThumbnail ? 1 : 0,
    };
  },
  async lerMensagem() {
    return null;
  },
  async listarPerguntasRespondidas(contaMlId, _vendedorId, limite) {
    const linhas = await prisma.perguntaMl.findMany({ where: { mercadoLivreAccountId: contaMlId, status: "ANSWERED" }, orderBy: { criadaNoMlEm: "desc" }, take: limite });
    return linhas.map((linha) => ({
      id: linha.mlQuestionId,
      status: linha.status,
      texto: linha.texto,
      resposta: linha.resposta,
      itemId: linha.mlItemId,
      compradorId: linha.compradorId,
      criadaEm: linha.criadaNoMlEm.toISOString(),
    }));
  },
  async lerCompradorDoPacote(contaMlId, packId) {
    const conversa = await prisma.conversaMl.findUnique({ where: { mercadoLivreAccountId_packId: { mercadoLivreAccountId: contaMlId, packId } } });
    return conversa?.compradorId ?? null;
  },
  async listarPerguntasSemResposta(contaMlId) {
    const linhas = await prisma.perguntaMl.findMany({ where: { mercadoLivreAccountId: contaMlId, status: "UNANSWERED" }, take: 100 });
    return linhas.map((linha) => ({
      id: linha.mlQuestionId,
      status: linha.status,
      texto: linha.texto,
      resposta: null,
      itemId: linha.mlItemId,
      compradorId: linha.compradorId,
      criadaEm: linha.criadaNoMlEm.toISOString(),
    }));
  },
  async lerReputacao() {
    return { cor: "5_green", nivel: "gold", taxas: { reclamacoes: 0.009, atrasos: 0.031, cancelamentos: 0.004 } };
  },
  async listarReclamacoesAbertas(contaMlId) {
    if (estadoDoMlFalso().tokensRevogados.has(contaMlId)) throw new TokenMlInvalidoError();
    const linhas = await prisma.reclamacaoMl.findMany({ where: { mercadoLivreAccountId: contaMlId, status: "opened" }, take: 50 });
    return linhas.map((linha) => reclamacaoFalsa(contaMlId, linha.dados)).filter((r): r is ReclamacaoNoMl => r !== null);
  },
  async lerReclamacao(contaMlId, reclamacaoId) {
    if (estadoDoMlFalso().tokensRevogados.has(contaMlId)) throw new TokenMlInvalidoError();
    const linha = await prisma.reclamacaoMl.findUnique({ where: { mercadoLivreAccountId_claimId: { mercadoLivreAccountId: contaMlId, claimId: reclamacaoId } } });
    return linha ? reclamacaoFalsa(contaMlId, linha.dados) : null;
  },
  async atualizarDescricao(contaMlId, itemId, texto) {
    estadoDoMlFalso().descricoes.set(chaveDoMlFalso(contaMlId, itemId), texto);
    return { status: 200, corpo: { plain_text: texto } };
  },
  async enviarMensagemNaReclamacao(contaMlId, reclamacaoId, texto) {
    const estado = estadoDoMlFalso();
    const chave = chaveDoMlFalso(contaMlId, reclamacaoId);
    estado.mensagensDeReclamacao.set(chave, [...(estado.mensagensDeReclamacao.get(chave) ?? []), texto]);
    return { status: 200, corpo: { id: `${reclamacaoId}-msg`, message: texto } };
  },
  async listarRecebimentosDoFull(contaMlId, _vendedorId, desde, ate) {
    const brutas = estadoDoMlFalso().recebimentosDoFull.get(contaMlId);
    if (!brutas) return null;
    return brutas
      .map(lerOperacaoDeRecebimento)
      .filter((o): o is OperacaoDeRecebimento => o !== null && new Date(o.criadaEm).getTime() >= desde.getTime() - 86_400_000 && new Date(o.criadaEm).getTime() <= ate.getTime());
  },
};

function reclamacaoFalsa(contaMlId: string, dados: unknown): ReclamacaoNoMl | null {
  const bruto = registro(registro(dados).bruto);
  const lida = lerReclamacaoDoMl(bruto, registro(dados).mensagens ?? [], registro(dados).resolucoes ?? []);
  if (!lida) return null;
  const enviadas = estadoDoMlFalso().mensagensDeReclamacao.get(chaveDoMlFalso(contaMlId, lida.id)) ?? [];
  return { ...lida, mensagens: [...lida.mensagens, ...enviadas.map((texto) => ({ de: "VENDEDOR" as const, texto, em: null }))] };
}

export function obterClienteMl(): ClienteMl {
  return mlProvedorFalso() ? clienteFalso : clienteReal;
}
