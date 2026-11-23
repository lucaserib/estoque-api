import { prisma } from "@/lib/prisma";
import { createCacheKey, withCache } from "@/lib/cache";
import { type ConfiguracaoAgente, obterConfiguracaoAgente } from "./configuracao";
import { type DadosFila, carregarDadosFila } from "./dados";
import { renderizarTexto } from "./formato";
import { TIPOS_PERGUNTA, tipoDaPergunta } from "./perguntas";
import type { BotaoResposta, CampoFormulario, ContextoAgente, PerguntaConfiguracao } from "./tipos";

export const MAXIMO_NA_FILA = 30;
export const ORDEM_DA_ABERTURA: string[] = ["abertura-fornecedores", "abertura-nota", "abertura-aliquota"];
const BONUS_ABERTURA = 100;
export const DIAS_DO_PULO = 7;
const CODIGOS_CRITICOS = ["SEM_CUSTO", "SEM_FORNECEDOR", "SEM_PRECO", "MARGEM_NEGATIVA"];
const ETAPAS_OBRIGATORIAS = [1, 4, 5, 6, 7, 8];
const PESO_PRODUTOS = 2;

export interface FilaGerada {
  perguntas: PerguntaConfiguracao[];
  percentual: number;
}

export interface FilaDaConta extends FilaGerada {
  total: number;
  criticas: number;
}

export interface PerguntaApresentada {
  chave: string;
  tipo: string;
  titulo: string;
  texto: string;
  critica: boolean;
  somenteAcao: boolean;
  botoes: BotaoResposta[];
  campos: CampoFormulario[];
  alvo: PerguntaConfiguracao["alvo"];
  referencia: { rotulo: string; detalhe: string | null } | null;
}

export function calcularPercentual(dados: DadosFila): number {
  let pesoTotal = 0;
  let pesoFeito = 0;
  for (const id of ETAPAS_OBRIGATORIAS) {
    const etapa = dados.etapas.find((e) => e.id === id);
    if (!etapa) continue;
    pesoTotal += 1;
    if (etapa.status === "feito") pesoFeito += 1;
    else if (etapa.progresso && etapa.progresso.total > 0) pesoFeito += etapa.progresso.feito / etapa.progresso.total;
  }
  const produtos = dados.produtos.filter((p) => !p.isKit);
  pesoTotal += PESO_PRODUTOS;
  if (produtos.length > 0) {
    const completos = produtos.filter((p) => !p.pendencias.some((c) => CODIGOS_CRITICOS.includes(c))).length;
    pesoFeito += PESO_PRODUTOS * (completos / produtos.length);
  }
  return pesoTotal === 0 ? 0 : Math.min(100, Math.round((pesoFeito / pesoTotal) * 100));
}

export function priorizar(perguntas: PerguntaConfiguracao[], configuracao: Pick<ConfiguracaoAgente, "perguntas">): PerguntaConfiguracao[] {
  return perguntas
    .filter((p) => configuracao.perguntas[p.tipo]?.ativo !== false)
    .map((p) => {
      const peso = configuracao.perguntas[p.tipo]?.peso ?? TIPOS_PERGUNTA[p.tipo].pesoPadrao;
      const abertura = ORDEM_DA_ABERTURA.indexOf(p.tipo);
      const bonusAbertura = abertura >= 0 ? BONUS_ABERTURA - abertura : 0;
      return { ...p, prioridade: Number((peso * (0.3 + 0.7 * p.relevancia) * (p.critica ? 1.5 : 1) + bonusAbertura).toFixed(4)) };
    })
    .sort((a, b) => b.prioridade - a.prioridade || a.chave.localeCompare(b.chave));
}

export function gerarPerguntas(dados: DadosFila): PerguntaConfiguracao[] {
  const papel = dados.contexto.papel;
  return Object.values(TIPOS_PERGUNTA)
    .filter((tipo) => tipo.papeis.includes(papel))
    .flatMap((tipo) => tipo.gerar(dados));
}

export async function gerarFila(contexto: ContextoAgente, agora: Date = new Date()): Promise<FilaGerada> {
  return withCache(
    createCacheKey("agente-fila", contexto.contaId, contexto.papel),
    async () => {
      const [dados, configuracao] = await Promise.all([carregarDadosFila(contexto, agora), obterConfiguracaoAgente()]);
      return { perguntas: priorizar(gerarPerguntas(dados), configuracao), percentual: calcularPercentual(dados) };
    },
    "pendencias"
  );
}

export async function chavesPuladas(contaId: string, agora: Date = new Date()): Promise<Set<string>> {
  const pulos = await prisma.puloConfiguracao.findMany({
    where: { contaId, ate: { gt: agora } },
    select: { perguntaChave: true },
  });
  return new Set(pulos.map((p) => p.perguntaChave));
}

export async function montarFila(
  contexto: ContextoAgente,
  agora: Date = new Date(),
  opcoes: { jaFeitas?: Set<string>; incluirTodas?: boolean } = {}
): Promise<FilaDaConta> {
  const [gerada, puladas] = await Promise.all([gerarFila(contexto, agora), chavesPuladas(contexto.contaId, agora)]);
  const visiveis = gerada.perguntas.filter((p) => !puladas.has(p.chave) && !opcoes.jaFeitas?.has(p.chave));
  return {
    perguntas: opcoes.incluirTodas ? visiveis : visiveis.slice(0, MAXIMO_NA_FILA),
    percentual: gerada.percentual,
    total: visiveis.length,
    criticas: visiveis.filter((p) => p.critica).length,
  };
}

export async function pularPergunta(
  contexto: ContextoAgente,
  perguntaChave: string,
  dias: number = DIAS_DO_PULO,
  motivo: "PULOU" | "NAO_SEI" | "CONFIRMADO" | "RESPONDIDA" = "PULOU",
  agora: Date = new Date()
): Promise<void> {
  const ate = new Date(agora.getTime() + dias * 24 * 60 * 60 * 1000);
  await prisma.puloConfiguracao.upsert({
    where: { contaId_perguntaChave: { contaId: contexto.contaId, perguntaChave } },
    update: { ate, motivo, userId: contexto.userId },
    create: { contaId: contexto.contaId, perguntaChave, ate, motivo, userId: contexto.userId },
  });
}

function referenciaDaPergunta(pergunta: PerguntaConfiguracao): PerguntaApresentada["referencia"] {
  const produto = pergunta.apoio.produto as { nome: string; sku: string } | undefined;
  if (produto) return { rotulo: produto.nome, detalhe: `SKU ${produto.sku}` };
  const anuncio = pergunta.apoio.anuncio as { titulo: string; mlItemId: string } | undefined;
  if (anuncio) return { rotulo: anuncio.titulo, detalhe: anuncio.mlItemId };
  const fornecedor = pergunta.apoio.fornecedor as { nome: string } | undefined;
  if (fornecedor) return { rotulo: fornecedor.nome, detalhe: null };
  return null;
}

export function textosDoTipo(tipoChave: string, configuracao: ConfiguracaoAgente): string[] {
  const tipo = tipoDaPergunta(tipoChave)!;
  const ajustes = configuracao.perguntas[tipoChave];
  return [ajustes?.texto ?? tipo.textoPadrao, ...(ajustes?.variacoes ?? [])].filter((t) => t.trim().length > 0);
}

export interface OpcoesApresentacao {
  variacao?: number;
  ligacao?: string | null;
}

export function apresentarPergunta(
  pergunta: PerguntaConfiguracao,
  configuracao: ConfiguracaoAgente,
  opcoes: OpcoesApresentacao = {}
): PerguntaApresentada {
  const tipo = tipoDaPergunta(pergunta.tipo)!;
  const ajustes = configuracao.perguntas[pergunta.tipo];
  const rotulos = { ...tipo.botoesPadrao, ...(ajustes?.botoes ?? {}) };
  const textos = textosDoTipo(pergunta.tipo, configuracao);
  const base = renderizarTexto(textos[(opcoes.variacao ?? 0) % textos.length] ?? textos[0], pergunta.variaveis);
  const impacto = typeof pergunta.apoio.impacto === "string" ? pergunta.apoio.impacto : null;
  const texto = [opcoes.ligacao, base, impacto].filter(Boolean).join(" ");
  return {
    chave: pergunta.chave,
    tipo: pergunta.tipo,
    titulo: tipo.titulo,
    texto,
    critica: pergunta.critica,
    somenteAcao: Boolean(tipo.somenteAcao),
    botoes: tipo.botoes(pergunta, rotulos),
    campos: tipo.campos(pergunta),
    alvo: pergunta.alvo,
    referencia: referenciaDaPergunta(pergunta),
  };
}

export async function buscarPergunta(
  contexto: ContextoAgente,
  perguntaChave: string,
  agora: Date = new Date()
): Promise<PerguntaConfiguracao | null> {
  const gerada = await gerarFila(contexto, agora);
  return gerada.perguntas.find((p) => p.chave === perguntaChave) ?? null;
}
