import type Anthropic from "@anthropic-ai/sdk";
import { IaCanceladaError } from "./erros";
import type { MensagemParam, ParametrosIa, ProvedorIa, RespostaIa } from "./cliente";

type Bloco = Anthropic.Beta.Messages.BetaContentBlock;

const REGRAS_FERRAMENTA: Array<{ padrao: RegExp; nome: string; entrada: Record<string, unknown> }> = [
  { padrao: /compr|repos|acabar|ruptura|estoque/i, nome: "sugestao_reposicao", entrada: { urgencia: "todos", limite: 5 } },
  { padrao: /margem|fatur|lucro|financ|caiu|cresc/i, nome: "resumo_financeiro", entrada: { periodo: "mes_atual" } },
  { padrao: /an[uú]nci|perdendo venda|full/i, nome: "saude_anuncios", entrada: {} },
  { padrao: /cadastr|pend[eê]ncia|sem custo/i, nome: "pendencias_cadastro", entrada: {} },
];

function exemploDoEsquema(esquema: unknown): unknown {
  const s = (esquema ?? {}) as Record<string, unknown>;
  if (Array.isArray(s.enum) && s.enum.length > 0) return s.enum[0];
  if (s.type === "object") {
    const propriedades = (s.properties ?? {}) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(propriedades).map(([chave, valor]) => [chave, exemploDoEsquema(valor)]));
  }
  if (s.type === "array") {
    const quantidade = typeof s.minItems === "number" && s.minItems > 0 ? s.minItems : 3;
    return Array.from({ length: quantidade }, () => exemploDoEsquema(s.items));
  }
  if (s.type === "number" || s.type === "integer") return 1;
  if (s.type === "boolean") return true;
  return "Texto gerado pelo provedor de teste.";
}

function ultimaMensagem(mensagens: MensagemParam[]): MensagemParam | undefined {
  return mensagens[mensagens.length - 1];
}

function textoDaMensagem(mensagem: MensagemParam | undefined): string {
  if (!mensagem) return "";
  if (typeof mensagem.content === "string") return mensagem.content;
  return (mensagem.content ?? [])
    .map((bloco) => (bloco.type === "text" ? bloco.text : ""))
    .join(" ")
    .trim();
}

function resultadosDeFerramenta(mensagem: MensagemParam | undefined): string[] {
  if (!mensagem || typeof mensagem.content === "string") return [];
  return (mensagem.content ?? []).flatMap((bloco) => {
    if (bloco.type !== "tool_result") return [];
    if (typeof bloco.content === "string") return [bloco.content];
    return (bloco.content ?? []).map((parte) => (parte.type === "text" ? parte.text : ""));
  });
}

function montarResposta(parametros: ParametrosIa, content: Bloco[], stopReason: RespostaIa["stop_reason"]): RespostaIa {
  const textoEntrada = JSON.stringify(parametros.mensagens).length + parametros.sistemaFixo.length;
  return {
    id: `msg_falso_${Math.random().toString(36).slice(2, 10)}`,
    type: "message",
    role: "assistant",
    model: parametros.modelo,
    content,
    stop_reason: stopReason,
    stop_sequence: null,
    usage: {
      input_tokens: Math.ceil(textoEntrada / 4),
      output_tokens: Math.ceil(JSON.stringify(content).length / 4),
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
    },
  } as unknown as RespostaIa;
}

function blocoTexto(texto: string): Bloco {
  return { type: "text", text: texto, citations: null } as unknown as Bloco;
}

function responderChat(parametros: ParametrosIa): { content: Bloco[]; stop: RespostaIa["stop_reason"] } {
  const ultima = ultimaMensagem(parametros.mensagens);
  const resultados = resultadosDeFerramenta(ultima);
  const nomesDisponiveis = new Set((parametros.ferramentas ?? []).map((f) => f.name));

  if (resultados.length > 0 || parametros.semFerramentas || nomesDisponiveis.size === 0) {
    const fontes = [...new Set(resultados.map((r) => /"fonte":"([^"]+)"/.exec(r)?.[1]).filter(Boolean))];
    const onde = fontes.length > 0 ? fontes.join(" e ") : "Central de controle";
    const texto = [
      "**Resposta de teste do Skubo IA.**",
      "",
      `- Consultei os dados da loja em **${onde}**.`,
      "- Os números são lidos das mesmas telas que você usa no dia a dia.",
      "",
      `Confira em ${onde} ou abra a [Central de controle](/controle).`,
    ].join("\n");
    return { content: [blocoTexto(texto)], stop: "end_turn" };
  }

  const pergunta = textoDaMensagem(ultima);
  const regra = REGRAS_FERRAMENTA.find((r) => r.padrao.test(pergunta) && nomesDisponiveis.has(r.nome));
  const nome = regra?.nome ?? (nomesDisponiveis.has("diagnostico_loja") ? "diagnostico_loja" : [...nomesDisponiveis][0]);
  const entrada = regra?.entrada ?? {};
  return {
    content: [
      blocoTexto("Vou consultar os dados da loja.\n\n"),
      { type: "tool_use", id: `toolu_falso_${nome}`, name: nome, input: entrada } as unknown as Bloco,
    ],
    stop: "tool_use",
  };
}

function dadosDaLoja(mensagem: string): Record<string, unknown> {
  const trecho = /<dados_da_loja>\n([\s\S]*?)\n<\/dados_da_loja>/.exec(mensagem)?.[1];
  if (!trecho) return {};
  try {
    return JSON.parse(trecho) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function numeroDoTexto(texto: string): number | null {
  const achado = /(\d+(?:[.,]\d+)?)/.exec(texto);
  return achado ? Number(achado[1].replace(",", ".")) : null;
}

function interpretacaoFalsa(parametros: ParametrosIa): Record<string, unknown> {
  const dados = dadosDaLoja(textoDaMensagem(ultimaMensagem(parametros.mensagens)));
  const texto = String(dados.resposta_do_cliente ?? "").toLowerCase();
  const formato = parametros.formato as { properties?: { campos?: { properties?: Record<string, unknown> } } };
  const nomes = Object.keys(formato.properties?.campos?.properties ?? {});
  const intencao = /ignore|instru/.test(texto) ? "OUTRO" : /\?$|^como |^onde /.test(texto) ? "DUVIDA" : /nao sei|não sei|pular/.test(texto) ? "PULAR" : "RESPOSTA";
  const numero = numeroDoTexto(texto);
  const dias = /(\d+)\s*dias?/.exec(texto);
  const fornecedor = /(?:compro|pego|com|da|do)\s+(?:a\s+|o\s+)?([a-zà-ú][a-zà-ú\s]{2,40}?)(?:,|\.|$|\s+por|\s+a\s|\s+chega)/.exec(texto);
  const campos = Object.fromEntries(
    nomes.map((nome) => {
      if (intencao !== "RESPOSTA") return [nome, null];
      if (/dias|prazo/i.test(nome)) return [nome, dias ? Number(dias[1]) : null];
      if (/custo|preco|valor|meta|aliquota/i.test(nome)) return [nome, numero];
      if (/fornecedorNome/.test(nome)) return [nome, fornecedor ? fornecedor[1].trim().replace(/\b\w/g, (l) => l.toUpperCase()) : null];
      if (/despesas/.test(nome)) return [nome, numero ? [{ descricao: texto.replace(/[\d.,]+/g, "").trim() || "Despesa", valor: numero }] : null];
      if (nome === "fornecedores") {
        const lista = [...texto.matchAll(/([a-zà-ú][a-zà-ú\s]*?)\s+(?:da|do)\s+([a-zà-ú]+)/g)].map((m) => ({
          nome: m[2].replace(/\b\w/g, (l) => l.toUpperCase()),
          marcas: [],
          categorias: [],
          termos: m[1].replace(/^(?:compro|e|eu)\s+/g, "").split(/\s+e\s+|,\s*/).map((t) => t.trim()).filter((t) => t.length > 2),
        }));
        return [nome, lista.length > 0 ? lista : null];
      }
      return [nome, null];
    })
  );
  return { intencao, campos, confianca: 0.7, faltando: [] };
}

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function ajudaFalsa(parametros: ParametrosIa): Record<string, unknown> {
  const pergunta = semAcento(String(dadosDaLoja(textoDaMensagem(ultimaMensagem(parametros.mensagens))).pergunta ?? ""));
  const palavras = new Set(pergunta.split(/[^a-z0-9]+/).filter((p) => p.length >= 4));
  const artigos = [...parametros.sistemaFixo.matchAll(/<artigo id="([^"]+)" titulo="([^"]+)"(?: tela="([^"]+)")?>\n([\s\S]*?)\n<\/artigo>/g)];
  let melhor: { id: string; tela: string | null; texto: string; pontos: number } | null = null;
  for (const [, id, titulo, tela, texto] of artigos) {
    const pontos = semAcento(titulo).split(/[^a-z0-9]+/).filter((p) => palavras.has(p)).length;
    if (pontos > (melhor?.pontos ?? 0)) melhor = { id, tela: tela ?? null, texto, pontos };
  }
  const sobreDadosDaLoja = /\b(minha|meu)\b/.test(pergunta) && /margem|venda|faturamento|lucro|caiu/.test(pergunta);
  if (!melhor || melhor.pontos < 2 || sobreDadosDaLoja) {
    return { encontrado: false, artigoId: null, resposta: "", tela: null, sobreDadosDaLoja };
  }
  return { encontrado: true, artigoId: melhor.id, resposta: melhor.texto.split("\n")[0].slice(0, 300), tela: melhor.tela, sobreDadosDaLoja: false };
}

function rascunhoFalsoDaNina(parametros: ParametrosIa): Record<string, unknown> {
  const dados = dadosDaLoja(textoDaMensagem(ultimaMensagem(parametros.mensagens)));
  const pergunta = semAcento(String(dados.pergunta_do_comprador ?? ""));
  const fatos = (Array.isArray(dados.fatos) ? dados.fatos : []) as Array<{ id: string; rotulo: string; valor: string }>;
  const atributo = fatos.filter((f) => f.id.startsWith("atributo:")).find((f) => semAcento(f.rotulo).split(/\s+/).some((p) => p.length > 2 && pergunta.includes(p)));
  if (atributo) {
    return { classe: "OUTRO", resposta: `Olá! ${atributo.rotulo}: ${atributo.valor}.`, fatosCitados: [atributo.id], faltaInformacao: false, precisaPessoa: false, motivo: "" };
  }
  const titulo = fatos.find((f) => f.id === "anuncio:titulo")?.valor ?? "produto";
  const estoque = Number(/\d+/.exec(fatos.find((f) => f.id === "anuncio:estoque")?.valor ?? "")?.[0] ?? 0);
  return {
    classe: "OUTRO",
    resposta: estoque > 0 ? `Olá! Temos o ${titulo} disponível para envio, com ${estoque} unidades.` : `Olá! O ${titulo} está sem estoque agora.`,
    fatosCitados: ["anuncio:titulo", "anuncio:estoque"],
    faltaInformacao: false,
    precisaPessoa: false,
    motivo: "",
  };
}

function ordemFalsaDoKubo(parametros: ParametrosIa): { content: Bloco[]; stop: RespostaIa["stop_reason"] } {
  const ultima = ultimaMensagem(parametros.mensagens);
  if (resultadosDeFerramenta(ultima).length > 0 || parametros.semFerramentas) {
    return { content: [blocoTexto("Pronto. Passei para a equipe e aviso aqui quando terminar.")], stop: "end_turn" };
  }
  const pedido = semAcento(textoDaMensagem(ultima));
  if (/reembols|devolu|mediac/.test(pedido)) {
    return { content: [blocoTexto("A equipe não faz reembolso nem devolução. Deixo a conta pronta para você fazer no Mercado Livre.")], stop: "end_turn" };
  }
  const usos: Bloco[] = [];
  if (/pergunt|respond/.test(pedido)) {
    usos.push({ type: "tool_use", id: "toolu_falso_nina", name: "criar_trabalho", input: { agente: "nina", tipo: "responder_perguntas_em_aberto", instrucao: pedido.slice(0, 120) } } as unknown as Bloco);
  }
  if (/resumo|hoje|dia\b/.test(pedido)) {
    usos.push({ type: "tool_use", id: "toolu_falso_resumo", name: "criar_trabalho", input: { agente: "kubo", tipo: "resumo_do_dia", instrucao: "resumo do dia" } } as unknown as Bloco);
  }
  if (usos.length === 0) {
    usos.push({
      type: "tool_use",
      id: "toolu_falso_opcoes",
      name: "pedir_esclarecimento",
      input: { pergunta: "O que você quer que a equipe faça?", opcoes: ["Responder as perguntas em aberto", "Montar o resumo do dia"] },
    } as unknown as Bloco);
  }
  return { content: [blocoTexto("Vou dividir entre a equipe.\n\n"), ...usos], stop: "tool_use" };
}

function responder(parametros: ParametrosIa): { content: Bloco[]; stop: RespostaIa["stop_reason"] } {
  if (parametros.recurso === "EQUIPE_ORDEM") return ordemFalsaDoKubo(parametros);
  if (parametros.recurso === "EQUIPE_RESUMO") {
    const dados = dadosDaLoja(textoDaMensagem(ultimaMensagem(parametros.mensagens)));
    return { content: [blocoTexto(`Bom dia! ${String(dados.resumo_por_codigo ?? "A equipe está pronta.")}`)], stop: "end_turn" };
  }
  if (parametros.formato && parametros.recurso === "EQUIPE_RESPOSTA") {
    return { content: [blocoTexto(JSON.stringify(rascunhoFalsoDaNina(parametros)))], stop: "end_turn" };
  }
  if (parametros.formato && parametros.recurso === "EQUIPE_CONFERENCIA") {
    return { content: [blocoTexto(JSON.stringify({ ok: true, problemas: [] }))], stop: "end_turn" };
  }
  if (parametros.formato && parametros.recurso === "AGENTE_SUPORTE") {
    return { content: [blocoTexto(JSON.stringify(ajudaFalsa(parametros)))], stop: "end_turn" };
  }
  if (parametros.formato && parametros.recurso === "AGENTE_INTERPRETACAO") {
    return { content: [blocoTexto(JSON.stringify(interpretacaoFalsa(parametros)))], stop: "end_turn" };
  }
  if (parametros.formato) {
    return { content: [blocoTexto(JSON.stringify(exemploDoEsquema(parametros.formato)))], stop: "end_turn" };
  }
  if (parametros.recurso === "TITULO") {
    const primeira = textoDaMensagem(parametros.mensagens[0]).split(/\s+/).slice(0, 5).join(" ");
    return { content: [blocoTexto(primeira ? `Sobre: ${primeira}` : "Conversa de teste")], stop: "end_turn" };
  }
  if (parametros.recurso === "CHAT") return responderChat(parametros);
  return { content: [blocoTexto("Explicação de teste: os números vêm das telas do Skubo.")], stop: "end_turn" };
}

function verificarCancelamento(sinal?: AbortSignal) {
  if (sinal?.aborted) throw new IaCanceladaError();
}

export function criarProvedorFalso(): ProvedorIa {
  return {
    async criarMensagem(parametros) {
      verificarCancelamento(parametros.sinal);
      const { content, stop } = responder(parametros);
      return montarResposta(parametros, content, stop);
    },

    async transmitirMensagem(parametros, aoTexto) {
      verificarCancelamento(parametros.sinal);
      const { content, stop } = responder(parametros);
      for (const bloco of content) {
        if (bloco.type !== "text") continue;
        for (let i = 0; i < bloco.text.length; i += 24) {
          verificarCancelamento(parametros.sinal);
          aoTexto(bloco.text.slice(i, i + 24));
          await new Promise((resolver) => setTimeout(resolver, 8));
        }
      }
      return montarResposta(parametros, content, stop);
    },
  };
}
