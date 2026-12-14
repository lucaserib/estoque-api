import { z } from "zod";
import type { AgenteLoja, ConfiguracaoEquipeIa, NivelAgente, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AGENTES, AGENTES_DISPONIVEIS, ehAgente, type IdAgente } from "./agentes";
import { limitarNivel, nivelAcima, ofereceFazComLimite } from "./politica";
import { nivelMaximoPermitido } from "./prontidao";
import { registrarEvento } from "./eventos";
import { lerVazao, vazaoSchema, type LimitesDeVazao } from "./vazao";
import { enfileirar } from "./fila";

export const AMBIENTES = ["DIA", "NOITE", "MENTA", "LOJA"] as const;
export const TONS = ["DIRETO", "ACOLHEDOR", "FORMAL"] as const;
export type Ambiente = (typeof AMBIENTES)[number];
export type Tom = (typeof TONS)[number];

const agentePlataformaSchema = z.object({
  ligado: z.boolean(),
  nivelMaximo: z.enum(["OBSERVA", "SUGERE", "FAZ_COM_LIMITE"]),
  modelo: z.enum(["RAPIDO", "PRINCIPAL"]),
});

export type AgentePlataforma = z.infer<typeof agentePlataformaSchema>;

export function padraoDoAgente(agente: IdAgente): AgentePlataforma {
  return { ligado: true, nivelMaximo: "FAZ_COM_LIMITE", modelo: agente === "kubo" ? "PRINCIPAL" : "RAPIDO" };
}

export interface ConfiguracaoPlataforma {
  ligada: boolean;
  liberarTodas: boolean;
  contasLiberadas: string[];
  agentes: Record<IdAgente, AgentePlataforma>;
  vazao: LimitesDeVazao;
  atualizadaPor: string | null;
}

export async function obterConfiguracaoPlataforma(): Promise<ConfiguracaoPlataforma> {
  const linha = await prisma.configuracaoPlataformaEquipeIa.findUnique({ where: { id: "global" } });
  const agentesBrutos = (linha?.agentes ?? {}) as Record<string, unknown>;
  const agentes = {} as Record<IdAgente, AgentePlataforma>;
  for (const id of Object.keys(AGENTES) as IdAgente[]) {
    const lido = agentePlataformaSchema.safeParse(agentesBrutos[id]);
    agentes[id] = lido.success ? lido.data : padraoDoAgente(id);
  }
  return {
    ligada: linha?.ligada ?? true,
    liberarTodas: linha?.liberarTodas ?? false,
    contasLiberadas: linha?.contasLiberadas ?? [],
    agentes,
    vazao: lerVazao(linha?.vazao),
    atualizadaPor: linha?.atualizadaPor ?? null,
  };
}

let vazaoEmCache: { ate: number; valor: LimitesDeVazao } | null = null;

export async function limitesDeVazao(): Promise<LimitesDeVazao> {
  if (vazaoEmCache && vazaoEmCache.ate > Date.now()) return vazaoEmCache.valor;
  const valor = (await obterConfiguracaoPlataforma()).vazao;
  vazaoEmCache = { ate: Date.now() + 30_000, valor };
  return valor;
}

export async function salvarConfiguracaoPlataforma(
  mudanca: Partial<Pick<ConfiguracaoPlataforma, "ligada" | "liberarTodas" | "contasLiberadas" | "agentes">> & { vazao?: Partial<LimitesDeVazao> },
  adminEmail: string
): Promise<{ antes: ConfiguracaoPlataforma; depois: ConfiguracaoPlataforma }> {
  const antes = await obterConfiguracaoPlataforma();
  const agentes = mudanca.agentes ? { ...antes.agentes, ...mudanca.agentes } : antes.agentes;
  Object.values(agentes).forEach((valor) => agentePlataformaSchema.parse(valor));
  const dados = {
    ligada: mudanca.ligada ?? antes.ligada,
    liberarTodas: mudanca.liberarTodas ?? antes.liberarTodas,
    contasLiberadas: (mudanca.contasLiberadas ?? antes.contasLiberadas).map((c) => c.trim().toLowerCase()).filter(Boolean),
    agentes: agentes as unknown as Prisma.InputJsonValue,
    vazao: vazaoSchema.parse({ ...antes.vazao, ...mudanca.vazao }),
    atualizadaPor: adminEmail,
  };
  vazaoEmCache = null;
  await prisma.configuracaoPlataformaEquipeIa.upsert({ where: { id: "global" }, create: { id: "global", ...dados }, update: dados });
  return { antes, depois: await obterConfiguracaoPlataforma() };
}

export async function obterConfiguracaoDaLoja(contaId: string): Promise<ConfiguracaoEquipeIa> {
  const existente = await prisma.configuracaoEquipeIa.findUnique({ where: { contaId } });
  if (existente) return existente;
  return prisma.configuracaoEquipeIa.upsert({ where: { contaId }, create: { contaId }, update: {} });
}

export interface AgenteDaLoja {
  agente: IdAgente;
  ligado: boolean;
  ligadoNaLoja: boolean;
  nivel: NivelAgente;
  nivelMaximo: NivelAgente;
  ofereceFazComLimite: boolean;
  limites: Record<string, unknown>;
  linha: AgenteLoja | null;
  noPlano: boolean;
}

function nivelMaximoDaLoja(agente: IdAgente, plataforma: ConfiguracaoPlataforma): NivelAgente {
  return limitarNivel(plataforma.agentes[agente].nivelMaximo, nivelMaximoPermitido(agente));
}

export async function agentesDaLoja(contaId: string, plataforma?: ConfiguracaoPlataforma): Promise<AgenteDaLoja[]> {
  const config = plataforma ?? (await obterConfiguracaoPlataforma());
  const { agentesDoPlano } = await import("./plano");
  const [linhas, doPlano] = await Promise.all([prisma.agenteLoja.findMany({ where: { contaId } }), agentesDoPlano(contaId)]);
  return AGENTES_DISPONIVEIS.map((agente) => {
    const noPlano = doPlano.includes(agente);
    const linha = linhas.find((l) => l.agente === agente) ?? null;
    const maximo = nivelMaximoDaLoja(agente, config);
    const contadores = {
      nivel: linha?.nivel ?? "SUGERE",
      aprovadosTotal: linha?.aprovadosTotal ?? 0,
      aprovadosSemMudanca: linha?.aprovadosSemMudanca ?? 0,
      aprovadosSeguidos: linha?.aprovadosSeguidos ?? 0,
      recusadosSeguidos: linha?.recusadosSeguidos ?? 0,
      correcoesDeFato: linha?.correcoesDeFato ?? [],
    };
    return {
      agente,
      ligado: agente === "kubo" ? config.agentes.kubo.ligado : Boolean(linha?.ligado) && config.agentes[agente].ligado && noPlano,
      ligadoNaLoja: agente === "kubo" ? config.agentes.kubo.ligado : Boolean(linha?.ligado) && config.agentes[agente].ligado,
      nivel: limitarNivel(linha?.nivel ?? "SUGERE", maximo),
      nivelMaximo: maximo,
      ofereceFazComLimite: maximo === "FAZ_COM_LIMITE" && ofereceFazComLimite(contadores),
      limites: (linha?.limites as Record<string, unknown> | null) ?? {},
      linha,
      noPlano,
    };
  });
}

export class NivelNaoLiberadoError extends Error {
  readonly code = "NIVEL_NAO_LIBERADO";
}

export async function ligarAgente(contaId: string, agente: string, ligado: boolean, autorId: string): Promise<AgenteLoja> {
  if (!ehAgente(agente) || !AGENTES[agente].disponivel || agente === "kubo") throw new NivelNaoLiberadoError("Agente indisponível.");
  if (ligado) {
    const [{ agentesDoPlano }, { PlanoNaoIncluiError }] = await Promise.all([import("./plano"), import("./agentesDoPlano")]);
    if (!(await agentesDoPlano(contaId)).includes(agente)) throw new PlanoNaoIncluiError(AGENTES[agente].nome);
  }
  const linha = await prisma.agenteLoja.upsert({
    where: { contaId_agente: { contaId, agente } },
    create: { contaId, agente, ligado, nivel: limitarNivel("SUGERE", nivelMaximoPermitido(agente)), ligadoEm: ligado ? new Date() : null },
    update: { ligado, ...(ligado ? { ligadoEm: new Date() } : {}) },
  });
  await registrarEvento({
    contaId,
    agente,
    tipo: "CONFIGURACAO",
    texto: ligado ? `foi ligada e começa no nível ${linha.nivel === "OBSERVA" ? "Observa" : linha.nivel === "SUGERE" ? "Sugere" : "Faz com limite"}.` : "foi desligada.",
    dados: { autorId },
  });
  const { sincronizarRotinasDaConta } = await import("./rotinas/cron");
  await sincronizarRotinasDaConta(contaId);
  if (ligado && agente === "nina") {
    await enfileirar({
      contaId,
      agente,
      tipo: "buscar_perguntas",
      origem: "SISTEMA",
      chave: `buscar:ligar:${(linha.ligadoEm ?? new Date()).toISOString()}`,
      titulo: "Buscar perguntas sem resposta dos últimos 7 dias",
      prioridade: 5,
      textoEvento: "foi buscar as perguntas sem resposta dos últimos 7 dias.",
    });
  }
  return linha;
}

export async function definirNivel(contaId: string, agente: string, nivel: NivelAgente, autorId: string): Promise<AgenteDaLoja> {
  if (!ehAgente(agente) || !AGENTES[agente].disponivel || agente === "kubo") throw new NivelNaoLiberadoError("Agente indisponível.");
  const atual = (await agentesDaLoja(contaId)).find((a) => a.agente === agente)!;
  if (nivelAcima(nivel, atual.nivelMaximo)) {
    throw new NivelNaoLiberadoError(`O nível máximo da ${AGENTES[agente].nome} agora é ${atual.nivelMaximo === "OBSERVA" ? "Observa" : "Sugere"}.`);
  }
  if (nivel === "FAZ_COM_LIMITE" && atual.nivel !== "FAZ_COM_LIMITE" && !atual.ofereceFazComLimite) {
    throw new NivelNaoLiberadoError("Faz com limite só libera depois de 20 respostas aprovadas, com pelo menos 90% sem mudança.");
  }
  await prisma.agenteLoja.upsert({
    where: { contaId_agente: { contaId, agente } },
    create: { contaId, agente, nivel },
    update: { nivel, ...(nivel === "FAZ_COM_LIMITE" ? { nivelMaximoLiberado: "FAZ_COM_LIMITE", ofertaNivelEm: null } : {}) },
  });
  const nomes: Record<NivelAgente, string> = { OBSERVA: "Observa", SUGERE: "Sugere", FAZ_COM_LIMITE: "Faz com limite" };
  await registrarEvento({ contaId, agente, tipo: "NIVEL", texto: `passou para o nível ${nomes[nivel]}.`, dados: { autorId } });
  return (await agentesDaLoja(contaId)).find((a) => a.agente === agente)!;
}

const horario = z.number().int().min(0).max(24 * 60 - 1);

export const personalizacaoSchema = z.object({
  ambiente: z.enum(AMBIENTES).optional(),
  tom: z.enum(TONS).optional(),
  nomes: z.record(z.string(), z.string().trim().max(14)).optional(),
  silencioInicioMin: horario.nullable().optional(),
  silencioFimMin: horario.nullable().optional(),
  regrasLoja: z.string().trim().max(2000).nullable().optional(),
  margemMinima: z.number().min(0).max(0.9).nullable().optional(),
  enviarAudioDireto: z.boolean().optional(),
  avisarUsuarioIds: z.array(z.string().min(1)).max(20).optional(),
  corLoja: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Escolha uma cor válida.").nullable().optional(),
});

export type Personalizacao = z.infer<typeof personalizacaoSchema>;

export async function salvarPersonalizacao(contaId: string, dados: Personalizacao): Promise<ConfiguracaoEquipeIa> {
  const validos = personalizacaoSchema.parse(dados);
  const nomes = validos.nomes ? Object.fromEntries(Object.entries(validos.nomes).filter(([id]) => ehAgente(id))) : undefined;
  await obterConfiguracaoDaLoja(contaId);
  return prisma.configuracaoEquipeIa.update({
    where: { contaId },
    data: {
      ...(validos.ambiente ? { ambiente: validos.ambiente } : {}),
      ...(validos.tom ? { tom: validos.tom } : {}),
      ...(nomes ? { nomes } : {}),
      ...(validos.silencioInicioMin !== undefined ? { silencioInicioMin: validos.silencioInicioMin } : {}),
      ...(validos.silencioFimMin !== undefined ? { silencioFimMin: validos.silencioFimMin } : {}),
      ...(validos.regrasLoja !== undefined ? { regrasLoja: validos.regrasLoja } : {}),
      ...(validos.margemMinima !== undefined ? { margemMinima: validos.margemMinima } : {}),
      ...(validos.enviarAudioDireto !== undefined ? { enviarAudioDireto: validos.enviarAudioDireto } : {}),
      ...(validos.avisarUsuarioIds ? { avisarUsuarioIds: validos.avisarUsuarioIds } : {}),
      ...(validos.corLoja !== undefined ? { corLoja: validos.corLoja } : {}),
    },
  });
}

export { emSilencio } from "./rotinas/agenda";
