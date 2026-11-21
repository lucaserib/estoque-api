import { prisma } from "@/lib/prisma";
import type { ProvedorIa } from "@/modules/ia/cliente";
import type { ConfiguracaoAgente } from "../configuracao";
import { formatarDias, formatarPercentual, formatarReais } from "../formato";
import { type MotivoSemModelo, motivoSemModelo } from "../limites";
import { tipoDaPergunta } from "../perguntas";
import type { ContextoAgente, PerguntaConfiguracao, ResultadoRegra, TipoPergunta } from "../tipos";
import { VERSAO_PROMPT_INTERPRETACAO, camposParaModelo, converterCamposDoModelo, interpretarComModelo } from "./modelo";
import { acharFornecedor } from "./regras";

export type InterpretadoPor = "BOTAO" | "FORMULARIO" | "REGRA" | "MODELO";
export type IntencaoFinal = "RESPOSTA" | "PULAR" | "NAO_SEI" | "DUVIDA" | "CONFIRMAR" | "ABRIR" | "OUTRO" | "FORMULARIO";

export type RespostaCliente =
  | { tipo: "BOTAO"; botaoId: string }
  | { tipo: "FORMULARIO"; campos: Record<string, unknown> }
  | { tipo: "TEXTO"; texto: string };

export interface EntradaInterpretacao {
  contexto: ContextoAgente;
  pergunta: PerguntaConfiguracao;
  textoDaPergunta: string;
  resposta: RespostaCliente;
  configuracao: ConfiguracaoAgente;
  provedor?: ProvedorIa;
  fornecedores?: Array<{ id: string; nome: string }>;
  agora?: Date;
}

export interface ResultadoInterpretacao {
  intencao: IntencaoFinal;
  campos: Record<string, unknown>;
  interpretadoPor: InterpretadoPor;
  confianca: number;
  faltando: string[];
  erros: string[];
  avisos: string[];
  divergencias: string[];
  versaoPrompt: string | null;
  formulario: { motivo: string } | null;
  custoCentavos: number | null;
  href: string | null;
}

const CONFIANCA_NUMERICA = { ALTA: 0.95, MEDIA: 0.75, BAIXA: 0.4 } as const;

export const MENSAGENS_SEM_MODELO: Record<MotivoSemModelo | "FALHA" | "NAO_ENTENDI", string> = {
  DESLIGADO: "Preencha os campos abaixo que eu salvo para você.",
  IA_INDISPONIVEL: "Preencha os campos abaixo que eu salvo para você.",
  LIMITE_CONTA: "Por hoje eu não consigo ler respostas livres. Preencha os campos abaixo.",
  TETO_PLATAFORMA: "Agora eu não consigo ler respostas livres. Preencha os campos abaixo.",
  FALHA: "Não consegui ler a sua resposta agora. Preencha os campos abaixo.",
  NAO_ENTENDI: "Não entendi a resposta. Preencha os campos abaixo.",
};

function base(parcial: Partial<ResultadoInterpretacao> & Pick<ResultadoInterpretacao, "intencao" | "interpretadoPor">): ResultadoInterpretacao {
  return {
    campos: {},
    confianca: 1,
    faltando: [],
    erros: [],
    avisos: [],
    divergencias: [],
    versaoPrompt: null,
    formulario: null,
    custoCentavos: null,
    href: null,
    ...parcial,
  };
}

function resolverFornecedor(campos: Record<string, unknown>, fornecedores: Array<{ id: string; nome: string }>): Record<string, unknown> {
  if (campos.fornecedorId || typeof campos.fornecedorNome !== "string") return campos;
  const achado = acharFornecedor(campos.fornecedorNome, fornecedores, true);
  if (achado?.valor.fornecedorId) return { ...campos, fornecedorId: achado.valor.fornecedorId, fornecedorNome: achado.valor.nome };
  return campos;
}

export function validarCampos(
  tipo: TipoPergunta,
  pergunta: PerguntaConfiguracao,
  campos: Record<string, unknown>
): { campos: Record<string, unknown> | null; erros: string[]; faltando: string[]; avisos: string[] } {
  const lido = tipo.esquema.safeParse(campos);
  if (!lido.success) {
    const obrigatorios = tipo.campos(pergunta).filter((c) => c.obrigatorio).map((c) => c.nome);
    const faltando = obrigatorios.filter((nome) => campos[nome] === undefined || campos[nome] === null || campos[nome] === "");
    const erros = faltando.length > 0 ? [] : lido.error.issues.map((issue) => issue.message);
    return { campos: null, erros, faltando, avisos: [] };
  }
  const negocio = tipo.validar?.(lido.data, pergunta) ?? { erros: [], avisos: [] };
  return {
    campos: negocio.erros.length > 0 ? null : lido.data,
    erros: negocio.erros,
    faltando: [],
    avisos: negocio.avisos,
  };
}

function descreverValor(nome: string, valor: unknown): string {
  if (typeof valor !== "number") return String(valor);
  if (/custo|preco|valor|meta/i.test(nome)) return formatarReais(valor);
  if (/dias|prazo/i.test(nome)) return formatarDias(valor);
  if (/aliquota/i.test(nome)) return formatarPercentual(valor);
  return String(valor);
}

export function compararLeituras(regra: Record<string, unknown>, modelo: Record<string, unknown>): string[] {
  const divergencias: string[] = [];
  for (const [nome, valor] of Object.entries(regra)) {
    if (valor === undefined || valor === null || nome === "fornecedorId") continue;
    const outro = modelo[nome];
    if (outro === undefined || outro === null) continue;
    const iguais =
      typeof valor === "string" && typeof outro === "string"
        ? valor.trim().toLowerCase() === outro.trim().toLowerCase()
        : JSON.stringify(valor) === JSON.stringify(outro);
    if (!iguais) divergencias.push(`Li ${descreverValor(nome, valor)} e a IA entendeu ${descreverValor(nome, outro)}. Confira antes de salvar.`);
  }
  return divergencias;
}

function deRegra(regra: ResultadoRegra): ResultadoInterpretacao | null {
  if (regra.intencao === "PULAR" || regra.intencao === "NAO_SEI" || regra.intencao === "DUVIDA" || regra.intencao === "CONFIRMAR") {
    return base({ intencao: regra.intencao, interpretadoPor: "REGRA", confianca: CONFIANCA_NUMERICA[regra.confianca] });
  }
  return null;
}

function comoFormulario(
  motivo: string,
  campos: Record<string, unknown>,
  extra: Partial<ResultadoInterpretacao> = {}
): ResultadoInterpretacao {
  return base({ intencao: "FORMULARIO", interpretadoPor: "REGRA", campos, confianca: 0, formulario: { motivo }, ...extra });
}

async function fornecedoresDaConta(contaId: string): Promise<Array<{ id: string; nome: string }>> {
  return prisma.fornecedor.findMany({ where: { userId: contaId }, select: { id: true, nome: true }, orderBy: { nome: "asc" }, take: 500 });
}

export async function interpretarResposta(entrada: EntradaInterpretacao): Promise<ResultadoInterpretacao> {
  const tipo = tipoDaPergunta(entrada.pergunta.tipo);
  if (!tipo) throw new Error(`Tipo de pergunta desconhecido: ${entrada.pergunta.tipo}`);
  const { pergunta, resposta } = entrada;
  const rotulos = { ...tipo.botoesPadrao, ...(entrada.configuracao.perguntas[pergunta.tipo]?.botoes ?? {}) };

  if (resposta.tipo === "BOTAO") {
    const botao = tipo.botoes(pergunta, rotulos).find((b) => b.id === resposta.botaoId);
    if (!botao) return base({ intencao: "OUTRO", interpretadoPor: "BOTAO", erros: ["Essa opção não existe mais. Escolha de novo."] });
    if (botao.acao === "PULAR") return base({ intencao: "PULAR", interpretadoPor: "BOTAO" });
    if (botao.acao === "NAO_SEI") return base({ intencao: "NAO_SEI", interpretadoPor: "BOTAO" });
    if (botao.acao === "ABRIR") return base({ intencao: "ABRIR", interpretadoPor: "BOTAO", href: botao.href ?? null });
    if (botao.acao === "CONFIRMAR_SEM_GRAVAR") return base({ intencao: "CONFIRMAR", interpretadoPor: "BOTAO" });
    if (botao.acao === "FORMULARIO") return comoFormulario("Preencha os campos abaixo.", {}, { interpretadoPor: "BOTAO", confianca: 1 });
    const validacao = validarCampos(tipo, pergunta, botao.campos ?? {});
    return base({
      intencao: validacao.campos ? "RESPOSTA" : "FORMULARIO",
      interpretadoPor: "BOTAO",
      campos: validacao.campos ?? botao.campos ?? {},
      erros: validacao.erros,
      faltando: validacao.faltando,
      avisos: validacao.avisos,
      formulario: validacao.campos ? null : { motivo: "Complete os campos abaixo." },
    });
  }

  const fornecedores = entrada.fornecedores ?? (await fornecedoresDaConta(entrada.contexto.contaId));

  if (resposta.tipo === "FORMULARIO") {
    const campos = resolverFornecedor(resposta.campos, fornecedores);
    const validacao = validarCampos(tipo, pergunta, campos);
    return base({
      intencao: validacao.campos ? "RESPOSTA" : "FORMULARIO",
      interpretadoPor: "FORMULARIO",
      campos: validacao.campos ?? campos,
      erros: validacao.erros,
      faltando: validacao.faltando,
      avisos: validacao.avisos,
      formulario: validacao.campos ? null : { motivo: "Confira os campos destacados." },
    });
  }

  const texto = resposta.texto.trim().slice(0, 1000);
  const regra = tipo.interpretarPorRegra?.(texto, pergunta, { fornecedores }) ?? null;
  if (regra) {
    const intencao = deRegra(regra);
    if (intencao) return intencao;
  }
  const camposDaRegra = regra ? resolverFornecedor(regra.campos, fornecedores) : {};
  if (regra && regra.confianca !== "BAIXA" && regra.faltando.length === 0) {
    const validacao = validarCampos(tipo, pergunta, camposDaRegra);
    if (validacao.campos) {
      return base({
        intencao: "RESPOSTA",
        interpretadoPor: "REGRA",
        campos: validacao.campos,
        confianca: CONFIANCA_NUMERICA[regra.confianca],
        avisos: validacao.avisos,
      });
    }
  }

  if (tipo.somenteAcao) return comoFormulario(MENSAGENS_SEM_MODELO.NAO_ENTENDI, {});

  const motivo = await motivoSemModelo(entrada.contexto.contaId, entrada.configuracao, entrada.agora);
  if (motivo) return comoFormulario(MENSAGENS_SEM_MODELO[motivo], camposDaRegra, { faltando: regra?.faltando ?? [] });

  const camposModelo = camposParaModelo(pergunta, tipo.campos(pergunta));
  try {
    const { saida, custoCentavos } = await interpretarComModelo(
      {
        contexto: entrada.contexto,
        pergunta,
        textoDaPergunta: entrada.textoDaPergunta,
        texto,
        campos: camposModelo,
        fornecedores,
      },
      entrada.provedor
    );
    const comum = { interpretadoPor: "MODELO" as const, confianca: saida.confianca, versaoPrompt: VERSAO_PROMPT_INTERPRETACAO, custoCentavos };
    if (saida.intencao === "DUVIDA") return base({ intencao: "DUVIDA", ...comum });
    if (saida.intencao === "PULAR") return base({ intencao: "PULAR", ...comum });
    if (saida.intencao === "OUTRO") return comoFormulario(MENSAGENS_SEM_MODELO.NAO_ENTENDI, camposDaRegra, comum);
    const doModelo = resolverFornecedor(converterCamposDoModelo(saida.campos, camposModelo, pergunta.tipo), fornecedores);
    const divergencias = compararLeituras(camposDaRegra, doModelo);
    const campos = { ...camposDaRegra, ...doModelo };
    const validacao = validarCampos(tipo, pergunta, campos);
    if (!validacao.campos) {
      return comoFormulario(
        validacao.faltando.length > 0 ? "Faltou um dado. Complete os campos abaixo." : MENSAGENS_SEM_MODELO.NAO_ENTENDI,
        campos,
        { ...comum, faltando: validacao.faltando, erros: validacao.erros, divergencias }
      );
    }
    return base({ intencao: "RESPOSTA", ...comum, campos: validacao.campos, avisos: validacao.avisos, divergencias });
  } catch {
    return comoFormulario(MENSAGENS_SEM_MODELO.FALHA, camposDaRegra, { faltando: regra?.faltando ?? [], versaoPrompt: VERSAO_PROMPT_INTERPRETACAO });
  }
}
