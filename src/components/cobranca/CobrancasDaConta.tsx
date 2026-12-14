"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatBRL, formatDateBR } from "@/lib/format";
import type { LinhasDaConta } from "@/modules/cobranca/minhaAssinatura";

const SITUACAO_DA_IMPLANTACAO: Record<string, string> = {
  NOVO: "Pedido recebido, a equipe Skubo vai falar com você",
  AGUARDANDO_PAGAMENTO: "Pagamento ainda não aprovado",
  PAGO: "Paga, a equipe Skubo vai marcar a primeira chamada",
  AGENDADO: "Primeira chamada marcada",
  EM_ANDAMENTO: "Em andamento",
  CONCLUIDO: "Concluída",
  CANCELADO: "Cancelada",
  ESTORNADO: "Estornada",
};

const SITUACAO_DA_EQUIPE: Record<string, string> = {
  ATIVA: "Ativa",
  INADIMPLENTE: "Pagamento recusado",
  CANCELADA: "Cancelada",
};

export function CobrancasDaConta() {
  const [dados, setDados] = useState<LinhasDaConta | null>(null);
  const [cancelando, setCancelando] = useState(false);

  const carregar = useCallback(async () => {
    const resposta = await fetch("/api/assinatura/linhas", { cache: "no-store" });
    if (!resposta.ok) return;
    setDados(await resposta.json());
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  if (!dados || (!dados.equipe && !dados.implantacao && dados.pagamentos.length === 0)) return null;

  const cancelarEquipe = async () => {
    if (!window.confirm("Cancelar o plano da Equipe IA? A equipe segue com os créditos do plano até o fim do período pago.")) return;
    setCancelando(true);
    const resposta = await fetch("/api/assinatura/linhas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ linha: "equipe", acao: "cancelar" }) });
    const corpo = await resposta.json().catch(() => ({}));
    setCancelando(false);
    if (!resposta.ok) return toast.error(corpo.error ?? "Não consegui cancelar agora.");
    toast.success(corpo.usaAte ? `Cancelado. A Equipe IA segue até ${formatDateBR(corpo.usaAte)}.` : "Cancelado.");
    carregar();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tudo o que você contrata</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5 text-sm">
        {dados.equipe && (
          <section aria-labelledby="linha-equipe" className="flex flex-wrap items-start justify-between gap-3 border-b border-divider pb-4">
            <div>
              <h3 id="linha-equipe" className="font-semibold text-foreground">
                Equipe IA, plano {dados.equipe.planoNome}
              </h3>
              <p className="text-muted-foreground">
                {formatBRL(dados.equipe.precoCentavos)} por mês. {SITUACAO_DA_EQUIPE[dados.equipe.situacao] ?? dados.equipe.situacao}
                {dados.equipe.proximaCobranca ? `, próxima cobrança em ${formatDateBR(dados.equipe.proximaCobranca)}` : ""}.
              </p>
              {dados.equipe.proximoPlanoNome && <p className="text-muted-foreground">No próximo ciclo passa para o {dados.equipe.proximoPlanoNome}.</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href="/equipe-ia/planos">Trocar de plano</Link>
              </Button>
              {dados.equipe.situacao !== "CANCELADA" && (
                <Button variant="outline" size="sm" onClick={cancelarEquipe} disabled={cancelando}>
                  {cancelando ? <Loader2 className="h-4 w-4 animate-spin" /> : "Cancelar a Equipe IA"}
                </Button>
              )}
            </div>
          </section>
        )}

        {dados.implantacao && (
          <section aria-labelledby="linha-implantacao" className="border-b border-divider pb-4">
            <h3 id="linha-implantacao" className="font-semibold text-foreground">
              Implantação da Equipe IA
            </h3>
            <p className="text-muted-foreground">
              {SITUACAO_DA_IMPLANTACAO[dados.implantacao.situacao] ?? dados.implantacao.situacao}
              {dados.implantacao.valorCentavos ? `. ${formatBRL(dados.implantacao.valorCentavos)}, uma vez` : ""}
              {dados.implantacao.pagoEm ? `, paga em ${formatDateBR(dados.implantacao.pagoEm)}` : ""}.
            </p>
          </section>
        )}

        {dados.formaDePagamento && (
          <p className="text-muted-foreground">
            Forma de pagamento: <span className="font-medium text-foreground">{dados.formaDePagamento}</span>. Para trocar o cartão, entre na sua conta do Mercado Pago.
          </p>
        )}

        {dados.pagamentos.length > 0 && (
          <section aria-labelledby="historico-pagamentos">
            <h3 id="historico-pagamentos" className="mb-2 font-semibold text-foreground">
              Histórico de pagamentos
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-left">
                <thead className="text-xs text-muted-foreground">
                  <tr>
                    <th className="py-1.5 pr-3 font-medium">Data</th>
                    <th className="py-1.5 pr-3 font-medium">O quê</th>
                    <th className="py-1.5 pr-3 text-right font-medium">Valor</th>
                    <th className="py-1.5 pr-3 font-medium">Situação</th>
                    <th className="py-1.5 font-medium">Nota fiscal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {dados.pagamentos.map((p) => (
                    <tr key={p.id}>
                      <td className="py-1.5 pr-3 tabular-nums">{formatDateBR(p.em)}</td>
                      <td className="py-1.5 pr-3">{p.linha}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{formatBRL(p.valorCentavos)}</td>
                      <td className="py-1.5 pr-3">{p.situacao}</td>
                      <td className="py-1.5">
                        {p.notaUrl ? (
                          <a href={p.notaUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                            Ver nota
                          </a>
                        ) : (
                          "-"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </CardContent>
    </Card>
  );
}
