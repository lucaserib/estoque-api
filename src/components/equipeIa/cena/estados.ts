import type { IdAgente } from "@/modules/equipeIa/agentes";
import type { EventoPublico } from "@/modules/equipeIa/eventos";
import type { EstadoAgente } from "@/modules/equipeIa/sala";
import type { Pose } from "./Cubinho";
import type { LuzDaTela } from "./pecas/formas";

export const CORES_DO_SINAL = {
  verde: "#16B88C",
  ambar: "#F5A524",
  vermelho: "#E5484D",
  selecionado: "#7C63FF",
} as const;

export interface LinhaDoEstado {
  texto: string;
  pose: Pose;
  tela: LuzDaTela;
  anel: string | null;
  anelPulsa: boolean;
  progresso: boolean;
  borda: "normal" | "ambar" | "vermelha";
  animado: boolean;
  podeIrAoBalcao: boolean;
}

export const ESTADOS_NA_CENA: Record<EstadoAgente, LinhaDoEstado> = {
  TRABALHANDO: { texto: "trabalhando", pose: "trabalhando", tela: "piscando", anel: CORES_DO_SINAL.verde, anelPulsa: true, progresso: true, borda: "normal", animado: true, podeIrAoBalcao: false },
  ESPERANDO: { texto: "esperando você", pose: "parado", tela: "acesa", anel: CORES_DO_SINAL.ambar, anelPulsa: true, progresso: false, borda: "ambar", animado: true, podeIrAoBalcao: true },
  LIVRE: { texto: "livre", pose: "parado", tela: "acesa", anel: null, anelPulsa: false, progresso: false, borda: "normal", animado: true, podeIrAoBalcao: false },
  PAUSADO: { texto: "em pausa", pose: "quieto", tela: "acesa", anel: null, anelPulsa: false, progresso: false, borda: "normal", animado: false, podeIrAoBalcao: false },
  ERRO: { texto: "com erro", pose: "cabisbaixo", tela: "acesa", anel: CORES_DO_SINAL.vermelho, anelPulsa: false, progresso: false, borda: "vermelha", animado: false, podeIrAoBalcao: false },
  DESLIGADO: { texto: "desligado", pose: "vazio", tela: "apagada", anel: null, anelPulsa: false, progresso: false, borda: "normal", animado: false, podeIrAoBalcao: false },
  FORA_DO_PLANO: { texto: "fora do plano", pose: "apagado", tela: "apagada", anel: null, anelPulsa: false, progresso: false, borda: "normal", animado: false, podeIrAoBalcao: false },
};

export interface CaminhoDoErro {
  texto: string;
  href: string;
}

export interface AgenteParaEstado {
  id: IdAgente;
  nome: string;
  papel: string;
  estado: EstadoAgente;
  detalhe?: string | null;
  abertas?: number;
  plano?: string | null;
  encontraria?: string | null;
  caminho?: CaminhoDoErro | null;
}

export interface AparenciaNaCena extends Omit<LinhaDoEstado, "borda"> {
  borda: LinhaDoEstado["borda"] | "selecionada";
  contagem: number;
  extra: string | null;
  segundaLinha: string | null;
  desbotado: boolean;
}

export function aparenciaNaCena(agente: AgenteParaEstado, opcoes: { selecionado?: boolean; semCredito?: boolean } = {}): AparenciaNaCena {
  const linha = ESTADOS_NA_CENA[agente.estado];
  const contagem = agente.estado === "DESLIGADO" || agente.estado === "FORA_DO_PLANO" ? 0 : Math.max(0, agente.abertas ?? 0);
  let extra: string | null = null;
  let segundaLinha: string | null = null;
  if (agente.estado === "PAUSADO") extra = "pausado";
  if (agente.estado === "ERRO") extra = (agente.caminho ?? { texto: "Ver o erro" }).texto;
  if (agente.estado === "FORA_DO_PLANO") {
    extra = agente.plano ? `no plano ${agente.plano}` : "fora do plano";
    segundaLinha = agente.encontraria ? `Encontraria hoje: ${agente.encontraria}` : null;
  }
  const borda = opcoes.selecionado ? "selecionada" : linha.borda === "normal" && contagem > 0 ? "ambar" : linha.borda;
  return {
    ...linha,
    anel: opcoes.selecionado ? CORES_DO_SINAL.selecionado : linha.anel,
    anelPulsa: opcoes.selecionado ? false : linha.anelPulsa,
    borda,
    contagem,
    extra,
    segundaLinha,
    desbotado: Boolean(opcoes.semCredito),
  };
}

function papelNaFrase(papel: string): string {
  if (/^Mercado\b/.test(papel)) return papel;
  return papel.charAt(0).toLowerCase() + papel.slice(1);
}

function detalheDoRotulo(agente: AgenteParaEstado): string | null {
  const abertas = agente.abertas ?? 0;
  if (agente.estado === "ESPERANDO" && abertas > 0) return `${abertas} ${abertas === 1 ? "proposta aberta" : "propostas abertas"}`;
  if (agente.estado === "ERRO") return (agente.caminho ?? { texto: "Ver o erro" }).texto.toLowerCase();
  if (agente.estado === "FORA_DO_PLANO") {
    const plano = agente.plano ? `no plano ${agente.plano}` : null;
    const achado = agente.encontraria ? `encontraria hoje ${agente.encontraria}` : null;
    return [plano, achado].filter(Boolean).join(", ") || null;
  }
  return agente.detalhe?.trim() || null;
}

export function rotuloDoAgente(agente: AgenteParaEstado): string {
  const detalhe = detalheDoRotulo(agente);
  return `${agente.nome}, ${papelNaFrase(agente.papel)}, ${ESTADOS_NA_CENA[agente.estado].texto}${detalhe ? `: ${detalhe}` : ""}`;
}

const ACESSO_RECUSADO = /reconecte o mercado livre/i;

export function caminhoDoErro(agente: string, eventos: Pick<EventoPublico, "seq" | "agente" | "tipo" | "texto">[]): CaminhoDoErro {
  const ultima = eventos
    .filter((e) => e.agente === agente && e.tipo === "FALHOU")
    .sort((a, b) => (BigInt(a.seq) < BigInt(b.seq) ? -1 : 1))
    .at(-1);
  if (ultima && ACESSO_RECUSADO.test(ultima.texto)) return { texto: "Reconectar o Mercado Livre", href: "/integracoes" };
  return { texto: "Ver o erro", href: `/equipe-ia/agentes/${agente}` };
}

export function prazoCurto(prazos: Array<string | null>, agora: number): string | null {
  const futuros = prazos.filter((p): p is string => Boolean(p)).map((p) => Date.parse(p) - agora).filter((ms) => ms > 0);
  if (futuros.length === 0) return null;
  const horas = Math.ceil(Math.min(...futuros) / 3_600_000);
  return horas < 48 ? `${horas} h` : `${Math.floor(horas / 24)} d`;
}
