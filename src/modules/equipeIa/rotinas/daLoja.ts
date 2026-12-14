import { randomUUID } from "node:crypto";
import type { RotinaAgente, TrabalhoEquipeIa } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { calcularDesempenhoAnuncios } from "@/modules/anuncios/desempenho";
import { calcularMargensDosAnuncios } from "@/modules/financeiro/margemAnuncios";
import { calcularCapitalParadoConta, calcularReposicaoConta } from "@/services/reposicaoService";
import { AGENTES, type IdAgente } from "../agentes";
import { registrarEvento } from "../eventos";
import type { ResultadoTrabalho } from "../fila";
import { agentesDoPlano } from "../plano";
import { proximoSlot } from "./agenda";
import { execucoesNoMes, ITENS, ITENS_DA_ROTINA, MAX_ROTINAS_DA_LOJA, type ItemDaRotina, type RotinaEntendida } from "./rotinaDaLoja";

const DIA_MS = 86_400_000;
const NOMES_DOS_DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export class RotinaDaLojaError extends Error {
  constructor(
    mensagem: string,
    readonly status: 404 | 409 = 409,
    readonly codigo = "ROTINA_DA_LOJA"
  ) {
    super(mensagem);
    this.name = "RotinaDaLojaError";
  }
}

export function quandoEmTexto(dias: number[], horaMin: number | null, aCadaMin: number | null = null): string {
  if (aCadaMin) return `a cada ${aCadaMin} min`;
  const hora = horaMin === null ? "" : `, ${Math.floor(horaMin / 60)}h${horaMin % 60 ? String(horaMin % 60).padStart(2, "0") : ""}`;
  const unicos = [...new Set(dias)].sort();
  if (unicos.length === 7) return `Todo dia${hora}`;
  if (unicos.join(",") === "1,2,3,4,5") return `De segunda a sexta${hora}`;
  if (unicos.length === 1) return `${unicos[0] === 0 || unicos[0] === 6 ? "Todo" : "Toda"} ${NOMES_DOS_DIAS[unicos[0]]}${hora}`;
  return `${unicos.map((d) => NOMES_DOS_DIAS[d]).join(", ")}${hora}`;
}

export function previaDaRotina(entendida: RotinaEntendida) {
  const execucoes = execucoesNoMes(entendida.dias);
  return {
    titulo: entendida.titulo,
    agente: entendida.agente,
    nomeAgente: AGENTES[entendida.agente].nome,
    quando: quandoEmTexto(entendida.dias, entendida.horaMin),
    execucoesNoMes: execucoes,
    creditosNoMes: 0,
    gastoTexto: `0 créditos por mês: até ${execucoes} ${execucoes === 1 ? "vez" : "vezes"}, feitas por código, sem IA.`,
  };
}

export function lerChaveDaLoja(chave: string): { item: ItemDaRotina; parametro: number | null } | null {
  const [prefixo, item, parametro] = chave.split(":");
  if (prefixo !== "loja" || !(ITENS_DA_ROTINA as readonly string[]).includes(item)) return null;
  return { item: item as ItemDaRotina, parametro: parametro && parametro !== "-" ? Number(parametro) : null };
}

export async function criarRotinaDaLoja(contaId: string, entendida: RotinaEntendida, agora: Date = new Date()): Promise<RotinaAgente> {
  const atuais = await prisma.rotinaAgente.count({ where: { contaId, origem: "LOJA" } });
  if (atuais >= MAX_ROTINAS_DA_LOJA) throw new RotinaDaLojaError(`A loja já tem ${MAX_ROTINAS_DA_LOJA} rotinas. Apague uma para criar outra.`);
  const doPlano = await agentesDoPlano(contaId, agora);
  const agente: IdAgente = doPlano.includes(entendida.agente) ? entendida.agente : "kubo";
  return prisma.rotinaAgente.create({
    data: {
      contaId,
      agente,
      chave: `loja:${entendida.item}:${entendida.parametro ?? "-"}:${randomUUID().slice(0, 8)}`,
      tipo: "rotina_da_loja",
      titulo: entendida.titulo.slice(0, 120),
      faixa: "LOTE",
      urgente: false,
      dias: [...new Set(entendida.dias)].sort(),
      horaMin: entendida.horaMin,
      prioridade: 1,
      origem: "LOJA",
      ativa: true,
      proximaEm: proximoSlot({ dias: entendida.dias, horaMin: entendida.horaMin }, agora),
      gastoEstimadoMesCentavos: 0,
    },
  });
}

export async function apagarRotinaDaLoja(contaId: string, id: string): Promise<void> {
  const { count } = await prisma.rotinaAgente.deleteMany({ where: { id, contaId, origem: "LOJA" } });
  if (count === 0) throw new RotinaDaLojaError("Rotina não encontrada.", 404, "ROTINA_NAO_ENCONTRADA");
}

function lista(nomes: string[]): string {
  if (nomes.length === 0) return "";
  const primeiros = nomes.slice(0, 3);
  return `: ${primeiros.join(", ")}${nomes.length > 3 ? ` e mais ${nomes.length - 3}` : ""}`;
}

async function relatorio(contaId: string, item: ItemDaRotina, parametro: number | null, agora: Date): Promise<{ texto: string; link: string }> {
  switch (item) {
    case "sem_resposta": {
      const total = await prisma.perguntaMl.count({ where: { contaId, status: "UNANSWERED" } });
      return { texto: `${total} ${total === 1 ? "pergunta sem resposta" : "perguntas sem resposta"} agora.`, link: "/equipe-ia/aprovacoes" };
    }
    case "reclamacoes": {
      const abertas = await prisma.reclamacaoMl.findMany({ where: { contaId, status: "opened" }, select: { prazoEm: true } });
      const prazos = abertas.map((r) => r.prazoEm?.getTime()).filter((t): t is number => typeof t === "number");
      const horas = prazos.length ? Math.max(0, Math.floor((Math.min(...prazos) - agora.getTime()) / 3_600_000)) : null;
      return { texto: `${abertas.length} ${abertas.length === 1 ? "reclamação aberta" : "reclamações abertas"}${horas !== null ? `; a mais urgente vence em ${horas} h` : ""}.`, link: "/equipe-ia/aprovacoes" };
    }
    case "parados": {
      const parados = await calcularCapitalParadoConta(contaId, parametro ?? 60);
      return { texto: `${parados.length} ${parados.length === 1 ? "produto parado" : "produtos parados"} há ${parametro ?? 60} dias ou mais${lista(parados.map((p) => p.nome))}.`, link: "/reposicao" };
    }
    case "acabando": {
      const { sugestoes } = await calcularReposicaoConta(contaId);
      const acabando = sugestoes.filter((s) => s.demandaDiaria > 0 && s.coberturaDias !== null && s.coberturaDias <= (parametro ?? 7));
      return { texto: `${acabando.length} ${acabando.length === 1 ? "produto acaba" : "produtos acabam"} em até ${parametro ?? 7} dias${lista(acabando.map((s) => s.nome))}.`, link: "/reposicao" };
    }
    case "margem_negativa": {
      const { porAnuncio } = await calcularMargensDosAnuncios(contaId);
      const anuncios = await prisma.produtoMercadoLivre.findMany({ where: { mercadoLivreAccount: { userId: contaId } }, select: { mlItemId: true, mlTitle: true } });
      const titulos = new Map(anuncios.map((a) => [a.mlItemId, a.mlTitle]));
      const negativos = [...porAnuncio.values()].filter((m) => m.margemAntesAdsPercentual !== null && m.margemAntesAdsPercentual < 0);
      return { texto: `${negativos.length} ${negativos.length === 1 ? "anúncio vende" : "anúncios vendem"} com margem negativa${lista(negativos.map((m) => titulos.get(m.mlItemId) ?? m.mlItemId))}.`, link: "/anuncios" };
    }
    case "ads_sem_lucro": {
      const desempenho = await calcularDesempenhoAnuncios(contaId, new Date(agora.getTime() - 30 * DIA_MS), agora, agora);
      const semLucro = desempenho.anuncios.filter((a) => a.gasto > 0 && ["PREJUIZO", "SEM_MARGEM", "PAUSAR_ATE_REPOR"].includes(a.recomendacao.tipo));
      return { texto: `${semLucro.length} ${semLucro.length === 1 ? "anúncio gasta" : "anúncios gastam"} com Ads sem lucro${lista(semLucro.map((a) => a.titulo))}.`, link: "/anuncios" };
    }
  }
}

export async function processarRotinaDaLoja(trabalho: TrabalhoEquipeIa, agora: Date = new Date()): Promise<ResultadoTrabalho> {
  let pedido: { item?: string; parametro?: number | null; titulo?: string } = {};
  try {
    pedido = JSON.parse(trabalho.instrucao ?? "{}");
  } catch {
    return { status: "CANCELADO", motivo: "Rotina sem dados." };
  }
  if (!pedido.item || !(ITENS_DA_ROTINA as readonly string[]).includes(pedido.item)) return { status: "CANCELADO", motivo: "Rotina desconhecida." };
  const item = pedido.item as ItemDaRotina;
  const { texto, link } = await relatorio(trabalho.contaId, item, pedido.parametro ?? ITENS[item].parametroPadrao, agora);
  const titulo = pedido.titulo ?? ITENS[item].titulo(pedido.parametro ?? null);
  await registrarEvento({ contaId: trabalho.contaId, agente: trabalho.agente as IdAgente, tipo: "RESUMO", texto: `${titulo}: ${texto}`, trabalhoId: trabalho.id });
  await prisma.notification.create({ data: { userId: trabalho.contaId, type: "EQUIPE", title: `${AGENTES[trabalho.agente as IdAgente]?.nome ?? "Equipe"}: ${titulo}`.slice(0, 120), body: texto.slice(0, 500), link } });
  return { status: "CONCLUIDO", creditosGastos: 0 };
}
