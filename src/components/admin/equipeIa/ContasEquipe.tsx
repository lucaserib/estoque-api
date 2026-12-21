"use client";

import { useState } from "react";
import { ErrorState } from "@/components/ui/error-state";
import Link from "next/link";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { PainelAdmin, TabelaAdmin } from "@/components/admin/ui";
import type { LinhaContaEquipe } from "@/modules/admin/equipeIa/contas";
import { NOME_DO_NIVEL, dataHora, reais, useAdminJson } from "./comum";

export function ContasEquipe() {
  const [busca, setBusca] = useState("");
  const [termo, setTermo] = useState("");
  const { dados, erro, recarregar } = useAdminJson<{ contas: LinhaContaEquipe[] }>(`/api/admin/equipe-ia/contas${termo ? `?q=${encodeURIComponent(termo)}` : ""}`);

  return (
    <PainelAdmin
      titulo="Lojas que abriram a Equipe IA"
      acao={
        <form
          className="relative w-full sm:w-72"
          onSubmit={(e) => {
            e.preventDefault();
            setTermo(busca.trim());
          }}
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label="Buscar loja ou e-mail" placeholder="Loja ou e-mail" className="h-9 pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </form>
      }
    >
      {erro && <ErrorState title={erro} onRetry={recarregar} />}
      {!dados && !erro && <Skeleton className="h-64 rounded-card" />}
      {dados && (
        <TabelaAdmin
          colunas={[
            { titulo: "Loja" },
            { titulo: "Situação" },
            { titulo: "Plano" },
            { titulo: "Créditos", alinhar: "direita" },
            { titulo: "Custo do ciclo", alinhar: "direita" },
            { titulo: "Agentes" },
            { titulo: "Esperando", alinhar: "direita" },
            { titulo: "Última atividade" },
          ]}
          linhas={dados.contas.map((conta) => [
            <div key="l">
              <Link href={`/admin/equipe-ia/contas/${conta.contaId}`} className="font-medium text-foreground hover:underline">
                {conta.loja}
              </Link>
              <p className="text-xs text-muted-foreground">{conta.email}</p>
            </div>,
            conta.pausadaPeloAdmin ? (
              <StatusPill key="s" tone="critical">Pausada pelo admin</StatusPill>
            ) : conta.pausada ? (
              <StatusPill key="s" tone="warning">Pausada pela loja</StatusPill>
            ) : conta.ligada ? (
              <StatusPill key="s" tone="success">Ligada</StatusPill>
            ) : (
              <StatusPill key="s">Desligada</StatusPill>
            ),
            conta.plano,
            conta.saldo.toLocaleString("pt-BR"),
            <span key="c" className={conta.consumoPercentual !== null && conta.consumoPercentual >= 80 ? "font-semibold text-warning-text" : undefined}>
              {reais(conta.gastoCentavos)} de {reais(conta.tetoCentavos)}
              {conta.consumoPercentual !== null && <span className="block text-xs text-muted-foreground">{conta.consumoPercentual}% do teto</span>}
            </span>,
            <span key="a" className="text-xs">
              {conta.agentes.length === 0 ? "-" : conta.agentes.map((a) => `${a.agente}: ${a.ligado ? NOME_DO_NIVEL[a.nivel] ?? a.nivel : "desligado"}`).join(" · ")}
            </span>,
            String(conta.esperando),
            dataHora(conta.ultimaAtividade),
          ])}
          vazio={termo ? "Nenhuma loja com esse nome ou e-mail." : "Nenhuma loja abriu a Equipe IA ainda."}
        />
      )}
    </PainelAdmin>
  );
}
