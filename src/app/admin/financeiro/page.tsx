"use client";

import { Fragment, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { PainelAdmin, TabelaAdmin } from "@/components/admin/ui";
import { formatBRL } from "@/lib/format";

interface ContaRecalculada {
  contaId: string;
  email: string | null;
  nomeLoja: string | null;
  meses: number;
  terminou: boolean;
  lucroAntes: number;
  lucroDepois: number | null;
  porMes: Array<{
    competencia: string;
    lucroAntes: number;
    lucroDepois: number | null;
    impostoAntes: number;
    impostoDepois: number | null;
    freteAntes: number;
    freteDepois: number | null;
  }>;
}

function diferenca(antes: number, depois: number | null) {
  if (depois == null) return <span className="text-muted-foreground">-</span>;
  const d = depois - antes;
  return <span className={d < 0 ? "text-destructive-text" : d > 0 ? "text-success-text" : "text-muted-foreground"}>{formatBRL(d)}</span>;
}

export default function AdminFinanceiroPage() {
  const [contas, setContas] = useState<ContaRecalculada[] | null>(null);
  const [aberta, setAberta] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/financeiro/recalculo")
      .then((r) => (r.ok ? r.json() : { contas: [] }))
      .then((corpo) => setContas(corpo.contas))
      .catch(() => setContas([]));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financeiro"
        subtitle="Recálculo do Ciclo 19: o retrato de cada conta antes de reprocessar com as regras novas de frete, custo e imposto, e o retrato depois."
      />
      <PainelAdmin titulo="Recálculo do Ciclo 19">
        {contas === null ? (
          <Skeleton className="h-40 rounded-md" />
        ) : (
          <TabelaAdmin
            vazio="Nenhuma conta foi reprocessada ainda. O retrato de antes é gravado quando a conta começa a reimportar."
            colunas={[
              { titulo: "Conta" },
              { titulo: "Situação" },
              { titulo: "Meses", alinhar: "direita" },
              { titulo: "Lucro antes", alinhar: "direita" },
              { titulo: "Lucro depois", alinhar: "direita" },
              { titulo: "Diferença", alinhar: "direita" },
            ]}
            linhas={contas.flatMap((c) => {
              const principal = [
                <Button key="conta" type="button" variant="link" size="sm" aria-expanded={aberta === c.contaId} className="h-auto p-0 text-left" onClick={() => setAberta(aberta === c.contaId ? null : c.contaId)}>
                  {c.nomeLoja ?? c.email ?? c.contaId}
                </Button>,
                c.terminou ? <StatusPill tone="success">reprocessada</StatusPill> : <StatusPill tone="warning">reprocessando</StatusPill>,
                c.meses,
                formatBRL(c.lucroAntes),
                c.lucroDepois == null ? "-" : formatBRL(c.lucroDepois),
                diferenca(c.lucroAntes, c.lucroDepois),
              ];
              if (aberta !== c.contaId) return [principal];
              return [
                principal,
                ...c.porMes.map((m) => [
                  <span key="mes" className="pl-4 text-muted-foreground">{m.competencia}</span>,
                  <Fragment key="detalhe">
                    <span className="text-xs text-muted-foreground">
                      imposto {formatBRL(m.impostoAntes)} → {m.impostoDepois == null ? "-" : formatBRL(m.impostoDepois)}; frete {formatBRL(m.freteAntes)} →{" "}
                      {m.freteDepois == null ? "-" : formatBRL(m.freteDepois)}
                    </span>
                  </Fragment>,
                  "",
                  formatBRL(m.lucroAntes),
                  m.lucroDepois == null ? "-" : formatBRL(m.lucroDepois),
                  diferenca(m.lucroAntes, m.lucroDepois),
                ]),
              ];
            })}
          />
        )}
      </PainelAdmin>
    </div>
  );
}
