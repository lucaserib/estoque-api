import { cicloDoMes } from "@/modules/equipeIa/orcamento";

export const PERIODOS_ADMIN = ["mes", "mes-anterior", "30d", "90d"] as const;
export type PeriodoAdmin = (typeof PERIODOS_ADMIN)[number];

export interface JanelaAdmin {
  chave: PeriodoAdmin;
  inicio: Date;
  fim: Date;
  rotulo: string;
}

const DIA_MS = 86_400_000;

export function lerPeriodoAdmin(valor: string | null | undefined): PeriodoAdmin {
  return (PERIODOS_ADMIN as readonly string[]).includes(valor ?? "") ? (valor as PeriodoAdmin) : "mes";
}

export function janelaDoPeriodo(chave: PeriodoAdmin, agora: Date = new Date()): JanelaAdmin {
  if (chave === "30d" || chave === "90d") {
    const dias = chave === "30d" ? 30 : 90;
    return { chave, inicio: new Date(agora.getTime() - dias * DIA_MS), fim: agora, rotulo: `Últimos ${dias} dias` };
  }
  const atual = cicloDoMes(agora);
  if (chave === "mes") return { chave, inicio: atual.inicio, fim: agora, rotulo: "Este mês até hoje" };
  const anterior = cicloDoMes(new Date(atual.inicio.getTime() - 1));
  return { chave, inicio: anterior.inicio, fim: anterior.fim, rotulo: "Mês passado" };
}
