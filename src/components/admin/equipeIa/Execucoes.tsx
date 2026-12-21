"use client";

import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { SelectNativo } from "@/components/ui/native-select";
import { ErrorState } from "@/components/ui/error-state";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { DialogoAcaoAdmin, PainelAdmin, TabelaAdmin, chamarAdmin } from "@/components/admin/ui";
import type { listarExecucoes } from "@/modules/admin/equipeIa/execucoes";
import { dataHora, useAdminJson } from "./comum";

type Dados = Awaited<ReturnType<typeof listarExecucoes>>;

const STATUS = [
  { valor: "", rotulo: "Todas" },
  { valor: "FALHOU", rotulo: "Falharam" },
  { valor: "ENVIANDO", rotulo: "Enviando" },
  { valor: "SEM_CONFERENCIA", rotulo: "Sem conferência" },
  { valor: "CONFERIDA", rotulo: "Conferidas" },
  { valor: "SIMULADA", rotulo: "Simuladas" },
  { valor: "SUBSTITUIDA", rotulo: "Reenviadas" },
  { valor: "DEVOLVIDA", rotulo: "Devolvidas à loja" },
];

const TOM: Record<string, "success" | "warning" | "critical" | "neutral" | "info"> = {
  CONFERIDA: "success",
  SIMULADA: "info",
  FALHOU: "critical",
  ENVIANDO: "info",
  SEM_CONFERENCIA: "warning",
  SUBSTITUIDA: "neutral",
  DEVOLVIDA: "warning",
};


export function Execucoes() {
  const [status, setStatus] = useState("");
  const [tipo, setTipo] = useState("");
  const [comErro, setComErro] = useState(false);
  const parametros = new URLSearchParams({ ...(status ? { status } : {}), ...(tipo ? { tipo } : {}), ...(comErro ? { erro: "1" } : {}) });
  const { dados, erro, recarregar } = useAdminJson<Dados>(`/api/admin/equipe-ia/execucoes?${parametros.toString()}`);
  const [alvo, setAlvo] = useState<string | null>(null);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2">
          <span className="text-muted-foreground">Situação</span>
          <SelectNativo value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUS.map((s) => (
              <option key={s.valor} value={s.valor}>
                {s.rotulo}
                {s.valor && dados?.contagem[s.valor] ? ` (${dados.contagem[s.valor]})` : ""}
              </option>
            ))}
          </SelectNativo>
        </label>
        <label className="flex items-center gap-2">
          <span className="text-muted-foreground">Tipo</span>
          <SelectNativo value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="">Todos</option>
            <option value="PERGUNTA">Resposta de pergunta</option>
            <option value="MENSAGEM">Mensagem de pós-venda</option>
          </SelectNativo>
        </label>
        <label className="flex items-center gap-2">
          <Checkbox checked={comErro} onCheckedChange={(marcado) => setComErro(marcado === true)} />
          Só com erro
        </label>
      </div>

      <PainelAdmin titulo="Envios ao Mercado Livre">
        {erro && <ErrorState title={erro} onRetry={recarregar} />}
        {!dados && !erro && <Skeleton className="h-64 rounded-card" />}
        {dados && (
          <TabelaAdmin
            colunas={[
              { titulo: "Quando" },
              { titulo: "Loja" },
              { titulo: "Tipo" },
              { titulo: "Situação" },
              { titulo: "HTTP", alinhar: "direita" },
              { titulo: "Tentativas", alinhar: "direita" },
              { titulo: "Resposta do ML" },
              { titulo: "" },
            ]}
            linhas={dados.execucoes.map((e) => [
              dataHora(e.criadoEm),
              <Link key="l" href={`/admin/equipe-ia/contas/${e.contaId}`} className="hover:underline">
                {e.loja}
              </Link>,
              e.tipo === "PERGUNTA" ? "Resposta" : e.tipo === "MENSAGEM" ? "Pós-venda" : e.tipo || "-",
              <StatusPill key="s" tone={TOM[e.status] ?? "neutral"}>
                {e.status.toLowerCase().replace(/_/g, " ")}
              </StatusPill>,
              e.httpStatus ? String(e.httpStatus) : "-",
              String(e.tentativas),
              <span key="r" className="block max-w-[320px] break-words text-xs text-muted-foreground">
                {e.erro ?? e.respostaResumida ?? (e.status === "SIMULADA" ? "Nada enviado: escrita desligada." : "-")}
              </span>,
              <div key="b" className="flex flex-wrap justify-end gap-2">
                {e.trabalhoId && (
                  <Button asChild size="sm" variant="ghost">
                    <Link href={`/admin/equipe-ia/rastro/${e.trabalhoId}`}>Rastro</Link>
                  </Button>
                )}
                {e.podeTentarDeNovo && (
                  <Button size="sm" variant="outline" onClick={() => setAlvo(e.id)}>
                    Tentar de novo
                  </Button>
                )}
              </div>,
            ])}
            vazio="Nenhum envio com esses filtros."
          />
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          O texto da resposta não aparece aqui; abra a conta para ver com motivo. Tentar de novo só aparece para envio que falhou ou ficou preso, e sempre relê o Mercado Livre antes.
        </p>
      </PainelAdmin>

      <DialogoAcaoAdmin
        aberto={alvo !== null}
        aoFechar={() => setAlvo(null)}
        titulo="Tentar de novo no Mercado Livre"
        descricao="O Skubo relê o Mercado Livre antes. Se a resposta já estiver lá, só acerta o registro; se o ML recusou o conteúdo, devolve para a loja ajustar; se foi falha técnica, reenvia o texto que a loja aprovou."
        aoConfirmar={async (motivo) => {
          if (!alvo) return;
          const resultado = await chamarAdmin<{ mensagem: string }>(`/api/admin/equipe-ia/execucoes/${alvo}`, "POST", { motivo });
          await recarregar();
          return resultado.mensagem;
        }}
      />
    </div>
  );
}
