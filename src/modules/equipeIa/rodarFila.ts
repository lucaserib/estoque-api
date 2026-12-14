import { equipeIaLigadaNoServidor } from "./config";
import { processarFila } from "./fila";
import { liberarReservasVencidas } from "./orcamento";
import { PROCESSADORES } from "./processadores";
import { rodarRotinas } from "./rotinas/cron";
import { conferirMetas } from "./alertasDaPlataforma";

export async function rodarFilaDaEquipe(
  orcamentoMs = 40_000,
  agora: Date = new Date()
): Promise<{ desligada: boolean; processados: number; falhas: number; reservasLiberadas: number; conferencias: number }> {
  if (!equipeIaLigadaNoServidor()) return { desligada: true, processados: 0, falhas: 0, reservasLiberadas: 0, conferencias: 0 };
  const inicio = Date.now();
  const reservasLiberadas = await liberarReservasVencidas(agora).catch(() => 0);
  const { enfileiradas: conferencias } = await rodarRotinas(agora, undefined, { orcamentoMs: Math.floor(orcamentoMs / 2) }).catch((erro) => {
    console.error("[EQUIPE_IA] Falha ao rodar as rotinas", { erro: erro instanceof Error ? erro.name : "desconhecido" });
    return { enfileiradas: 0, adiadas: 0 };
  });
  if (agora.getUTCMinutes() % 5 === 0) {
    await conferirMetas(agora).catch((erro) => {
      console.error("[EQUIPE_IA] Falha ao conferir as metas", { erro: erro instanceof Error ? erro.name : "desconhecido" });
    });
  }
  const { processados, falhas } = await processarFila({ processadores: PROCESSADORES, orcamentoMs: Math.max(5_000, orcamentoMs - (Date.now() - inicio)) });
  return { desligada: false, processados, falhas, reservasLiberadas, conferencias };
}

export async function rodarFilaDepoisDoAviso(): Promise<void> {
  if (!equipeIaLigadaNoServidor()) return;
  await processarFila({ processadores: PROCESSADORES, orcamentoMs: 20_000 });
}
