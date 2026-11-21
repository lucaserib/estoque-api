import { FrequenciaRecorrencia, GrupoDre, ModoFaturamento, RegimeTributario, StatusLancamento } from "@prisma/client";
import { exigirPermissao, type AcaoPermissao } from "@/lib/permissoes";
import type { ClienteTransacao } from "@/lib/prisma";
import { seedPlanoContasPadrao } from "@/modules/financeiro/lancamentos/planoContasPadrao";
import { criarRecorrencia, gerarLancamentosDaRecorrencia } from "@/modules/financeiro/lancamentos/recorrencias";
import { normalizarTexto } from "@/modules/catalogo/listaProdutos";
import {
  type ContextoCadastro,
  ErroCadastro,
  type OpcoesCadastro,
  type ResultadoCadastro,
  centavosValidos,
  diasValidos,
  executarCadastro,
} from "./contexto";

export const CAMPOS_CONFIGURACAO = {
  aliquotaImposto: "FINANCEIRO_EDITAR",
  regimeTributario: "FINANCEIRO_EDITAR",
  modoFaturamento: "FINANCEIRO_EDITAR",
  metaFaturamentoMensal: "FINANCEIRO_EDITAR",
  custoEnvioFlex: "FINANCEIRO_EDITAR",
  avgDeliveryDaysPadrao: "PEDIDOS_COMPRA_EDITAR",
  nomeLoja: "INTEGRACOES_USUARIOS_ASSINATURA",
} as const satisfies Record<string, AcaoPermissao>;

export type CampoConfiguracao = keyof typeof CAMPOS_CONFIGURACAO;
export type InstantaneoConfiguracao = Partial<Record<CampoConfiguracao, unknown>> & Record<string, unknown>;

export function aliquotaValida(valor: unknown): number {
  if (typeof valor !== "number" || Number.isNaN(valor) || valor < 0 || valor > 1) {
    throw new ErroCadastro("aliquotaImposto deve ser um número entre 0 e 1", 400, "Alíquota");
  }
  return valor;
}

export function nomeLojaValido(valor: unknown): string | null {
  if (valor === null) return null;
  if (typeof valor !== "string" || valor.length > 80) {
    throw new ErroCadastro("nomeLoja deve ser um texto de até 80 caracteres", 400, "Nome da loja");
  }
  return valor.trim() || null;
}

export function prazoPadraoValido(valor: unknown): number {
  if (typeof valor !== "number" || !Number.isInteger(valor) || valor < 1 || valor > 365) {
    throw new ErroCadastro("avgDeliveryDaysPadrao deve ser um número inteiro entre 1 e 365", 400, "Prazo padrão");
  }
  return valor;
}

async function gravarConfiguracao(
  contexto: ContextoCadastro,
  dados: InstantaneoConfiguracao,
  opcoes?: OpcoesCadastro
): Promise<ResultadoCadastro<InstantaneoConfiguracao>> {
  const campos = Object.keys(dados) as CampoConfiguracao[];
  for (const campo of campos) {
    const acao = CAMPOS_CONFIGURACAO[campo];
    if (!acao) throw new ErroCadastro(`Campo ${campo} não pode ser alterado aqui.`);
    exigirPermissao(contexto.papel, acao);
  }
  return executarCadastro(contexto, opcoes, async (db, efeitos) => {
    const atual = await db.configuracaoGeral.findUnique({ where: { userId: contexto.contaId } });
    const valores = dados as Record<string, never>;
    const salvo = await db.configuracaoGeral.upsert({
      where: { userId: contexto.contaId },
      update: valores,
      create: { userId: contexto.contaId, ...valores },
    });
    efeitos.financeiro = true;
    efeitos.pendencias = true;
    const antes = Object.fromEntries(campos.map((c) => [c, atual ? atual[c] : null]));
    const depois = Object.fromEntries(campos.map((c) => [c, salvo[c]]));
    return { alvoId: contexto.contaId, antes, depois };
  });
}

export async function definirImpostos(
  contexto: ContextoCadastro,
  valores: { aliquota: number; regime?: RegimeTributario },
  opcoes?: OpcoesCadastro
): Promise<ResultadoCadastro<InstantaneoConfiguracao>> {
  const dados: InstantaneoConfiguracao = { aliquotaImposto: aliquotaValida(valores.aliquota) };
  if (valores.regime !== undefined) {
    if (!Object.values(RegimeTributario).includes(valores.regime)) throw new ErroCadastro("regimeTributario inválido", 400, "Regime");
    dados.regimeTributario = valores.regime;
  }
  return gravarConfiguracao(contexto, dados, opcoes);
}

export async function definirModoFaturamento(contexto: ContextoCadastro, modo: ModoFaturamento, opcoes?: OpcoesCadastro) {
  if (!Object.values(ModoFaturamento).includes(modo)) throw new ErroCadastro("modoFaturamento inválido", 400, "Modo de faturamento");
  return gravarConfiguracao(contexto, { modoFaturamento: modo }, opcoes);
}

export async function definirMetaMensal(contexto: ContextoCadastro, centavos: number | null, opcoes?: OpcoesCadastro) {
  const meta = centavos === null ? null : centavosValidos(centavos, "Meta mensal", 100_000_000_000);
  return gravarConfiguracao(contexto, { metaFaturamentoMensal: meta }, opcoes);
}

export async function definirPrazoPadrao(contexto: ContextoCadastro, dias: number, opcoes?: OpcoesCadastro) {
  return gravarConfiguracao(contexto, { avgDeliveryDaysPadrao: prazoPadraoValido(dias) }, opcoes);
}

export async function definirCustoEnvioFlex(contexto: ContextoCadastro, centavos: number | null, opcoes?: OpcoesCadastro) {
  const custo = centavos === null ? null : centavosValidos(centavos, "Custo do envio Flex", 100_000);
  return gravarConfiguracao(contexto, { custoEnvioFlex: custo }, opcoes);
}

export async function definirNomeLoja(contexto: ContextoCadastro, nome: string | null, opcoes?: OpcoesCadastro) {
  return gravarConfiguracao(contexto, { nomeLoja: nomeLojaValido(nome) }, opcoes);
}

export async function restaurarConfiguracao(
  contexto: ContextoCadastro,
  instantaneo: InstantaneoConfiguracao,
  opcoes?: OpcoesCadastro
): Promise<ResultadoCadastro<InstantaneoConfiguracao>> {
  const dados = Object.fromEntries(
    Object.entries(instantaneo).filter(([campo]) => campo in CAMPOS_CONFIGURACAO)
  ) as InstantaneoConfiguracao;
  if (dados.aliquotaImposto === null) dados.aliquotaImposto = 0;
  if (dados.avgDeliveryDaysPadrao === null) dados.avgDeliveryDaysPadrao = 7;
  if (dados.regimeTributario === null) delete dados.regimeTributario;
  if (dados.modoFaturamento === null) delete dados.modoFaturamento;
  return gravarConfiguracao(contexto, dados, opcoes);
}

const CATEGORIA_POR_PALAVRA: Array<{ padrao: RegExp; categoria: string }> = [
  { padrao: /salari|funcionari|pro.?labore|folha|inss|fgts|ajudante|estagi|\bvale\b/, categoria: "Pessoal" },
  { padrao: /alugu|condom|iptu|\bluz\b|energia|\bagua\b|internet|telefone|galp|\bsala\b/, categoria: "Ocupação" },
  { padrao: /sistema|software|assinatura|bling|skubo|erp|app|aplicativo|hospedagem|dominio|google|shopify/, categoria: "Software e assinaturas" },
  { padrao: /contab|contador|advoga|juridic|honorari/, categoria: "Contabilidade e jurídico" },
  { padrao: /marketing|anuncio externo|instagram|facebook|meta ads|google ads|influenc/, categoria: "Marketing externo" },
  { padrao: /embalag|caixa|fita|plastico bolha|etiqueta|insumo/, categoria: "Embalagens e insumos" },
  { padrao: /motoboy|transport|logistic|correio|combustivel|gasolina|carro|moto/, categoria: "Logística própria" },
];

export function categoriaDaDespesa(descricao: string): string {
  const texto = normalizarTexto(descricao);
  return CATEGORIA_POR_PALAVRA.find((c) => c.padrao.test(texto))?.categoria ?? "Administrativas";
}

export interface DadosDespesaFixa {
  descricao: string;
  valorCentavos: number;
  diaVencimento?: number;
  categoriaNome?: string;
}

async function categoriaDeDespesa(db: ClienteTransacao, contaId: string, nome: string): Promise<string> {
  const buscar = () =>
    db.categoriaFinanceira.findFirst({
      where: { userId: contaId, nome, grupoDre: GrupoDre.DESPESA_OPERACIONAL },
      select: { id: true },
    });
  const existente = await buscar();
  if (existente) return existente.id;
  await seedPlanoContasPadrao(contaId);
  const criada = await buscar();
  if (criada) return criada.id;
  const qualquer = await db.categoriaFinanceira.findFirst({
    where: { userId: contaId, grupoDre: GrupoDre.DESPESA_OPERACIONAL },
    select: { id: true },
    orderBy: { ordem: "asc" },
  });
  if (!qualquer) throw new ErroCadastro("Não achei uma categoria de despesa na conta.", 409);
  return qualquer.id;
}

export async function criarDespesaFixa(
  contexto: ContextoCadastro,
  dados: DadosDespesaFixa,
  opcoes?: OpcoesCadastro & { agora?: Date }
): Promise<ResultadoCadastro> {
  exigirPermissao(contexto.papel, "FINANCEIRO_EDITAR");
  const descricao = dados.descricao?.trim();
  if (!descricao || descricao.length > 120) throw new ErroCadastro("Descreva a despesa em até 120 caracteres.", 400, "Descrição");
  const valor = centavosValidos(dados.valorCentavos, "Valor da despesa", 1_000_000_00);
  if (valor === 0) throw new ErroCadastro("O valor da despesa precisa ser maior que zero.", 400, "Valor");
  const dia = dados.diaVencimento === undefined ? 10 : diasValidos(dados.diaVencimento, "Dia de vencimento", 1, 31);
  const agora = opcoes?.agora ?? new Date();
  return executarCadastro(contexto, opcoes, async (db, efeitos) => {
    const categoriaNome = dados.categoriaNome ?? categoriaDaDespesa(descricao);
    const categoriaId = await categoriaDeDespesa(db, contexto.contaId, categoriaNome);
    const recorrencia = await criarRecorrencia(contexto.contaId, {
      descricao,
      valor,
      categoriaId,
      frequencia: FrequenciaRecorrencia.MENSAL,
      diaVencimento: dia,
      inicio: new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1)),
    });
    await gerarLancamentosDaRecorrencia(recorrencia.id);
    efeitos.financeiro = true;
    efeitos.pendencias = true;
    return {
      alvoId: recorrencia.id,
      antes: {},
      depois: { recorrenciaId: recorrencia.id, descricao, valor, categoria: categoriaNome, diaVencimento: dia },
    };
  });
}

export async function encerrarDespesaFixa(
  contexto: ContextoCadastro,
  recorrenciaId: string,
  opcoes?: OpcoesCadastro
): Promise<ResultadoCadastro> {
  exigirPermissao(contexto.papel, "FINANCEIRO_EDITAR");
  return executarCadastro(contexto, opcoes, async (db, efeitos) => {
    const recorrencia = await db.recorrenciaFinanceira.findFirst({
      where: { id: recorrenciaId, userId: contexto.contaId },
      select: { id: true, descricao: true, ativo: true },
    });
    if (!recorrencia) throw new ErroCadastro("Despesa fixa não encontrada.", 404);
    const pagos = await db.lancamentoFinanceiro.count({
      where: { recorrenciaId, userId: contexto.contaId, status: { not: StatusLancamento.PREVISTO } },
    });
    await db.lancamentoFinanceiro.deleteMany({
      where: { recorrenciaId, userId: contexto.contaId, status: StatusLancamento.PREVISTO },
    });
    if (pagos === 0) {
      await db.recorrenciaFinanceira.delete({ where: { id: recorrenciaId } });
    } else {
      await db.recorrenciaFinanceira.update({ where: { id: recorrenciaId }, data: { ativo: false } });
    }
    efeitos.financeiro = true;
    efeitos.pendencias = true;
    return { alvoId: recorrenciaId, antes: { recorrenciaId, descricao: recorrencia.descricao, ativo: recorrencia.ativo }, depois: {} };
  });
}
