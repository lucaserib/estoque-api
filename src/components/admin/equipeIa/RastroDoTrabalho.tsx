"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { PainelAdmin } from "@/components/admin/ui";
import type { RastroDoTrabalho as Rastro } from "@/modules/admin/equipeIa/rastro";
import { Numero, dataHora, reais, useAdminJson } from "./comum";

const NOME_DO_PASSO: Record<string, string> = {
  SINAL: "Sinal",
  CONTEXTO: "Contexto",
  BUSCA: "Busca",
  CHAMADA: "Chamada ao modelo",
  FERRAMENTA: "Ferramenta",
  CONFERENCIA: "Conferência",
  PROPOSTA: "Proposta",
  EXECUCAO: "Execução",
  PEDIDO: "Pedido entre agentes",
};

function duracao(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} s`;
}

export function RastroDoTrabalho({ trabalhoId }: { trabalhoId: string }) {
  const { dados, erro, recarregar } = useAdminJson<Rastro>(`/api/admin/equipe-ia/rastro/${trabalhoId}`);

  if (erro) return <ErrorState title={erro} onRetry={recarregar} />;
  if (!dados) return <Skeleton className="h-64 w-full rounded-card" />;

  const { trabalho, passos } = dados;
  return (
    <div className="space-y-4">
      <Link href={`/admin/equipe-ia/contas/${trabalho.contaId}`} className="inline-flex min-h-[44px] items-center gap-1 text-sm font-medium text-primary hover:underline">
        <ArrowLeft className="h-4 w-4" /> Voltar para a conta
      </Link>

      <PainelAdmin titulo="Rastro do trabalho">
        <p className={trabalho.oculto ? "italic text-muted-foreground" : "text-foreground"}>{trabalho.titulo}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {trabalho.agente} · {trabalho.tipo} · criado {dataHora(trabalho.criadoEm)}
          {trabalho.concluidoEm ? ` · concluído ${dataHora(trabalho.concluidoEm)}` : ""}
        </p>
        {trabalho.erro && <p className="mt-3 rounded-lg bg-destructive/10 p-3 text-sm text-destructive-text">{trabalho.erro}</p>}
      </PainelAdmin>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <Numero rotulo="Situação" valor={trabalho.status.toLowerCase().replace(/_/g, " ")} />
        <Numero rotulo="Passos" valor={String(passos.length)} />
        <Numero rotulo="Tempo somado" valor={duracao(dados.totalMs)} />
        <Numero rotulo="Custo de IA" valor={reais(dados.custoCentavos)} />
      </div>

      <PainelAdmin titulo="Passo a passo">
        {passos.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Este trabalho ainda não tem passos gravados.</p>
        ) : (
          <ol className="space-y-3">
            {passos.map((passo) => (
              <li key={passo.ordem} className="flex gap-3">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold tabular-nums text-foreground">{passo.ordem}</span>
                <div className="min-w-0 flex-1 border-b border-divider pb-3 last:border-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">{NOME_DO_PASSO[passo.tipo] ?? passo.tipo}</span>
                    <StatusPill tone={passo.ok ? "success" : "critical"}>{passo.ok ? "ok" : "falhou"}</StatusPill>
                    <span className="text-xs text-muted-foreground">
                      {dataHora(passo.inicio)} · {duracao(passo.duracaoMs)}
                    </span>
                  </div>
                  <p className="mt-1 break-words text-sm text-fg2">{passo.resumo}</p>
                  {passo.tipo === "CHAMADA" && (
                    <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                      {passo.tokensEntrada} tokens de entrada, {passo.tokensCacheLeitura} lidos do cache, {passo.tokensSaida} de saída · {reais(passo.custoCentavos)}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-3 text-xs text-muted-foreground">O rastro nunca guarda texto do comprador nem dado pessoal: só contagens, modelo, tempo e custo.</p>
      </PainelAdmin>
    </div>
  );
}
