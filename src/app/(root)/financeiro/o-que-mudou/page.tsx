"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatBRL } from "@/lib/format";
import { useAcessoFinanceiro } from "../components/useAcessoFinanceiro";

interface Valores {
  faturamento: number;
  faturamentoComFrete: number;
  frete: number;
  imposto: number;
  custo: number;
  margem: number;
  lucro: number;
}

interface MesComparado {
  competencia: string;
  antes: Valores;
  depois: Valores | null;
}

const CORRECOES: Array<{ titulo: string; texto: string }> = [
  {
    titulo: "Frete",
    texto:
      "Antes, em algumas vendas o frete que o comprador pagou entrava como se fosse custo seu. Agora o frete de cada venda vem dos custos do envio no Mercado Livre e é separado em três partes: o que o comprador pagou, o que você pagou e o que o Mercado Livre subsidiou. Só a sua parte entra como custo.",
  },
  {
    titulo: "Cobranças do Mercado Livre",
    texto:
      "Cobranças que o Mercado Livre tira da venda e que não eram tarifa nem frete ficavam de fora da conta. Agora toda cobrança paga por você entra na margem como outras tarifas, e as novas aparecem na Conferência para você ver.",
  },
  {
    titulo: "Imposto",
    texto:
      "O imposto usa a alíquota do mês em que cada venda foi feita, que você lança em Financeiro, Impostos. Se a nota fiscal leva o frete pago pelo comprador, o imposto também incide sobre esse frete, como no DAS.",
  },
  {
    titulo: "Faturamento com frete",
    texto: "Passou a ser o total da nota: produtos mais o frete pago pelo comprador. O frete que você paga não entra mais nesse número.",
  },
  {
    titulo: "Custo",
    texto:
      "O custo de compra passou a incluir o frete, o IPI, a substituição tributária, o seguro e as outras despesas da nota, menos o desconto. Kit soma cada componente vezes a quantidade.",
  },
];

function rotuloMes(competencia: string): string {
  const [ano, mes] = competencia.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, 15)).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
}

function Celula({ antes, depois }: { antes: number; depois: number | null }) {
  if (depois == null) return <span className="tabular-nums text-muted-foreground">{formatBRL(antes)}</span>;
  const mudou = depois !== antes;
  return (
    <span className="inline-flex flex-col items-end tabular-nums">
      <span className={mudou ? "font-medium text-foreground" : "text-muted-foreground"}>{formatBRL(depois)}</span>
      {mudou && <span className="text-xs text-muted-foreground line-through">{formatBRL(antes)}</span>}
    </span>
  );
}

export default function OQueMudouPage() {
  const { carregando, podeVerFinanceiro } = useAcessoFinanceiro();
  const [meses, setMeses] = useState<MesComparado[] | null>(null);

  useEffect(() => {
    if (!podeVerFinanceiro) return;
    fetch("/api/financeiro/recalculo", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { meses: [] }))
      .then((corpo) => setMeses(corpo.meses))
      .catch(() => setMeses([]));
  }, [podeVerFinanceiro]);

  if (carregando || !podeVerFinanceiro) return <Skeleton className="h-[200px] rounded-md" />;

  const comDepois = (meses ?? []).filter((m) => m.depois);

  return (
    <div className="mx-auto w-full max-w-[1100px] space-y-6">
      <PageHeader
        eyebrow="Financeiro"
        title="O que mudou nos números"
        subtitle="Recalculamos frete, custo e imposto com os dados do Mercado Livre. Abaixo, cada correção e quanto ela mexeu em cada mês."
      />

      <SectionCard title="As correções">
        <div className="grid gap-4 sm:grid-cols-2">
          {CORRECOES.map((c) => (
            <div key={c.titulo} className="rounded-xl border border-border/70 p-4">
              <p className="text-sm font-semibold text-foreground">{c.titulo}</p>
              <p className="mt-1 text-sm text-muted-foreground">{c.texto}</p>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard
        title="Mês a mês"
        description={comDepois.length === 0 ? "Os números novos aparecem aqui quando o reprocessamento terminar." : "Em destaque o número novo; riscado, o de antes."}
      >
        {meses === null ? (
          <Skeleton className="h-40 rounded-md" />
        ) : meses.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Esta conta não passou pelo recálculo. Os números do <Link href="/financeiro" className="text-primary hover:underline">Financeiro</Link> já usam as regras novas.
          </p>
        ) : (
          <div className="-mx-4 overflow-x-auto px-4">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="py-2 text-left font-medium">Mês</th>
                  <th className="py-2 text-right font-medium">Faturamento com frete</th>
                  <th className="py-2 text-right font-medium">Frete</th>
                  <th className="py-2 text-right font-medium">Imposto</th>
                  <th className="py-2 text-right font-medium">Custo</th>
                  <th className="py-2 text-right font-medium">Margem</th>
                  <th className="py-2 text-right font-medium">Lucro</th>
                </tr>
              </thead>
              <tbody>
                {meses.map((m) => (
                  <tr key={m.competencia} className="border-b border-divider align-top last:border-0">
                    <td className="py-2 capitalize text-foreground">{rotuloMes(m.competencia)}</td>
                    <td className="py-2 text-right"><Celula antes={m.antes.faturamentoComFrete} depois={m.depois?.faturamentoComFrete ?? null} /></td>
                    <td className="py-2 text-right"><Celula antes={m.antes.frete} depois={m.depois?.frete ?? null} /></td>
                    <td className="py-2 text-right"><Celula antes={m.antes.imposto} depois={m.depois?.imposto ?? null} /></td>
                    <td className="py-2 text-right"><Celula antes={m.antes.custo} depois={m.depois?.custo ?? null} /></td>
                    <td className="py-2 text-right"><Celula antes={m.antes.margem} depois={m.depois?.margem ?? null} /></td>
                    <td className="py-2 text-right"><Celula antes={m.antes.lucro} depois={m.depois?.lucro ?? null} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
