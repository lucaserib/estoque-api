"use client";

import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { SelectNativo } from "@/components/ui/native-select";
import { ErrorState } from "@/components/ui/error-state";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { DialogoAcaoAdmin, PainelAdmin, chamarAdmin } from "@/components/admin/ui";
import type { listarImplantacoes } from "@/modules/admin/equipeIa/implantacoes";
import { dataHora, useAdminJson } from "./comum";

type Pedido = Awaited<ReturnType<typeof listarImplantacoes>>[number];

const ROTULO: Record<string, { texto: string; tom: "info" | "warning" | "success" | "neutral" | "primary" }> = {
  NOVO: { texto: "Novo", tom: "primary" },
  AGENDADO: { texto: "Agendado", tom: "info" },
  EM_ANDAMENTO: { texto: "Em andamento", tom: "warning" },
  CONCLUIDO: { texto: "Concluído", tom: "success" },
  CANCELADO: { texto: "Cancelado", tom: "neutral" },
};

function paraCampoData(iso: string | null): string {
  if (!iso) return "";
  const data = new Date(iso);
  const local = new Date(data.getTime() - data.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function CartaoImplantacao({ pedido, situacoes, aoSalvar }: { pedido: Pedido; situacoes: string[]; aoSalvar: () => Promise<void> }) {
  const [situacao, setSituacao] = useState(pedido.situacao);
  const [responsavel, setResponsavel] = useState(pedido.responsavel ?? "");
  const [agendado, setAgendado] = useState(paraCampoData(pedido.agendadoPara));
  const [tarefas, setTarefas] = useState(pedido.tarefas);
  const [salvando, setSalvando] = useState(false);
  const alterado =
    situacao !== pedido.situacao || responsavel !== (pedido.responsavel ?? "") || agendado !== paraCampoData(pedido.agendadoPara) || JSON.stringify(tarefas) !== JSON.stringify(pedido.tarefas);

  return (
    <PainelAdmin
      titulo={pedido.loja}
      acao={<StatusPill tone={ROTULO[pedido.situacao]?.tom ?? "neutral"}>{ROTULO[pedido.situacao]?.texto ?? pedido.situacao}</StatusPill>}
    >
      <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <div className="space-y-3 text-sm">
          <p>
            <span className="text-muted-foreground">Pedido em</span> {dataHora(pedido.criadoEm)} ·{" "}
            <Link href={`/admin/equipe-ia/contas/${pedido.contaId}`} className="hover:underline">
              {pedido.email}
            </Link>
          </p>
          <p>
            <span className="text-muted-foreground">Contato:</span> {pedido.contato}
          </p>
          {pedido.melhorHorario && (
            <p>
              <span className="text-muted-foreground">Melhor horário:</span> {pedido.melhorHorario}
            </p>
          )}
          {pedido.observacao && <p className="rounded-lg bg-muted p-2">{pedido.observacao}</p>}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor={`situacao-${pedido.id}`} className="text-xs text-muted-foreground">
                Situação
              </Label>
              <SelectNativo id={`situacao-${pedido.id}`} value={situacao} onChange={(e) => setSituacao(e.target.value)}>
                {situacoes.map((s) => (
                  <option key={s} value={s}>
                    {ROTULO[s]?.texto ?? s}
                  </option>
                ))}
              </SelectNativo>
            </div>
            <div className="space-y-1">
              <Label htmlFor={`responsavel-${pedido.id}`} className="text-xs text-muted-foreground">
                Responsável
              </Label>
              <Input id={`responsavel-${pedido.id}`} className="h-9" value={responsavel} maxLength={120} onChange={(e) => setResponsavel(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`agendado-${pedido.id}`} className="text-xs text-muted-foreground">
                Chamada marcada
              </Label>
              <Input id={`agendado-${pedido.id}`} className="h-9" type="datetime-local" value={agendado} onChange={(e) => setAgendado(e.target.value)} />
            </div>
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium text-foreground">
            O que fazer ({tarefas.filter((t) => t.feita).length} de {tarefas.length})
          </p>
          <ul className="space-y-2">
            {tarefas.map((tarefa, i) => (
              <li key={tarefa.texto}>
                <label className="flex items-start gap-2 text-sm">
                  <Checkbox
                    className="mt-0.5"
                    checked={tarefa.feita}
                    onCheckedChange={(marcado) => setTarefas(tarefas.map((t, j) => (j === i ? { ...t, feita: marcado === true } : t)))}
                  />
                  <span className={tarefa.feita ? "text-muted-foreground line-through" : "text-foreground"}>{tarefa.texto}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mt-4 flex justify-end">
        <Button disabled={!alterado} onClick={() => setSalvando(true)}>
          Salvar
        </Button>
      </div>
      <DialogoAcaoAdmin
        aberto={salvando}
        aoFechar={() => setSalvando(false)}
        titulo="Salvar a implantação"
        aoConfirmar={async (motivo) => {
          await chamarAdmin(`/api/admin/equipe-ia/implantacoes/${pedido.id}`, "PATCH", {
            situacao,
            responsavel: responsavel.trim() || null,
            agendadoPara: agendado ? new Date(agendado).toISOString() : null,
            tarefas,
            motivo,
          });
          await aoSalvar();
          return "Implantação salva.";
        }}
      />
    </PainelAdmin>
  );
}

export function Implantacoes() {
  const { dados, erro, recarregar } = useAdminJson<{ pedidos: Pedido[]; situacoes: string[] }>("/api/admin/equipe-ia/implantacoes");
  if (erro) return <ErrorState title={erro} onRetry={recarregar} />;
  if (!dados) return <Skeleton className="h-64 rounded-card" />;
  if (dados.pedidos.length === 0) {
    return (
      <PainelAdmin titulo="Implantações">
        <p className="py-8 text-center text-sm text-muted-foreground">Nenhuma loja pediu implantação ainda. O pedido chega pela tela Planos e conexão da loja, e um e-mail avisa o admin.</p>
      </PainelAdmin>
    );
  }
  return (
    <div className="space-y-5">
      {dados.pedidos.map((pedido) => (
        <CartaoImplantacao key={`${pedido.id}-${pedido.situacao}-${pedido.feitas}`} pedido={pedido} situacoes={dados.situacoes} aoSalvar={recarregar} />
      ))}
    </div>
  );
}
