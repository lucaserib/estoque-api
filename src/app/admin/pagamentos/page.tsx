"use client";

import { useCallback, useEffect, useState } from "react";
import { SelectNativo } from "@/components/ui/native-select";
import Link from "next/link";
import { Download } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusPill } from "@/components/ui/status-pill";
import { BarraDeFiltros, CampoDoFiltro, DialogoAcaoAdmin, EstadoDaCarga, PainelAdmin, TabelaAdmin, baixarArquivo, chamarAdmin } from "@/components/admin/ui";
import { formatBRL, formatDateBR, formatNumberBR } from "@/lib/format";

interface Pagamento {
  id: string;
  mpPaymentId: string;
  contaId: string;
  tipo: "ASSINATURA" | "CREDITO_IA" | "EQUIPE_IA";
  valorCentavos: number;
  status: string;
  metodo: string | null;
  aprovadoEm: string | null;
  createdAt: string;
  emailConta: string | null;
  loja: string | null;
}

interface Assinatura {
  userId: string;
  status: string;
  plan: string | null;
  precoContratadoCentavos: number | null;
  trialEndsAt: string;
  currentPeriodEnd: string | null;
  proximaCobrancaEm: string | null;
  descontoAplicadoCentavos: number | null;
  pausadaAte: string | null;
  email: string;
  loja: string | null;
  testeInterno: boolean;
}

const TOM_STATUS: Record<string, "success" | "warning" | "critical" | "neutral"> = {
  approved: "success",
  pending: "warning",
  in_process: "warning",
  rejected: "critical",
  cancelled: "neutral",
  refunded: "neutral",
  charged_back: "critical",
};

export default function AdminPagamentosPage() {
  const [aba, setAba] = useState<"pagamentos" | "assinaturas">("pagamentos");
  const [filtros, setFiltros] = useState({ tipo: "", status: "", de: "", ate: "" });
  const [pagamentos, setPagamentos] = useState<Pagamento[] | null>(null);
  const [assinaturas, setAssinaturas] = useState<Assinatura[] | null>(null);
  const [estorno, setEstorno] = useState<Pagamento | null>(null);
  const [falhou, setFalhou] = useState(false);

  const parametros = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v)).toString();

  const carregar = useCallback(async () => {
    try {
      const [p, a] = await Promise.all([fetch(`/api/admin/pagamentos?${parametros}`), fetch("/api/admin/assinaturas")]);
      if (p.ok) setPagamentos((await p.json()).pagamentos);
      if (a.ok) setAssinaturas((await a.json()).assinaturas);
      setFalhou(!p.ok || !a.ok);
    } catch {
      setFalhou(true);
    }
  }, [parametros]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const porStatus = (assinaturas ?? []).reduce<Record<string, number>>((t, a) => ({ ...t, [a.status]: (t[a.status] ?? 0) + 1 }), {});

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assinaturas e pagamentos"
        subtitle="Todo pagamento do Mercado Pago passa por aqui. Valores sem dados de cartão."
        actions={
          <Button variant="outline" size="sm" className="gap-2" onClick={() => baixarArquivo(`/api/admin/pagamentos?${parametros}${parametros ? "&" : ""}formato=csv`)}>
            <Download className="h-4 w-4" /> Exportar CSV
          </Button>
        }
      />
      <Tabs value={aba} onValueChange={(valor) => setAba(valor as "pagamentos" | "assinaturas")}>
        <TabsList>
          <TabsTrigger value="pagamentos">Pagamentos</TabsTrigger>
          <TabsTrigger value="assinaturas">Assinaturas</TabsTrigger>
        </TabsList>
      </Tabs>

      {aba === "pagamentos" ? (
        <>
          <PainelAdmin titulo={pagamentos ? `${formatNumberBR(pagamentos.length)} pagamento(s)` : "Pagamentos"}>
            <BarraDeFiltros>
              <CampoDoFiltro rotulo="Tipo">
                <SelectNativo value={filtros.tipo} onChange={(e) => setFiltros({ ...filtros, tipo: e.target.value })} className="sm:w-44">
                  <option value="">Todos</option>
                  <option value="ASSINATURA">Assinatura</option>
                  <option value="CREDITO_IA">Créditos de IA</option>
                  <option value="EQUIPE_IA">Plano da Equipe IA</option>
                </SelectNativo>
              </CampoDoFiltro>
              <CampoDoFiltro rotulo="Status">
                <SelectNativo value={filtros.status} onChange={(e) => setFiltros({ ...filtros, status: e.target.value })} className="sm:w-40">
                  <option value="">Todos</option>
                  {Object.keys(TOM_STATUS).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </SelectNativo>
              </CampoDoFiltro>
              <CampoDoFiltro rotulo="De">
                <Input type="date" value={filtros.de} onChange={(e) => setFiltros({ ...filtros, de: e.target.value })} className="sm:w-40" />
              </CampoDoFiltro>
              <CampoDoFiltro rotulo="Até">
                <Input type="date" value={filtros.ate} onChange={(e) => setFiltros({ ...filtros, ate: e.target.value })} className="sm:w-40" />
              </CampoDoFiltro>
            </BarraDeFiltros>
            {!pagamentos ? (
              <EstadoDaCarga falhou={falhou} aoTentarDeNovo={carregar} titulo="Não foi possível carregar os pagamentos." className="h-64" />
            ) : (
              <TabelaAdmin
                colunas={[{ titulo: "Data" }, { titulo: "Conta" }, { titulo: "Tipo" }, { titulo: "Status" }, { titulo: "Meio" }, { titulo: "Valor", alinhar: "direita" }, { titulo: "" }]}
                linhas={pagamentos.map((p) => [
                  formatDateBR(p.aprovadoEm ?? p.createdAt),
                  <Link key="c" href={`/admin/contas/${p.contaId}`} className="hover:underline">{p.loja ?? p.emailConta ?? p.contaId}</Link>,
                  p.tipo === "CREDITO_IA" ? "Créditos de IA" : p.tipo === "EQUIPE_IA" ? "Plano da Equipe IA" : "Assinatura",
                  <StatusPill key="s" tone={TOM_STATUS[p.status] ?? "neutral"}>{p.status}</StatusPill>,
                  p.metodo ?? "-",
                  formatBRL(p.valorCentavos),
                  p.tipo === "CREDITO_IA" && p.status === "approved" ? (
                    <Button key="e" size="sm" variant="ghost" className="text-destructive-text" onClick={() => setEstorno(p)}>Estornar</Button>
                  ) : (
                    ""
                  ),
                ])}
                vazio="Nenhum pagamento com esses filtros."
              />
            )}
          </PainelAdmin>
        </>
      ) : (
        <PainelAdmin titulo={`Assinaturas · ${Object.entries(porStatus).map(([s, n]) => `${s} ${n}`).join(" · ")}`}>
          {!assinaturas ? (
            <EstadoDaCarga falhou={falhou} aoTentarDeNovo={carregar} titulo="Não foi possível carregar as assinaturas." className="h-64" />
          ) : (
            <TabelaAdmin
              colunas={[{ titulo: "Conta" }, { titulo: "Status" }, { titulo: "Plano" }, { titulo: "Preço", alinhar: "direita" }, { titulo: "Próxima cobrança" }, { titulo: "Observação" }]}
              linhas={assinaturas.map((a) => [
                <Link key="c" href={`/admin/contas/${a.userId}`} className="hover:underline">{a.loja ?? a.email}{a.testeInterno ? " (interna)" : ""}</Link>,
                a.status,
                a.plan === "ANNUAL" ? "Anual" : a.plan === "MONTHLY" ? "Mensal" : "-",
                a.precoContratadoCentavos ? formatBRL(a.precoContratadoCentavos) : "-",
                a.status === "TRIALING" ? `fim do teste ${formatDateBR(a.trialEndsAt)}` : a.proximaCobrancaEm ? formatDateBR(a.proximaCobrancaEm) : a.currentPeriodEnd ? formatDateBR(a.currentPeriodEnd) : "-",
                [a.descontoAplicadoCentavos ? `desconto ${formatBRL(a.descontoAplicadoCentavos)}` : null, a.pausadaAte ? `pausada até ${formatDateBR(a.pausadaAte)}` : null].filter(Boolean).join(" · ") || "-",
              ])}
            />
          )}
        </PainelAdmin>
      )}

      <DialogoAcaoAdmin
        aberto={estorno !== null}
        aoFechar={() => setEstorno(null)}
        titulo="Estornar compra de créditos"
        descricao={estorno ? `Devolve ${formatBRL(estorno.valorCentavos)} pelo Mercado Pago e retira os créditos que sobraram desse pacote.` : undefined}
        perigoso
        rotuloConfirmar="Estornar"
        aoConfirmar={async (motivo) => {
          if (!estorno) return;
          const r = await chamarAdmin<{ perguntasRetiradas: number }>(`/api/admin/pagamentos/${estorno.id}/estorno`, "POST", { motivo });
          await carregar();
          return `Estornado. ${r.perguntasRetiradas} pergunta(s) retiradas.`;
        }}
      />
    </div>
  );
}
