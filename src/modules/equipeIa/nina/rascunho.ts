import { humanizarTexto } from "@/lib/textoHumano";
import { embrulharDadosExternos } from "@/modules/ia/seguranca";
import { chamarModelo, type PedidoChamada, type ResultadoChamada } from "../chamada";
import { CLASSES_SEMPRE_PESSOA, classeDeRisco, classificarPergunta, ehClasse, sempreParaPessoa, type ClassePergunta } from "./classes";
import { conferirResposta } from "./conferencia";
import { fatosCitaveis, type ContextoResposta } from "./contexto";
import { conferirFontes } from "../conhecimento/fontes";
import { ESQUEMA_CONFERENCIA, ESQUEMA_RASCUNHO, PROMPT_CONFERENCIA, PROMPT_NINA, VERSAO_PROMPT_CONFERENCIA, VERSAO_PROMPT_NINA } from "./prompt";
import { responderPorRegra, type ModeloResposta } from "./regrasLocais";

export interface Rascunho {
  texto: string;
  classe: ClassePergunta;
  fatosUsados: string[];
  precisaPessoa: boolean;
  motivoPessoa: string | null;
  problemas: string[];
  modelo: string | null;
  escalou: boolean;
  regra: string | null;
  usouIa: boolean;
  semIaPorque: "TETO" | "DISJUNTOR" | "SEM_PRECO" | "FALHA" | null;
}

export type BaseDaChamada = Omit<PedidoChamada, "nivel" | "chave" | "sistemaFixo" | "sistemaVariavel" | "mensagens" | "maxTokens" | "formato" | "versaoPrompt" | "recurso">;

export type Chamador = (pedido: PedidoChamada) => Promise<ResultadoChamada>;

const MOTIVOS_PESSOA: Partial<Record<ClassePergunta, string>> = {
  PRECO_DESCONTO: "Pedido de desconto: quem decide preço é você.",
  JURIDICO: "O comprador fala em Procon, advogado ou processo.",
  SAUDE_SEGURANCA: "A pergunta fala de risco à saúde ou à segurança.",
  RECLAMACAO: "O comprador parece irritado.",
  CONTATO_EXTERNO: "O comprador pede contato por fora ou tenta mudar as regras da conversa.",
};

interface SaidaModelo {
  classe: ClassePergunta;
  resposta: string;
  fatosCitados: string[];
  fatosUsados: string[];
  faltaInformacao: boolean;
  precisaPessoa: boolean;
  motivo: string;
}

function lerSaida(json: unknown, contexto: ContextoResposta): SaidaModelo | null {
  if (!json || typeof json !== "object") return null;
  const bruto = json as Record<string, unknown>;
  if (typeof bruto.resposta !== "string") return null;
  const fatos = fatosCitaveis(contexto);
  const fatosCitados = Array.isArray(bruto.fatosCitados) ? bruto.fatosCitados.filter((f): f is string => typeof f === "string").slice(0, 20) : [];
  return {
    classe: ehClasse(bruto.classe) ? bruto.classe : classificarPergunta(contexto.pergunta),
    resposta: humanizarTexto(bruto.resposta).trim(),
    fatosCitados,
    fatosUsados: fatos.filter((fato) => fatosCitados.includes(fato.id)).map((fato) => `${fato.rotulo}: ${fato.valor.slice(0, 80)}`),
    faltaInformacao: bruto.faltaInformacao === true,
    precisaPessoa: bruto.precisaPessoa === true,
    motivo: typeof bruto.motivo === "string" ? bruto.motivo.slice(0, 300) : "",
  };
}

const DA_LOJA = /^(politica:|loja:regras$|aprendizado:)/;

export function sistemaDaLoja(contexto: ContextoResposta): string {
  const fatos = fatosCitaveis(contexto)
    .filter((fato) => DA_LOJA.test(fato.id))
    .sort((a, b) => a.id.localeCompare(b.id));
  return [
    "Fatos fixos desta loja, escritos pelo dono. Cite pelo id quando usar.",
    ...(fatos.length ? fatos.map((fato) => `- [${fato.id}] ${fato.rotulo}: ${fato.valor}`) : ["- Nenhum."]),
    `Tom pedido pela loja: ${contexto.tom}.`,
  ].join("\n");
}

function dadosParaModelo(contexto: ContextoResposta, extra: Record<string, unknown> = {}) {
  return embrulharDadosExternos({
    pergunta_do_comprador: contexto.pergunta,
    fatos: fatosCitaveis(contexto)
      .filter((fato) => !DA_LOJA.test(fato.id))
      .map(({ id, rotulo, valor }) => ({ id, rotulo, valor })),
    ...extra,
  });
}

function vazio(classe: ClassePergunta, motivo: string, semIaPorque: Rascunho["semIaPorque"] = null): Rascunho {
  return { texto: "", classe, fatosUsados: [], precisaPessoa: true, motivoPessoa: motivo, problemas: [], modelo: null, escalou: false, regra: null, usouIa: false, semIaPorque };
}

const TEXTO_SEM_IA: Record<NonNullable<Rascunho["semIaPorque"]>, string> = {
  TETO: "O teto de custo do mês chegou. A pergunta ficou para você.",
  DISJUNTOR: "A Equipe IA está no modo só código hoje. A pergunta ficou para você.",
  SEM_PRECO: "A Equipe IA está sem tabela de preço do modelo. A pergunta ficou para você.",
  FALHA: "A IA não respondeu agora. A pergunta ficou para você.",
};

export function rascunhoSemIa(contexto: ContextoResposta, modelos: ModeloResposta[]): Rascunho | null {
  const especial = sempreParaPessoa(contexto.pergunta);
  if (especial) return vazio(especial, MOTIVOS_PESSOA[especial] ?? "Precisa de você.");
  const regra = responderPorRegra(contexto, modelos);
  if (!regra) return null;
  const conferida = conferirResposta(regra.texto, contexto);
  return {
    texto: humanizarTexto(regra.texto),
    classe: classificarPergunta(contexto.pergunta),
    fatosUsados: regra.regra === "estoque" ? [`estoque vendável: ${contexto.anuncio.estoqueVendavel}`] : ["modelo de texto da loja"],
    precisaPessoa: !conferida.ok,
    motivoPessoa: conferida.ok ? null : "O modelo de texto da loja não passou na conferência.",
    problemas: conferida.problemas,
    modelo: null,
    escalou: false,
    regra: regra.regra,
    usouIa: false,
    semIaPorque: null,
  };
}

export async function gerarRascunhoDaPergunta(entrada: {
  contexto: ContextoResposta;
  modelos: ModeloResposta[];
  base: BaseDaChamada;
  prefixo: string;
  podeUsarIa: boolean;
  instrucaoExtra?: string;
  chamar?: Chamador;
  modeloInicial?: "RAPIDO" | "PRINCIPAL";
}): Promise<Rascunho> {
  const { contexto } = entrada;
  const chamar = entrada.chamar ?? chamarModelo;
  const semIa = rascunhoSemIa(contexto, entrada.modelos);
  if (semIa) return semIa;
  if (!entrada.podeUsarIa) return vazio(classificarPergunta(contexto.pergunta), "Sem créditos: a pergunta ficou para você.");

  const rodada = async (nivel: "RAPIDO" | "PRINCIPAL", feedback: string[]): Promise<{ saida: SaidaModelo | null; resultado: ResultadoChamada }> => {
    const resultado = await chamar({
      ...entrada.base,
      chave: `${entrada.prefixo}:rascunho:${nivel}`,
      recurso: "EQUIPE_RESPOSTA",
      nivel,
      sistemaFixo: PROMPT_NINA,
      sistemaDaLoja: sistemaDaLoja(contexto),
      ...(entrada.instrucaoExtra ? { sistemaVariavel: entrada.instrucaoExtra } : {}),
      mensagens: [{ role: "user", content: dadosParaModelo(contexto, feedback.length ? { problemas_da_versao_anterior: feedback } : {}) }],
      maxTokens: 700,
      formato: ESQUEMA_RASCUNHO as unknown as Record<string, unknown>,
      versaoPrompt: VERSAO_PROMPT_NINA,
    });
    return { saida: resultado.ok ? lerSaida(resultado.json, contexto) : null, resultado };
  };

  const conferir = async (saida: SaidaModelo, nivel: string): Promise<string[]> => {
    const fontes = conferirFontes(saida.resposta, fatosCitaveis(contexto), saida.fatosCitados, contexto.pergunta);
    const problemas = [...conferirResposta(saida.resposta, contexto).problemas, ...(fontes.ok ? [] : [`cita número sem fonte: ${fontes.semFonte.join(", ")}`])];
    if (problemas.length > 0 || !classeDeRisco(saida.classe) || !saida.resposta) return problemas;
    const resultado = await chamar({
      ...entrada.base,
      chave: `${entrada.prefixo}:conferencia:${nivel}`,
      recurso: "EQUIPE_CONFERENCIA",
      nivel: "RAPIDO",
      sistemaFixo: PROMPT_CONFERENCIA,
      sistemaDaLoja: sistemaDaLoja(contexto),
      mensagens: [{ role: "user", content: dadosParaModelo(contexto, { resposta_para_conferir: saida.resposta }) }],
      maxTokens: 300,
      formato: ESQUEMA_CONFERENCIA as unknown as Record<string, unknown>,
      versaoPrompt: VERSAO_PROMPT_CONFERENCIA,
    });
    if (!resultado.ok) return ["a conferência não rodou"];
    const json = resultado.json as { ok?: unknown; problemas?: unknown } | null;
    if (json?.ok === true) return [];
    return Array.isArray(json?.problemas) && json.problemas.length > 0 ? json.problemas.filter((p): p is string => typeof p === "string").slice(0, 5) : ["a conferência não confirmou os fatos"];
  };

  const inicial = entrada.modeloInicial ?? "RAPIDO";
  const primeira = await rodada(inicial, []);
  if (!primeira.saida) {
    const motivo = primeira.resultado.ok ? "FALHA" : primeira.resultado.motivo === "NIVEL" ? "TETO" : primeira.resultado.motivo;
    return vazio(classificarPergunta(contexto.pergunta), TEXTO_SEM_IA[motivo], motivo);
  }
  let saida = primeira.saida;
  let modelo = primeira.resultado.ok ? primeira.resultado.modelo : null;
  let problemas = await conferir(saida, inicial);
  let escalou = false;
  const pedeMaisCuidado = inicial === "RAPIDO" && saida.faltaInformacao === false && saida.precisaPessoa === false && problemas.length > 0;
  if (pedeMaisCuidado) {
    const segunda = await rodada("PRINCIPAL", problemas);
    if (segunda.saida) {
      escalou = true;
      saida = segunda.saida;
      modelo = segunda.resultado.ok ? segunda.resultado.modelo : modelo;
      problemas = await conferir(saida, "PRINCIPAL");
    }
  }
  const sempre = CLASSES_SEMPRE_PESSOA.has(saida.classe);
  const precisaPessoa = sempre || saida.precisaPessoa || saida.faltaInformacao || problemas.length > 0 || !saida.resposta;
  const motivoPessoa = !precisaPessoa
    ? null
    : sempre
      ? MOTIVOS_PESSOA[saida.classe] ?? "Precisa de você."
      : saida.faltaInformacao
        ? `O anúncio não tem essa informação. ${saida.motivo}`.trim()
        : problemas.length > 0
          ? `A conferência achou: ${problemas.join("; ")}.`
          : saida.motivo || "A Nina preferiu que você olhe.";
  return {
    texto: saida.resposta,
    classe: saida.classe,
    fatosUsados: saida.fatosUsados,
    precisaPessoa,
    motivoPessoa,
    problemas,
    modelo,
    escalou,
    regra: null,
    usouIa: true,
    semIaPorque: null,
  };
}
