"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import { CascaSolta } from "@/components/publico/CascaSolta";
import { Button } from "@/components/ui/button";

interface Pedido {
  cliente: string;
  destino: string;
  pessoa: string;
  escopos: Array<{ id: string; texto: string; vale: boolean }>;
}

const CAMPOS = ["client_id", "redirect_uri", "response_type", "code_challenge", "code_challenge_method", "scope", "state", "resource"] as const;

export function Consentimento() {
  const busca = useSearchParams();
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [decidindo, setDecidindo] = useState<"permitir" | "negar" | null>(null);

  const parametros = Object.fromEntries(CAMPOS.map((c) => [c, busca.get(c)]).filter(([, v]) => v !== null)) as Record<string, string>;
  const consulta = new URLSearchParams(parametros).toString();

  useEffect(() => {
    let ativo = true;
    fetch(`/api/mcp/oauth/autorizar?${consulta}`, { cache: "no-store" })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => ({}));
        if (!ativo) return;
        if (resposta.status === 402) return setErro("A assinatura do Skubo desta loja não está ativa. Regularize em Minha assinatura e conecte de novo.");
        if (!resposta.ok) return setErro(corpo.error ?? "Este pedido de conexão não é válido. Volte para a Claude e tente conectar de novo.");
        setPedido(corpo);
      })
      .catch(() => ativo && setErro("Não consegui abrir o pedido de conexão. Tente de novo."));
    return () => {
      ativo = false;
    };
  }, [consulta]);

  const decidir = async (decisao: "permitir" | "negar") => {
    setDecidindo(decisao);
    const resposta = await fetch("/api/mcp/oauth/autorizar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...parametros, decisao }) });
    const corpo = await resposta.json().catch(() => ({}));
    if (!resposta.ok || typeof corpo.redirect !== "string") {
      setDecidindo(null);
      return setErro(corpo.error ?? "Não consegui concluir. Volte para a Claude e tente de novo.");
    }
    window.location.assign(corpo.redirect);
  };

  return (
    <CascaSolta largura="max-w-[440px]">
      <div>
        <section aria-labelledby="titulo-consentimento" className="rounded-card border border-border/80 bg-card p-6 shadow-card">
          {erro ? (
            <>
              <h1 id="titulo-consentimento" className="font-display text-xl font-semibold text-foreground">
                Não deu para conectar
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{erro}</p>
            </>
          ) : !pedido ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> Conferindo o pedido de conexão
            </div>
          ) : (
            <>
              <h1 id="titulo-consentimento" className="text-balance font-display text-xl font-semibold leading-snug text-foreground">
                {pedido.cliente} quer acessar a sua loja no Skubo
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Você está como <span className="font-medium text-foreground">{pedido.pessoa}</span>. A volta é para {pedido.destino}.
              </p>
              <ul className="mt-5 space-y-3">
                {pedido.escopos.map((e) => (
                  <li key={e.id} className="flex gap-3 text-sm leading-relaxed">
                    <ShieldCheck aria-hidden className={e.vale ? "mt-0.5 h-5 w-5 shrink-0 text-primary" : "mt-0.5 h-5 w-5 shrink-0 text-muted-foreground"} />
                    <span className={e.vale ? "text-foreground" : "text-muted-foreground"}>
                      {e.texto}
                      {!e.vale && " Sua loja ainda não tem a Equipe IA, então esta parte fica desligada por enquanto."}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-5 rounded-card bg-muted/70 px-3 py-2 text-sm leading-relaxed text-foreground">
                {pedido.cliente} vê só o que o seu papel no Skubo vê, e nunca muda nada no Mercado Livre. Você desconecta quando quiser em Integrações.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                <Button type="button" size="lg" onClick={() => decidir("permitir")} disabled={decidindo !== null} className="flex-1">
                  {decidindo === "permitir" && <Loader2 aria-hidden className="animate-spin" />} Permitir
                </Button>
                <Button type="button" variant="outline" size="lg" onClick={() => decidir("negar")} disabled={decidindo !== null}>
                  {decidindo === "negar" && <Loader2 aria-hidden className="animate-spin" />} Agora não
                </Button>
              </div>
            </>
          )}
        </section>
      </div>
    </CascaSolta>
  );
}
