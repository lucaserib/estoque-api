import type { PropostaEquipeIa, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { podeEditar } from "@/lib/permissoes";
import { removerCustos } from "@/modules/ia/seguranca";
import { saldoCreditos } from "@/modules/ia/creditos";
import { obterAcessoEquipe, type AcessoEquipe } from "./acesso";
import { AGENTES, AGENTES_DISPONIVEIS, nomeDoAgente, type IdAgente } from "./agentes";
import { audioDaEquipeLigado } from "./config";
import { agentesDaLoja, obterConfiguracaoDaLoja, type AgenteDaLoja } from "./configuracao";
import { eventosDesde, type EventoPublico } from "./eventos";
import { inicioDoDiaSp } from "./orcamento";
import { planoDaConta } from "./plano";

export type EstadoAgente = "TRABALHANDO" | "ESPERANDO" | "LIVRE" | "DESLIGADO" | "ERRO" | "PAUSADO" | "FORA_DO_PLANO";

export interface AgenteNaSala {
  id: IdAgente;
  nome: string;
  papel: string;
  faz: string;
  nunca: string;
  cor: string;
  corEscura: string;
  estado: EstadoAgente;
  ligado: boolean;
  nivel: string;
  nivelMaximo: string;
  ofereceFazComLimite: boolean;
  hoje: string;
  trabalhoAtual: string | null;
}

const DIA_MS = 24 * 60 * 60 * 1000;

export async function estadosDosAgentes(contaId: string, agentes: AgenteDaLoja[], pausada: boolean, agora: Date): Promise<Record<string, { estado: EstadoAgente; trabalhoAtual: string | null }>> {
  const [andamento, esperando, falhas] = await Promise.all([
    prisma.trabalhoEquipeIa.findMany({
      where: { contaId, status: "EM_ANDAMENTO", travadoAte: { gte: agora } },
      select: { agente: true, titulo: true },
    }),
    prisma.propostaEquipeIa.groupBy({ by: ["agente"], where: { contaId, status: "ABERTA" }, _count: { _all: true } }),
    prisma.trabalhoEquipeIa.findMany({
      where: { contaId, status: "FALHOU", concluidoEm: { gte: new Date(agora.getTime() - DIA_MS) } },
      orderBy: { concluidoEm: "desc" },
      select: { agente: true, concluidoEm: true },
    }),
  ]);
  const ultimosConcluidos = await prisma.trabalhoEquipeIa.groupBy({
    by: ["agente"],
    where: { contaId, status: "CONCLUIDO", concluidoEm: { gte: new Date(agora.getTime() - DIA_MS) } },
    _max: { concluidoEm: true },
  });
  const resultado: Record<string, { estado: EstadoAgente; trabalhoAtual: string | null }> = {};
  for (const agente of agentes) {
    const trabalhando = andamento.find((t) => t.agente === agente.agente);
    const falha = falhas.find((f) => f.agente === agente.agente);
    const ultimoBom = ultimosConcluidos.find((c) => c.agente === agente.agente)?._max.concluidoEm;
    const comErro = Boolean(falha?.concluidoEm && (!ultimoBom || ultimoBom < falha.concluidoEm));
    let estado: EstadoAgente = "LIVRE";
    if (!agente.noPlano) estado = "FORA_DO_PLANO";
    else if (!agente.ligado) estado = "DESLIGADO";
    else if (pausada) estado = "PAUSADO";
    else if (trabalhando) estado = "TRABALHANDO";
    else if (comErro) estado = "ERRO";
    else if (esperando.some((e) => e.agente === agente.agente)) estado = "ESPERANDO";
    resultado[agente.agente] = { estado, trabalhoAtual: trabalhando?.titulo ?? null };
  }
  return resultado;
}

export interface PropostaPublica {
  id: string;
  agente: string;
  agenteNome: string;
  tipoAcao: string;
  titulo: string;
  texto: string;
  pergunta: string | null;
  anuncio: string | null;
  limite: number | null;
  memoria: Array<{ rotulo: string; valor: string }>;
  motivo: string;
  risco: string | null;
  status: string;
  expiraEm: string | null;
  criadaEm: string;
  decididaEm: string | null;
  motivoRecusa: string | null;
  podeAprovar: boolean;
  semDesfazer: boolean;
  antes: string | null;
  desfazerAte: string | null;
  href: string | null;
}

const CAMINHO_INTERNO = /^\/(?![/\\])/;

export function caminhoInterno(valor: unknown): string | null {
  return typeof valor === "string" && CAMINHO_INTERNO.test(valor) ? valor : null;
}

export function propostaPublica(proposta: PropostaEquipeIa, nomes: Record<string, unknown>, papel: UserRole, podeVerCusto: boolean): PropostaPublica {
  const depoisBruto = (proposta.depois ?? {}) as Record<string, unknown>;
  const depois = podeVerCusto ? depoisBruto : removerCustos(depoisBruto);
  const memoriaBruta = Array.isArray(proposta.memoria) ? (proposta.memoria as Array<{ rotulo: string; valor: string }>) : [];
  const memoria = podeVerCusto ? memoriaBruta : memoriaBruta.filter((m) => !/custo|margem|lucro|sobra/i.test(`${m.rotulo} ${m.valor}`));
  const agente = proposta.agente as IdAgente;
  return {
    id: proposta.id,
    agente,
    agenteNome: AGENTES[agente] ? nomeDoAgente(agente, nomes) : proposta.agente,
    tipoAcao: proposta.tipoAcao,
    titulo: proposta.titulo,
    texto: typeof depois.texto === "string" ? depois.texto : "",
    pergunta: typeof depois.pergunta === "string" ? depois.pergunta : null,
    anuncio: typeof depois.anuncio === "string" ? depois.anuncio : null,
    limite: typeof depois.limite === "number" ? depois.limite : null,
    memoria,
    motivo: proposta.motivo,
    risco: proposta.risco,
    status: proposta.status,
    expiraEm: proposta.expiraEm?.toISOString() ?? null,
    criadaEm: proposta.createdAt.toISOString(),
    decididaEm: proposta.decididaEm?.toISOString() ?? null,
    motivoRecusa: proposta.motivoRecusa,
    podeAprovar: Boolean(AGENTES[agente]) && podeEditar(papel, AGENTES[agente].permissaoAprovar),
    semDesfazer: proposta.tipoAcao === "RESPONDER_PERGUNTA" || proposta.tipoAcao === "RESPONDER_MENSAGEM" || proposta.tipoAcao === "RESPONDER_RECLAMACAO",
    antes: typeof (proposta.antes as Record<string, unknown> | null)?.texto === "string" ? String((proposta.antes as Record<string, unknown>).texto) : null,
    desfazerAte: proposta.status === "EXECUTADA" && proposta.desfazerAte ? proposta.desfazerAte.toISOString() : null,
    href: caminhoInterno(depois.href),
  };
}

export async function listarPropostas(contaId: string, papel: UserRole, podeVerCusto: boolean, opcoes: { status?: "ABERTA" | "DECIDIDA"; limite?: number } = {}): Promise<PropostaPublica[]> {
  const config = await obterConfiguracaoDaLoja(contaId);
  const propostas = await prisma.propostaEquipeIa.findMany({
    where: { contaId, ...(opcoes.status === "DECIDIDA" ? { status: { not: "ABERTA" } } : { status: "ABERTA" }) },
    orderBy: opcoes.status === "DECIDIDA" ? [{ updatedAt: "desc" }] : [{ expiraEm: "asc" }, { createdAt: "asc" }],
    take: opcoes.limite ?? 50,
  });
  return propostas.map((p) => propostaPublica(p, config.nomes as Record<string, unknown>, papel, podeVerCusto));
}

export interface PrimeiraVisita {
  mlConectado: boolean;
  ninaLigada: boolean;
  primeiraAprovacao: boolean;
  concluida: boolean;
  termosAceitos: boolean;
}

export async function primeiraVisita(contaId: string, ninaLigada: boolean, termosAceitos: boolean): Promise<PrimeiraVisita> {
  const [contaMl, decidida] = await Promise.all([
    prisma.mercadoLivreAccount.count({ where: { userId: contaId, isActive: true } }),
    prisma.propostaEquipeIa.count({ where: { contaId, decididaPorId: { not: null }, status: { in: ["EXECUTADA", "SIMULADA", "AJUSTADA", "APROVADA"] } } }),
  ]);
  const passos = { mlConectado: contaMl > 0, ninaLigada, primeiraAprovacao: decidida > 0 };
  return { ...passos, termosAceitos, concluida: passos.mlConectado && passos.ninaLigada && passos.primeiraAprovacao };
}

export interface EstadoDaSala {
  acesso: AcessoEquipe;
  loja: { nome: string | null; logoUrl: string | null };
  config: { ambiente: string; corLoja: string | null; tom: string; nomes: Record<string, string>; silencioInicioMin: number | null; silencioFimMin: number | null; resumoPorEmail: boolean; pausada: boolean; pausadaPeloAdmin: boolean; enviarAudioDireto: boolean; avisoDitadoVisto: boolean };
  agentes: AgenteNaSala[];
  creditos: { saldo: number; usadosNoCiclo: number; plano: string; renovaEm: string };
  esperando: PropostaPublica[];
  totalEsperando: number;
  eventos: EventoPublico[];
  primeiraVisita: PrimeiraVisita;
  podeConfigurar: boolean;
  podePedir: boolean;
  audio: boolean;
}

async function creditosUsadosNoCiclo(contaId: string, desde: Date): Promise<number> {
  const movimentos = await prisma.movimentoCreditoIa.groupBy({
    by: ["tipo"],
    where: { contaId, createdAt: { gte: desde }, tipo: { in: ["CONSUMO", "ESTORNO"] }, descricao: { startsWith: "Equipe IA" } },
    _sum: { quantidade: true },
  });
  return Math.max(0, -movimentos.reduce((total, m) => total + (m._sum.quantidade ?? 0), 0));
}

export async function montarEstadoDaSala(usuario: { id: string; contaId: string; role: UserRole; podeVerCusto: boolean }, agora: Date = new Date()): Promise<EstadoDaSala> {
  const contaId = usuario.contaId;
  const [acesso, config, agentes, geral, plano] = await Promise.all([
    obterAcessoEquipe(contaId, agora),
    obterConfiguracaoDaLoja(contaId),
    agentesDaLoja(contaId),
    prisma.configuracaoGeral.findUnique({ where: { userId: contaId }, select: { nomeLoja: true, logoUrl: true } }),
    planoDaConta(contaId, agora),
  ]);
  const nomes = config.nomes as Record<string, unknown>;
  const pausada = config.pausada || Boolean(config.pausadaPeloAdminEm);
  const [estados, saldo, usados, esperando, totalEsperando, eventos] = await Promise.all([
    estadosDosAgentes(contaId, agentes, pausada, agora),
    saldoCreditos(contaId, agora),
    creditosUsadosNoCiclo(contaId, plano.ciclo.inicio),
    listarPropostas(contaId, usuario.role, usuario.podeVerCusto, { limite: 3 }),
    prisma.propostaEquipeIa.count({ where: { contaId, status: "ABERTA" } }),
    eventosDesde(contaId, null, usuario.podeVerCusto, 12),
  ]);
  const hojeDoAgente = async (agente: IdAgente) => {
    const hoje = inicioDoDiaSp(agora);
    const [feitos, esperam] = await Promise.all([
      prisma.trabalhoEquipeIa.count({ where: { contaId, agente, status: "CONCLUIDO", concluidoEm: { gte: hoje } } }),
      prisma.propostaEquipeIa.count({ where: { contaId, agente, status: "ABERTA" } }),
    ]);
    if (feitos === 0 && esperam === 0) return "Nada feito hoje ainda.";
    return `${feitos} ${feitos === 1 ? "trabalho concluído" : "trabalhos concluídos"} hoje${esperam > 0 ? `, ${esperam} esperando você` : ""}.`;
  };
  const ninaLigada = agentes.find((a) => a.agente === "nina")?.ligado ?? false;
  return {
    acesso,
    loja: { nome: geral?.nomeLoja ?? null, logoUrl: geral?.logoUrl ?? null },
    config: {
      ambiente: config.ambiente,
      corLoja: config.corLoja,
      tom: config.tom,
      nomes: Object.fromEntries(AGENTES_DISPONIVEIS.map((id) => [id, nomeDoAgente(id, nomes)])),
      silencioInicioMin: config.silencioInicioMin,
      silencioFimMin: config.silencioFimMin,
      resumoPorEmail: config.resumoPorEmail,
      pausada: config.pausada,
      pausadaPeloAdmin: Boolean(config.pausadaPeloAdminEm),
      enviarAudioDireto: config.enviarAudioDireto,
      avisoDitadoVisto: Boolean(config.avisoDitadoVistoEm),
    },
    agentes: await Promise.all(
      agentes.map(async (a) => ({
        id: a.agente,
        nome: nomeDoAgente(a.agente, nomes),
        papel: AGENTES[a.agente].papel,
        faz: AGENTES[a.agente].faz,
        nunca: AGENTES[a.agente].nunca,
        cor: AGENTES[a.agente].cor,
        corEscura: AGENTES[a.agente].corEscura,
        estado: estados[a.agente].estado,
        ligado: a.ligado,
        nivel: a.nivel,
        nivelMaximo: a.nivelMaximo,
        ofereceFazComLimite: a.ofereceFazComLimite,
        hoje: await hojeDoAgente(a.agente),
        trabalhoAtual: estados[a.agente].trabalhoAtual,
      }))
    ),
    creditos: { saldo, usadosNoCiclo: usados, plano: plano.nome, renovaEm: plano.ciclo.fim.toISOString() },
    esperando,
    totalEsperando,
    eventos,
    primeiraVisita: await primeiraVisita(contaId, ninaLigada, Boolean(config.termosAceitosEm)),
    podeConfigurar: podeEditar(usuario.role, "EQUIPE_IA_CONFIGURAR"),
    podePedir: podeEditar(usuario.role, "EQUIPE_IA_VER"),
    audio: audioDaEquipeLigado(),
  };
}

export async function novidadesDaSala(usuario: { contaId: string; role: UserRole; podeVerCusto: boolean }, desde: bigint | null, agora: Date = new Date()) {
  const [config, agentes] = await Promise.all([obterConfiguracaoDaLoja(usuario.contaId), agentesDaLoja(usuario.contaId)]);
  const pausada = config.pausada || Boolean(config.pausadaPeloAdminEm);
  const [eventos, estados, totalEsperando, saldo] = await Promise.all([
    eventosDesde(usuario.contaId, desde, usuario.podeVerCusto, 30),
    estadosDosAgentes(usuario.contaId, agentes, pausada, agora),
    prisma.propostaEquipeIa.count({ where: { contaId: usuario.contaId, status: "ABERTA" } }),
    saldoCreditos(usuario.contaId, agora),
  ]);
  return { eventos, estados, totalEsperando, saldo };
}
