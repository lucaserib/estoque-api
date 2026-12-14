"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PacotesIa } from "@/components/ia/PacotesIa";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EquipeDoPlano } from "./EquipeDoPlano";
import { MenuEquipe } from "./MenuEquipe";

interface PlanoPublico {
  id: string;
  nome: string;
  descricao: string;
  precoCentavos: number;
  creditosMes: number;
  contasMl: number;
  beneficios: string[];
  incluido: boolean;
  equipe: Array<{ id: string; nome: string; papel: string; cor: string }>;
}

interface DadosPlanos {
  planos: PlanoPublico[];
  gastoPorTrabalho: Record<string, number>;
  teste: { dias: number; creditos: number };
  implantacao: { precoCentavos: number; descricao: string; ativo: boolean };
  chavePropriaAVenda: boolean;
  textos: { titulo: string; subtitulo: string };
  pacotes: Array<{ id: string; nome: string; perguntas: number; precoCentavos: number; destaque: boolean }>;
  validadePacoteDias: number;
  atual: { planoId: string; nome: string; origem: string; creditosDoCiclo: number; renovaEm: string; testeAte: string | null };
  assinatura: { plano: string; status: string; periodoFim: string | null; planoProximoCiclo: string | null; canceladaEm: string | null } | null;
  saldo: number;
  implantacaoPedida: { situacao: string; em: string } | null;
  podeAssinar: boolean;
  emailVerificado: boolean;
}

const SITUACAO_EM_ANDAMENTO = new Set(["NOVO", "PAGO", "AGENDADO", "EM_ANDAMENTO", "CONCLUIDO"]);

const ROTULOS_DE_GASTO: Array<[string, string]> = [
  ["resposta", "Resposta de pergunta ou pós-venda"],
  ["explicacao", "Explicação curta de uma proposta"],
  ["ordem", "Conversa ou pedido ao Kubo, por texto ou áudio"],
  ["resumo", "Resumo diário e contas feitas por código"],
];

function data(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" }) : "-";
}

function numero(n: number): string {
  return n.toLocaleString("pt-BR");
}

function FormularioImplantacao({ aoEnviar }: { aoEnviar: () => void }) {
  const [contato, setContato] = useState("");
  const [horario, setHorario] = useState("");
  const [observacao, setObservacao] = useState("");
  const [enviando, setEnviando] = useState(false);
  return (
    <form
      className="mt-3 space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setEnviando(true);
        const resposta = await fetch("/api/equipe-ia/implantacao", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contato, melhorHorario: horario || null, observacao: observacao || null }) });
        const corpo = await resposta.json().catch(() => ({}));
        setEnviando(false);
        if (!resposta.ok) return toast.error(corpo.error ?? "Não consegui registrar o pedido.");
        if (corpo.tipo === "CHECKOUT" && corpo.checkoutUrl) {
          window.location.href = corpo.checkoutUrl;
          return;
        }
        toast.success("Pedido recebido. A equipe Skubo vai falar com você para marcar a primeira chamada.");
        aoEnviar();
      }}
    >
      <label className="block text-sm">
        <span className="text-foreground">Telefone ou e-mail para falarmos com você</span>
        <input required value={contato} onChange={(e) => setContato(e.target.value.slice(0, 120))} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground" />
      </label>
      <label className="block text-sm">
        <span className="text-foreground">Melhor horário (opcional)</span>
        <input value={horario} onChange={(e) => setHorario(e.target.value.slice(0, 120))} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground" />
      </label>
      <label className="block text-sm">
        <span className="text-foreground">Algo que devemos saber (opcional)</span>
        <textarea value={observacao} onChange={(e) => setObservacao(e.target.value.slice(0, 600))} rows={2} className="mt-1 w-full rounded-lg border border-input bg-background p-3 text-sm text-foreground" />
      </label>
      <button type="submit" disabled={enviando || contato.trim().length < 5} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
        {enviando && <Loader2 className="h-4 w-4 animate-spin" />} Continuar para o pagamento
      </button>
    </form>
  );
}

export function Planos() {
  const busca = useSearchParams();
  const [dados, setDados] = useState<DadosPlanos | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [formImplantacao, setFormImplantacao] = useState(false);

  const carregar = useCallback(async () => {
    const resposta = await fetch("/api/equipe-ia/planos", { cache: "no-store" });
    const corpo = await resposta.json().catch(() => ({}));
    if (!resposta.ok) return setErro(corpo.error ?? "Não consegui abrir os planos.");
    setDados(corpo);
    setErro(null);
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useEffect(() => {
    if (busca.get("assinatura") === "ok") toast.success("Recebemos o pedido. Os créditos do plano entram assim que o Mercado Pago aprovar o pagamento.");
    if (busca.get("implantacao") === "ok") toast.success("Recebemos o pedido. Assim que o Mercado Pago aprovar o pagamento, a equipe Skubo fala com você para marcar a primeira chamada.");
  }, [busca]);

  const escolher = async (plano: PlanoPublico) => {
    setOcupado(plano.id);
    const resposta = await fetch("/api/equipe-ia/planos/assinar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plano: plano.id }) });
    const corpo = await resposta.json().catch(() => ({}));
    setOcupado(null);
    if (!resposta.ok) return toast.error(corpo.error ?? "Não consegui abrir a assinatura.");
    if (corpo.tipo === "CHECKOUT") {
      window.location.href = corpo.checkoutUrl;
      return;
    }
    toast.success(corpo.tipo === "SUBIU" ? `Plano trocado agora. Entraram ${numero(corpo.creditosExtras)} créditos para o resto do mês.` : `A troca vale a partir de ${data(corpo.aPartirDe)}.`);
    carregar();
  };

  const cancelar = async () => {
    setOcupado("cancelar");
    const resposta = await fetch("/api/equipe-ia/planos/cancelar", { method: "POST" });
    const corpo = await resposta.json().catch(() => ({}));
    setOcupado(null);
    if (!resposta.ok) return toast.error(corpo.error ?? "Não consegui cancelar.");
    toast.success(`Cancelado. A equipe segue com os créditos do plano até ${data(corpo.usaAte)}.`);
    carregar();
  };

  if (erro && !dados) return <ErrorState title="Não abriram os planos" description={erro} onRetry={carregar} />;
  if (!dados) return <Skeleton className="h-96 w-full rounded-card" />;

  const pagos = dados.planos.filter((p) => !p.incluido);
  const incluido = dados.planos.find((p) => p.incluido);
  const assinaturaVigente = dados.assinatura && dados.atual.origem === "ASSINATURA";

  return (
    <div className="space-y-6">
      <MenuEquipe />
      <div>
        <h1 className="font-display text-[28px] font-semibold leading-tight tracking-[-0.02em] text-foreground">{dados.textos.titulo}</h1>
        <p className="mt-1 max-w-[70ch] text-sm text-muted-foreground">{dados.textos.subtitulo}</p>
      </div>

      <section aria-label="Seu plano agora" className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border/80 bg-card p-4 shadow-card">
        <div className="text-sm">
          <p className="font-semibold text-foreground">
            Agora: {dados.atual.nome}
            {dados.atual.testeAte && ` até ${data(dados.atual.testeAte)}`}
          </p>
          <p className="text-muted-foreground">
            Saldo de {numero(dados.saldo)} créditos.{" "}
            {assinaturaVigente
              ? dados.assinatura!.canceladaEm
                ? `Cancelado: vale até ${data(dados.assinatura!.periodoFim)}.`
                : `Renova em ${data(dados.assinatura!.periodoFim)}.${dados.assinatura!.planoProximoCiclo ? ` No próximo ciclo passa para ${dados.planos.find((p) => p.id === dados.assinatura!.planoProximoCiclo)?.nome}.` : ""}`
              : incluido
                ? `${incluido.nome}: ${numero(incluido.creditosMes)} créditos por mês incluídos no Skubo.`
                : ""}
          </p>
        </div>
        {assinaturaVigente && !dados.assinatura!.canceladaEm && dados.podeAssinar && (
          <button type="button" onClick={cancelar} disabled={ocupado === "cancelar"} className="min-h-[44px] rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-muted">
            Cancelar plano
          </button>
        )}
      </section>

      <section aria-label="Planos" className="grid gap-4 md:grid-cols-3">
        {pagos.map((plano, i) => {
          const atual = assinaturaVigente && dados.assinatura!.plano === plano.id && !dados.assinatura!.canceladaEm;
          const destaque = i === 1;
          return (
            <article key={plano.id} className={cn("flex flex-col rounded-card border bg-card p-5 shadow-card", destaque ? "border-primary" : "border-border/80")}>
              <h2 className="font-display text-lg font-semibold text-foreground">{plano.nome}</h2>
              <p className="text-sm text-muted-foreground">{plano.descricao}</p>
              <p className="mt-4 font-display text-3xl font-semibold text-foreground">{formatBRL(plano.precoCentavos)}</p>
              <p className="text-xs text-muted-foreground">por mês, além do Skubo</p>
              <p className="mt-3 text-sm font-semibold text-foreground">{numero(plano.creditosMes)} créditos por mês</p>
              <EquipeDoPlano plano={plano} anterior={i > 0 ? pagos[i - 1] : null} />
              <ul className="mt-3 flex-1 space-y-1.5 text-sm text-foreground">
                {plano.beneficios.map((b) => (
                  <li key={b} className="flex gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-success-text" aria-hidden /> {b}
                  </li>
                ))}
              </ul>
              {atual ? (
                <p className="mt-4 rounded-lg bg-primary/10 px-3 py-2.5 text-center text-sm font-semibold text-primary">Seu plano</p>
              ) : dados.podeAssinar ? (
                <button
                  type="button"
                  onClick={() => escolher(plano)}
                  disabled={Boolean(ocupado) || !dados.emailVerificado}
                  className={cn("mt-4 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold disabled:opacity-50", destaque ? "bg-primary text-primary-foreground" : "border border-primary/40 text-primary")}
                >
                  {ocupado === plano.id && <Loader2 className="h-4 w-4 animate-spin" />} Escolher {plano.nome}
                </button>
              ) : (
                <p className="mt-4 text-xs text-muted-foreground">Só o administrador da loja contrata.</p>
              )}
            </article>
          );
        })}
      </section>
      {!dados.emailVerificado && dados.podeAssinar && <p className="text-xs text-warning-text">Confirme seu e-mail (aviso no topo da tela) para contratar.</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="titulo-gasto" className="rounded-card border border-border/80 bg-card p-5 shadow-card">
          <h2 id="titulo-gasto" className="font-display text-base font-semibold text-foreground">Quanto cada trabalho gasta</h2>
          <ul className="mt-3 divide-y divide-divider text-sm">
            {ROTULOS_DE_GASTO.map(([chave, rotulo]) => (
              <li key={chave} className="flex justify-between gap-3 py-2">
                <span className="text-foreground">{rotulo}</span>
                <span className="shrink-0 font-semibold tabular-nums text-foreground">
                  {dados.gastoPorTrabalho[chave] ?? 0} {(dados.gastoPorTrabalho[chave] ?? 0) === 1 ? "crédito" : "créditos"}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">
            Créditos do plano vencem no fim do ciclo. Créditos comprados valem {dados.validadePacoteDias} dias. Gasta primeiro o que vence antes. Quando acabam, a equipe avisa e para: nada é cobrado a mais.
          </p>
        </section>

        <section aria-labelledby="titulo-pacotes" className="rounded-card border border-border/80 bg-card p-5 shadow-card">
          <h2 id="titulo-pacotes" className="font-display text-base font-semibold text-foreground">Pacotes avulsos</h2>
          <p className="mb-3 text-sm text-muted-foreground">Para um mês mais cheio. Valem para a Equipe IA e para o Skubo IA.</p>
          <PacotesIa pacotes={dados.pacotes} emailVerificado={dados.emailVerificado} />
        </section>
      </div>

      {dados.chavePropriaAVenda && (
      <p className="text-sm text-muted-foreground">
        Já tem conta na Anthropic? Com a <Link href="/equipe-ia/chave-propria" className="font-medium text-primary hover:underline">chave própria</Link>, o custo de IA sai do seu saldo e o trabalho não gasta crédito.
      </p>
      )}

      {dados.implantacao.ativo && (
        <section aria-labelledby="titulo-implantacao" className="rounded-card border border-border/80 bg-card p-5 shadow-card">
          <h2 id="titulo-implantacao" className="font-display text-base font-semibold text-foreground">Implantação com a nossa equipe</h2>
          <p className="text-sm text-muted-foreground">
            {formatBRL(dados.implantacao.precoCentavos)}, uma vez, pelo Mercado Pago. {dados.implantacao.descricao}
          </p>
          {dados.implantacaoPedida && SITUACAO_EM_ANDAMENTO.has(dados.implantacaoPedida.situacao) ? (
            <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm text-foreground">
              {dados.implantacaoPedida.situacao === "CONCLUIDO" ? "Implantação concluída." : `Pedido de ${data(dados.implantacaoPedida.em)}. A equipe Skubo vai falar com você para marcar a primeira chamada.`}
            </p>
          ) : formImplantacao ? (
            <FormularioImplantacao aoEnviar={() => { setFormImplantacao(false); carregar(); }} />
          ) : dados.podeAssinar ? (
            <>
              {dados.implantacaoPedida?.situacao === "AGUARDANDO_PAGAMENTO" && <p className="mt-3 text-sm text-muted-foreground">O pagamento do pedido de {data(dados.implantacaoPedida.em)} ainda não foi aprovado.</p>}
              <button type="button" onClick={() => setFormImplantacao(true)} className="mt-3 min-h-[44px] rounded-lg border border-primary/40 px-4 text-sm font-semibold text-primary">
                Contratar a implantação
              </button>
            </>
          ) : (
            <p className="mt-3 text-xs text-muted-foreground">Só o administrador da loja contrata.</p>
          )}
        </section>
      )}
    </div>
  );
}
