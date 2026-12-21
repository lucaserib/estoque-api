"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Building2,
  CreditCard,
  FileText,
  type LucideIcon,
  Package,
  Plug,
  RefreshCw,
  ShoppingCart,
  Sparkles,
  ThumbsUp,
  TrendingUp,
  Users,
  Wallet,
  Webhook,
} from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { ErrorState } from "@/components/ui/error-state";
import { PainelAdmin, TabelaAdmin } from "@/components/admin/ui";
import { formatBRL, formatBRLReais, formatNumberBR, formatPercent, formatRelativeTime } from "@/lib/format";
import { chartColor } from "@/lib/chart-colors";
import { cn } from "@/lib/utils";
import type { MetricasPlataforma, PontoSerie } from "@/modules/admin/metricas";
import type { MetricasComerciais } from "@/modules/admin/comercial";
import { PainelComercial } from "@/components/admin/PainelComercial";
import { TesteConexaoIa } from "@/components/admin/TesteConexaoIa";

function rotuloDia(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
}

function Linha({ icone: Icone, rotulo, valor, alerta }: { icone: LucideIcon; rotulo: string; valor: string; alerta?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-divider py-2.5 last:border-0">
      <span className="flex items-center gap-2 text-sm text-fg2">
        <Icone className="h-4 w-4 text-muted-foreground" />
        {rotulo}
      </span>
      <span className={cn("text-sm font-semibold tabular-nums", alerta ? "text-destructive-text" : "text-foreground")}>{valor}</span>
    </div>
  );
}

function GraficoArea({ dados, cor, formatar }: { dados: PontoSerie[]; cor: string; formatar: (v: number) => string }) {
  const id = `g-${cor.replace("#", "")}`;
  return (
    <div className="h-[220px]">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={dados} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={cor} stopOpacity={0.28} />
              <stop offset="100%" stopColor={cor} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="dia" tickFormatter={rotuloDia} tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" minTickGap={24} />
          <YAxis tickFormatter={(v) => formatar(Number(v))} tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" width={72} />
          <Tooltip
            labelFormatter={(v) => rotuloDia(String(v))}
            formatter={(v) => [formatar(Number(v)), ""]}
            contentStyle={{ borderRadius: 12, border: "1px solid hsl(var(--border))", background: "hsl(var(--card))" }}
          />
          <Area type="monotone" dataKey="valor" stroke={cor} strokeWidth={2} fill={`url(#${id})`} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function AdminVisaoGeralPage() {
  const [dados, setDados] = useState<(MetricasPlataforma & { comercial: MetricasComerciais }) | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [falhou, setFalhou] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setFalhou(false);
    try {
      const resposta = await fetch("/api/admin/metricas");
      if (resposta.ok) setDados(await resposta.json());
      else setFalhou(true);
    } catch {
      setFalhou(true);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Visão geral"
        subtitle={dados ? `Saúde do negócio Skubo em um lugar só. Atualizado ${formatRelativeTime(dados.geradoEm)}.` : "Saúde do negócio Skubo em um lugar só."}
        actions={
          <Button variant="outline" size="sm" onClick={carregar} disabled={carregando} className="gap-2">
            <RefreshCw className={cn("h-4 w-4", carregando && "animate-spin")} />
            Atualizar
          </Button>
        }
      />

      {!dados && falhou ? (
        <ErrorState title="Não foi possível carregar os números da plataforma." onRetry={carregar} />
      ) : !dados ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-[120px] rounded-card" />
          ))}
        </div>
      ) : (
        <>
          <PainelComercial comercial={dados.comercial} />
          <h2 className="pt-2 font-display text-base font-semibold text-foreground">Plataforma</h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-[1.3fr_1fr_1fr]">
            <StatCard
              highlight
              size="lg"
              className="col-span-2 lg:col-span-1"
              icon={TrendingUp}
              label="MRR estimado (preço contratado)"
              value={formatBRLReais(dados.assinaturas.mrr)}
              note={`${dados.assinaturas.mensais} mensais · ${dados.assinaturas.anuais} anuais · ${formatBRLReais(dados.ia.receitaMensal)} de créditos de IA`}
            />
            <StatCard
              icon={Building2}
              label="Lojas cadastradas"
              value={formatNumberBR(dados.contas.total)}
              note={`+${dados.contas.novas7d} em 7 dias · +${dados.contas.novas30d} em 30 dias`}
            />
            <StatCard
              icon={Activity}
              label="Lojas ativas (vendas em 30 dias)"
              value={formatNumberBR(dados.contas.ativas30d)}
              note={dados.contas.total > 0 ? `${formatPercent((dados.contas.ativas30d / dados.contas.total) * 100, 0)} da base` : undefined}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatCard icon={CreditCard} label="Assinaturas ativas" value={formatNumberBR(dados.assinaturas.ativas)} status="success"
              note={dados.assinaturas.conversao !== null ? `Conversão ${formatPercent(dados.assinaturas.conversao * 100, 0)}` : undefined} />
            <StatCard icon={Users} label="Em teste" value={formatNumberBR(dados.assinaturas.emTeste)}
              note={`${dados.assinaturas.testesVencendo7d} vencem em 7 dias`} status={dados.assinaturas.testesVencendo7d > 0 ? "warning" : "neutral"} />
            <StatCard icon={AlertTriangle} label="Inadimplentes" value={formatNumberBR(dados.assinaturas.inadimplentes)}
              status={dados.assinaturas.inadimplentes > 0 ? "destructive" : "neutral"} note={`${dados.assinaturas.canceladas} canceladas`} />
            <StatCard icon={Sparkles} label="Compraram perguntas (30 dias)" value={formatNumberBR(dados.ia.assinantes)}
              note={`${dados.ia.emTeste} em teste · ${dados.ia.liberadasManual} liberadas à mão`}
              href="/admin/contas?filtro=ia" />
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <PainelAdmin titulo="Volume vendido pelas lojas (GMV, 30 dias)" acao={<span className="text-sm font-semibold tabular-nums">{formatBRL(dados.operacao.gmv30d)}</span>}>
              <GraficoArea dados={dados.series.gmv} cor={chartColor(0)} formatar={(v) => formatBRL(v)} />
            </PainelAdmin>
            <PainelAdmin titulo="Novas lojas por dia (30 dias)" acao={<span className="text-sm font-semibold tabular-nums">{dados.contas.novas30d}</span>}>
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dados.series.cadastros} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis dataKey="dia" tickFormatter={rotuloDia} tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" minTickGap={24} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" width={32} />
                    <Tooltip labelFormatter={(v) => rotuloDia(String(v))} formatter={(v) => [String(v), "Lojas"]}
                      contentStyle={{ borderRadius: 12, border: "1px solid hsl(var(--border))", background: "hsl(var(--card))" }} />
                    <Bar dataKey="valor" fill={chartColor(1)} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </PainelAdmin>
          </div>

          <section className="space-y-4" aria-labelledby="titulo-bloco-ia">
            <div className="flex items-center justify-between gap-3">
              <h2 id="titulo-bloco-ia" className="flex items-center gap-2 font-display text-base font-semibold text-foreground">
                <Sparkles className="h-4 w-4 text-primary" /> Skubo IA
              </h2>
              <Button asChild variant="outline" size="sm">
                <Link href="/admin/ia/feedback">Ver respostas com 👎</Link>
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              <StatCard icon={Wallet} label="Receita de créditos de IA (mês)" value={formatBRLReais(dados.ia.receitaMensal)}
                note={`${dados.ia.assinantes} conta(s) compraram em 30 dias`} />
              <StatCard icon={Activity} label="Custo estimado da IA (mês)" value={formatBRL(dados.ia.custoMesCentavos)}
                note={dados.ia.custoSemPreco > 0 ? `${dados.ia.custoSemPreco} chamada(s) sem preço configurado` : "Pelos preços IA_PRECO_*"}
                status={dados.ia.custoSemPreco > 0 ? "warning" : "neutral"} />
              <StatCard icon={TrendingUp} label="Margem das perguntas (mês)" value={formatBRLReais(dados.ia.margemMensal)}
                status={dados.ia.margemMensal < 0 ? "destructive" : "success"} note="Receita − custo estimado" />
              <StatCard icon={Users} label="Teste da IA → compra"
                value={dados.ia.conversaoTeste !== null ? formatPercent(dados.ia.conversaoTeste * 100, 0) : "-"}
                note={`${dados.ia.testesIniciados} conta(s) com perguntas de teste`} />
            </div>
            <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
              <PainelAdmin titulo="Perguntas ao assistente por dia (30 dias)"
                acao={<span className="text-sm font-semibold tabular-nums">{formatNumberBR(dados.ia.mensagensPorDia.reduce((t, p) => t + p.valor, 0))}</span>}>
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dados.ia.mensagensPorDia} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                      <XAxis dataKey="dia" tickFormatter={rotuloDia} tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" minTickGap={24} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" width={32} />
                      <Tooltip labelFormatter={(v) => rotuloDia(String(v))} formatter={(v) => [String(v), "Perguntas"]}
                        contentStyle={{ borderRadius: 12, border: "1px solid hsl(var(--border))", background: "hsl(var(--card))" }} />
                      <Bar dataKey="valor" fill={chartColor(2)} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </PainelAdmin>
              <PainelAdmin titulo="Qualidade e operação">
                <Linha icone={ThumbsUp} rotulo="Respostas úteis (👍, 30 dias)"
                  valor={dados.ia.taxaPositiva !== null ? `${formatPercent(dados.ia.taxaPositiva * 100, 0)} de ${dados.ia.feedbacks30d}` : "Sem avaliações"} />
                <Linha icone={Activity} rotulo="Chamadas à IA (24h)" valor={formatNumberBR(dados.ia.chamadas24h)} />
                <Linha icone={AlertTriangle} rotulo="Erros do provedor (24h)" valor={formatNumberBR(dados.ia.errosProvedor24h)}
                  alerta={dados.ia.errosProvedor24h > 0} />
                <Linha icone={FileText} rotulo="Análises da Central (30 dias)" valor={formatNumberBR(dados.ia.analises30d)} />
                <Linha icone={Sparkles} rotulo="Pedidos de ativação aguardando" valor={formatNumberBR(dados.ia.pedidosPendentes)}
                  alerta={dados.ia.pedidosPendentes > 0} />
                <div className="pt-3">
                  <TesteConexaoIa />
                </div>
              </PainelAdmin>
            </div>
            <PainelAdmin titulo="Custo estimado por conta (mês)">
              <TabelaAdmin
                colunas={[{ titulo: "Conta" }, { titulo: "Chamadas", alinhar: "direita" }, { titulo: "Custo estimado", alinhar: "direita" }]}
                vazio="Nenhum uso de IA neste mês."
                linhas={dados.ia.custoPorConta.map((c) => [
                  <div key="c">
                    <p className="font-medium text-foreground">{c.nome || "Sem nome"}</p>
                    <p className="text-xs text-muted-foreground">{c.email}</p>
                  </div>,
                  formatNumberBR(c.chamadas),
                  <span key="v" className="font-medium">{formatBRL(c.custoCentavos)}</span>,
                ])}
              />
            </PainelAdmin>
          </section>

          <div className="grid gap-4 lg:grid-cols-3">
            <PainelAdmin titulo="Operação das lojas">
              <Linha icone={ShoppingCart} rotulo="Pedidos em 30 dias" valor={formatNumberBR(dados.operacao.pedidos30d)} />
              <Linha icone={Package} rotulo="Produtos ativos" valor={formatNumberBR(dados.operacao.produtosCadastrados)} />
              <Linha icone={TrendingUp} rotulo="Anúncios ativos" valor={formatNumberBR(dados.operacao.anunciosAtivos)} />
              <Linha icone={FileText} rotulo="Notas fiscais em 30 dias" valor={formatNumberBR(dados.operacao.notasFiscais30d)} />
              <Linha icone={Users} rotulo="Usuários (donos + equipe)" valor={`${formatNumberBR(dados.usuarios.total)} · ${dados.usuarios.membros} de equipe`} />
            </PainelAdmin>
            <PainelAdmin titulo="Integrações">
              <Linha icone={Plug} rotulo="Lojas com Mercado Livre" valor={formatNumberBR(dados.integracoes.contasComMl)} />
              <Linha icone={Plug} rotulo="Lojas com Bling" valor={formatNumberBR(dados.integracoes.contasComBling)} />
              <Linha icone={AlertTriangle} rotulo="Contas ML a reconectar" valor={formatNumberBR(dados.integracoes.mlInativas)} alerta={dados.integracoes.mlInativas > 0} />
              <Linha icone={AlertTriangle} rotulo="Contas Bling a reconectar" valor={formatNumberBR(dados.integracoes.blingInativas)} alerta={dados.integracoes.blingInativas > 0} />
            </PainelAdmin>
            <PainelAdmin titulo="Saúde técnica (24h)">
              <Linha icone={Webhook} rotulo="Webhooks do ML" valor={`${formatNumberBR(dados.saude.webhooksMl24h)} · ${dados.saude.webhooksMlComErro24h} com erro`} alerta={dados.saude.webhooksMlComErro24h > 0} />
              <Linha icone={Webhook} rotulo="Webhooks do Bling" valor={`${formatNumberBR(dados.saude.webhooksBling24h)} · ${dados.saude.webhooksBlingComErro24h} com erro`} alerta={dados.saude.webhooksBlingComErro24h > 0} />
              <Linha icone={RefreshCw} rotulo="Sincronizações na fila" valor={formatNumberBR(dados.saude.tarefasPendentes)} />
              <Linha icone={AlertTriangle} rotulo="Sincronizações com erro" valor={formatNumberBR(dados.saude.tarefasComErro)} alerta={dados.saude.tarefasComErro > 0} />
              <Linha icone={AlertTriangle} rotulo="Vendas sem detalhe do pagamento" valor={formatNumberBR(dados.saude.vendasComFalhaDetalhe)} alerta={dados.saude.vendasComFalhaDetalhe > 0} />
            </PainelAdmin>
          </div>

          <div className="flex justify-end">
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/contas">Ver todas as contas</Link>
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
