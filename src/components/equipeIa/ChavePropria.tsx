"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatBRL } from "@/lib/format";
import { MenuEquipe } from "./MenuEquipe";

interface Dados {
  disponivel: boolean;
  temChave: boolean;
  final: string | null;
  situacao: "PENDENTE" | "ATIVA" | "INVALIDA" | "SEM_SALDO" | null;
  testadaEm: string | null;
  limiteMensalDolares: number | null;
  oferta: { ativo: boolean; precoCentavos: number; contasMl: number };
  assinada: { status: string; periodoFim: string | null } | null;
}

const SITUACAO: Record<string, string> = {
  ATIVA: "Ativa: a Anthropic aceitou a chave.",
  INVALIDA: "Recusada pela Anthropic. Cole uma chave nova.",
  SEM_SALDO: "Sem saldo na Anthropic. Ponha saldo no Console e teste de novo.",
  PENDENTE: "Ainda não testada.",
};

const PASSOS: Array<[string, string]> = [
  ["Crie a conta no Console da Anthropic", "Em console.anthropic.com, com o e-mail da loja. A assinatura da Claude (o app de conversa) é outra coisa e não serve aqui."],
  ["Ponha saldo", "Em Billing, compre créditos. É desse saldo que sai o custo da equipe, direto para a Anthropic."],
  ["Defina um limite de gasto", "Em Limits, escolha quanto a conta pode gastar por mês. Abaixo você também escolhe um limite para a equipe."],
  ["Crie a chave de API", "Em API Keys, crie uma chave com o nome Skubo. Ela começa com sk-ant-api."],
  ["Cole e teste aqui", "A chave fica cifrada e nunca volta para a tela. Mostramos só os quatro últimos caracteres."],
];

export function ChavePropria() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [chave, setChave] = useState("");
  const [limite, setLimite] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const resposta = await fetch("/api/equipe-ia/chave-propria", { cache: "no-store" });
    const corpo = await resposta.json().catch(() => ({}));
    if (!resposta.ok) return setErro(corpo.error ?? "Não consegui abrir a chave própria.");
    setDados(corpo);
    setErro(null);
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const enviar = async (corpo: Record<string, unknown>, qual: string) => {
    setOcupado(qual);
    const resposta = await fetch("/api/equipe-ia/chave-propria", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    const lido = await resposta.json().catch(() => ({}));
    setOcupado(null);
    if (!resposta.ok) {
      toast.error(lido.error ?? "Não deu certo.");
      return null;
    }
    return lido;
  };

  const salvar = async () => {
    const lido = await enviar({ chave, limiteMensalDolares: limite ? Number(limite) : null }, "salvar");
    if (!lido) return;
    setChave("");
    toast.success("A Anthropic aceitou a chave.");
    carregar();
  };

  const assinar = async () => {
    const lido = await enviar({ acao: "assinar" }, "assinar");
    if (lido?.checkoutUrl) window.location.href = lido.checkoutUrl;
  };

  const apagar = async () => {
    if (!window.confirm("Apagar a chave? Com o plano de chave própria, a equipe para até você colar outra.")) return;
    const resposta = await fetch("/api/equipe-ia/chave-propria", { method: "DELETE" });
    if (!resposta.ok) return toast.error("Não consegui apagar.");
    toast.success("Chave apagada.");
    carregar();
  };

  if (erro && !dados) return <ErrorState title="Não abriu a chave própria" description={erro} onRetry={carregar} />;
  if (!dados) return <Skeleton className="h-96 w-full rounded-card" />;

  return (
    <div className="space-y-5">
      <MenuEquipe />
      <div className="max-w-[64ch]">
        <h1 className="font-display text-[28px] font-semibold leading-tight tracking-[-0.02em] text-foreground">Chave própria da Anthropic</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          A equipe usa a sua chave de API: o custo de IA sai do seu saldo na Anthropic e o trabalho não gasta crédito do Skubo.{" "}
          {dados.oferta.ativo ? `O plano custa ${formatBRL(dados.oferta.precoCentavos)} por mês, com todos os agentes e até ${dados.oferta.contasMl} contas do Mercado Livre.` : "O plano ainda não está à venda."}
        </p>
      </div>

      {!dados.disponivel ? (
        <p className="rounded-card border border-dashed border-border p-5 text-sm text-muted-foreground">A chave própria ainda não está disponível nesta instalação do Skubo.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <section aria-labelledby="titulo-passos" className="rounded-card border border-border/80 bg-card p-5 shadow-card">
            <h2 id="titulo-passos" className="font-display text-base font-semibold text-foreground">
              Passo a passo
            </h2>
            <ol className="mt-3 space-y-3 text-sm">
              {PASSOS.map(([titulo, texto], i) => (
                <li key={titulo} className="flex gap-3">
                  <span className="font-display font-bold text-primary">{i + 1}</span>
                  <span>
                    <span className="block font-medium text-foreground">{titulo}</span>
                    <span className="text-muted-foreground">{texto}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="titulo-chave" className="rounded-card border border-border/80 bg-card p-5 shadow-card">
            <h2 id="titulo-chave" className="font-display text-base font-semibold text-foreground">
              Sua chave
            </h2>
            {dados.temChave && (
              <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-sm text-foreground">
                Termina em <span className="font-mono">{dados.final}</span>. {SITUACAO[dados.situacao ?? "PENDENTE"]}
                {dados.limiteMensalDolares !== null && ` Limite da equipe: US$ ${dados.limiteMensalDolares.toLocaleString("pt-BR")} por mês.`}
              </p>
            )}
            <label className="mt-3 block text-sm">
              <span className="text-foreground">{dados.temChave ? "Trocar a chave" : "Chave de API"}</span>
              <input type="password" autoComplete="off" value={chave} onChange={(e) => setChave(e.target.value)} placeholder="sk-ant-api..." className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground" />
            </label>
            <label className="mt-3 block text-sm">
              <span className="text-foreground">Limite da equipe por mês, em dólar (opcional)</span>
              <input type="number" min={1} inputMode="decimal" value={limite} onChange={(e) => setLimite(e.target.value)} className="mt-1 h-11 w-40 rounded-lg border border-input bg-background px-3 text-sm text-foreground" />
            </label>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={salvar} disabled={chave.trim().length < 20 || ocupado !== null} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                {ocupado === "salvar" && <Loader2 className="h-4 w-4 animate-spin" />} Testar e salvar
              </button>
              {dados.temChave && (
                <button type="button" onClick={apagar} className="inline-flex min-h-[44px] items-center rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-muted">
                  Apagar a chave
                </button>
              )}
            </div>
            {dados.oferta.ativo && dados.situacao === "ATIVA" && !dados.assinada && (
              <button type="button" onClick={assinar} disabled={ocupado !== null} className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-primary/40 px-4 text-sm font-semibold text-primary disabled:opacity-50">
                {ocupado === "assinar" && <Loader2 className="h-4 w-4 animate-spin" />} Assinar o plano de chave própria
              </button>
            )}
            {dados.assinada && <p className="mt-4 text-sm text-muted-foreground">Plano de chave própria: {dados.assinada.status === "ATIVA" ? "ativo" : dados.assinada.status.toLowerCase()}.</p>}
            <p className="mt-4 text-xs text-muted-foreground">Se a chave for recusada ou ficar sem saldo, a equipe pausa e avisa você. Ela nunca usa a chave do Skubo no lugar da sua.</p>
          </section>
        </div>
      )}
    </div>
  );
}
