"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Circle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { EstadoDaSala } from "@/modules/equipeIa/sala";
import { avisarQueASalaMudou } from "./useSala";

export const MOTIVOS_DE_RECUSA = ["Informação errada", "Não é o tom da loja", "Prefiro responder eu", "Outro motivo"];

export function haQuanto(iso: string, agora: number = Date.now()): string {
  const minutos = Math.round((agora - new Date(iso).getTime()) / 60_000);
  if (minutos < 1) return "agora";
  if (minutos < 60) return `há ${minutos} min`;
  const horas = Math.round(minutos / 60);
  if (horas < 24) return `há ${horas} h`;
  return `há ${Math.round(horas / 24)} d`;
}

export function formatarMinutos(minutos: number): string {
  if (minutos < 60) return `${Math.round(minutos)} min`;
  const h = Math.floor(minutos / 60);
  const m = Math.round(minutos % 60);
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

export function QuadradoDoAgente({ cor, className }: { cor: string; className?: string }) {
  return <span aria-hidden className={cn("inline-block h-3.5 w-3.5 shrink-0 rounded-[4px]", className)} style={{ background: cor }} />;
}

async function decidir(url: string, corpo: unknown): Promise<{ ok: boolean; mensagem: string }> {
  const resposta = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const dados = await resposta.json().catch(() => ({}));
  return { ok: resposta.ok, mensagem: dados.mensagem ?? dados.error ?? (resposta.ok ? "Feito." : "Não deu certo.") };
}

export async function aprovarProposta(id: string, corpo: Record<string, unknown> = {}) {
  const resultado = await decidir(`/api/equipe-ia/propostas/${id}/aprovar`, corpo);
  if (resultado.ok) toast.success(resultado.mensagem);
  else toast.error(resultado.mensagem);
  avisarQueASalaMudou();
  return resultado.ok;
}

export async function recusarProposta(id: string, motivo: string, sucesso = "Recusada. A equipe anotou o motivo.") {
  const resultado = await decidir(`/api/equipe-ia/propostas/${id}/recusar`, { motivo });
  if (resultado.ok) toast.success(sucesso);
  else toast.error(resultado.mensagem);
  avisarQueASalaMudou();
  return resultado.ok;
}

export function EsperandoVoce({ estado }: { estado: EstadoDaSala }) {
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [recusando, setRecusando] = useState<string | null>(null);
  const cores = Object.fromEntries(estado.agentes.map((a) => [a.id, a.cor]));
  return (
    <section aria-labelledby="titulo-esperando" className="rounded-card border border-border/80 bg-card p-4 shadow-card">
      <div className="flex items-center justify-between gap-2 border-b border-divider pb-3">
        <h2 id="titulo-esperando" className="font-display text-base font-semibold text-foreground">
          Esperando você {estado.totalEsperando > 0 && <span className="ml-1 text-sm font-normal text-muted-foreground">({estado.totalEsperando})</span>}
        </h2>
        <Link href="/equipe-ia/aprovacoes" className="inline-flex min-h-[32px] items-center text-sm font-medium text-primary underline-offset-4 hover:underline">
          Ver todas
        </Link>
      </div>
      {estado.esperando.length === 0 ? (
        <p className="pt-3 text-sm text-muted-foreground">Nada parado. A equipe segue dentro dos limites que você definiu.</p>
      ) : (
        <ul className="divide-y divide-divider">
          {estado.esperando.map((proposta) => (
            <li key={proposta.id} className="py-3">
              <p className="flex items-start gap-2 text-sm font-semibold text-foreground">
                <QuadradoDoAgente cor={cores[proposta.agente] ?? "#8B85A8"} className="mt-0.5" />
                <span className="min-w-0">{proposta.titulo}</span>
              </p>
              <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">
                {proposta.tipoAcao === "PEDIDO_PARA_PESSOA"
                  ? `Pedido da ${proposta.agenteNome}: ${proposta.motivo}`
                  : proposta.texto
                    ? `${proposta.agenteNome}: ${proposta.texto}`
                    : `${proposta.agenteNome}: ${proposta.risco ?? "Ficou para você responder."}`}
              </p>
              {recusando === proposta.id ? (
                <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Motivo da recusa">
                  {MOTIVOS_DE_RECUSA.map((motivo) => (
                    <button
                      key={motivo}
                      type="button"
                      disabled={ocupado === proposta.id}
                      onClick={async () => {
                        setOcupado(proposta.id);
                        await recusarProposta(proposta.id, motivo);
                        setOcupado(null);
                        setRecusando(null);
                      }}
                      className="min-h-[36px] rounded-full border border-border px-3 text-xs hover:bg-muted"
                    >
                      {motivo}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  {proposta.texto && proposta.podeAprovar ? (
                    <button
                      type="button"
                      disabled={ocupado === proposta.id}
                      onClick={async () => {
                        setOcupado(proposta.id);
                        await aprovarProposta(proposta.id);
                        setOcupado(null);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                    >
                      {ocupado === proposta.id && <Loader2 className="h-4 w-4 animate-spin" />} Aprovar
                    </button>
                  ) : (
                    <Link href={`/equipe-ia/aprovacoes?proposta=${proposta.id}`} className="inline-flex min-h-[40px] items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">
                      {proposta.tipoAcao === "PEDIDO_PARA_PESSOA" ? "Ver pedido" : proposta.texto ? "Ver" : "Responder"}
                    </Link>
                  )}
                  {proposta.podeAprovar && proposta.tipoAcao !== "PEDIDO_PARA_PESSOA" && (
                    <button type="button" onClick={() => setRecusando(proposta.id)} className="min-h-[40px] rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-muted">
                      Recusar
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function AcontecendoAgora({ estado }: { estado: EstadoDaSala }) {
  const nomes = Object.fromEntries(estado.agentes.map((a) => [a.id, a]));
  const eventos = [...estado.eventos].reverse().slice(0, 6);
  return (
    <section aria-labelledby="titulo-acontecendo" className="rounded-card border border-border/80 bg-card p-4 shadow-card">
      <h2 id="titulo-acontecendo" className="font-display text-base font-semibold text-foreground">
        Acontecendo agora
      </h2>
      {eventos.length === 0 ? (
        <p className="pt-3 text-sm text-muted-foreground">Ainda não aconteceu nada hoje. Quando chegar uma pergunta, você vê aqui.</p>
      ) : (
        <ul className="mt-3 space-y-3" aria-live="polite">
          {eventos.map((evento) => (
            <li key={evento.seq} className="flex gap-2.5 text-sm">
              <QuadradoDoAgente cor={nomes[evento.agente]?.cor ?? "#8B85A8"} className="mt-1" />
              <div className="min-w-0">
                <p className="text-foreground">
                  <span className="font-semibold">{nomes[evento.agente]?.nome ?? evento.agente}</span>{" "}
                  {evento.propostaId ? (
                    <Link href={`/equipe-ia/aprovacoes?proposta=${evento.propostaId}`} className="underline-offset-4 hover:text-primary hover:underline">
                      {evento.texto}
                    </Link>
                  ) : (
                    evento.texto
                  )}
                </p>
                <p className="text-xs text-muted-foreground">{haQuanto(evento.em)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type Demonstracao =
  | { tipo: "ABERTA" | "SEM_PERGUNTA"; mensagem: string }
  | { tipo: "DEMONSTRACAO"; pergunta: string; respostaDaLoja: string; respostaDaNina: string; precisaPessoa: boolean; motivo: string | null };

export function PrimeiraVisita({ estado }: { estado: EstadoDaSala }) {
  const [aceito, setAceito] = useState(false);
  const [ligando, setLigando] = useState(false);
  const [demo, setDemo] = useState<Demonstracao | null>(null);
  const [carregandoDemo, setCarregandoDemo] = useState(false);
  const passos = estado.primeiraVisita;
  const passo = (feito: boolean, titulo: string, corpo: React.ReactNode, ativo: boolean) => (
    <li className={cn("rounded-xl border p-3", ativo ? "border-primary/40 bg-primary/[0.04]" : "border-border")}>
      <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
        {feito ? <Check className="h-4 w-4 text-success-text" aria-hidden /> : <Circle className="h-4 w-4 text-muted-foreground" aria-hidden />}
        {titulo}
        <span className="sr-only">{feito ? "(feito)" : "(falta)"}</span>
      </p>
      {ativo && !feito && <div className="mt-2 text-sm text-muted-foreground">{corpo}</div>}
    </li>
  );
  return (
    <section aria-labelledby="titulo-primeira" className="rounded-card border border-primary/30 bg-card p-4 shadow-card">
      <h2 id="titulo-primeira" className="font-display text-base font-semibold text-foreground">
        Comece em três passos
      </h2>
      <ol className="mt-3 space-y-2">
        {passo(passos.mlConectado, "Conectar o Mercado Livre", <Link href="/mercado-livre" className="font-medium text-primary underline-offset-4 hover:underline">Conectar a conta</Link>, !passos.mlConectado)}
        {passo(
          passos.ninaLigada,
          "Ligar a Nina no nível Sugere",
          estado.podeConfigurar ? (
            <div className="space-y-2">
              <p>Ela deixa cada resposta pronta e espera o seu ok. Você ganha 60 créditos de teste por 7 dias.</p>
              <label className="flex items-start gap-2 text-foreground">
                <input type="checkbox" className="mt-1 h-4 w-4" checked={aceito} onChange={(e) => setAceito(e.target.checked)} />
                <span>
                  Li e aceito os <Link href="/termos" className="text-primary underline-offset-4 hover:underline">termos da Equipe IA</Link>.
                </span>
              </label>
              <button
                type="button"
                disabled={!aceito || ligando}
                onClick={async () => {
                  setLigando(true);
                  const resposta = await fetch("/api/equipe-ia/primeira-visita", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ aceitoTermos: true }) });
                  const corpo = await resposta.json().catch(() => ({}));
                  setLigando(false);
                  if (!resposta.ok) toast.error(corpo.error ?? "Não consegui ligar a Nina.");
                  else toast.success("A Nina está ligada e foi buscar as perguntas dos últimos 7 dias.");
                  avisarQueASalaMudou();
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                {ligando && <Loader2 className="h-4 w-4 animate-spin" />} Ligar a Nina
              </button>
            </div>
          ) : (
            <p>Peça para o administrador da loja ligar a Nina.</p>
          ),
          passos.mlConectado && !passos.ninaLigada
        )}
        {passo(
          passos.primeiraAprovacao,
          "Aprovar a primeira resposta",
          estado.totalEsperando > 0 ? (
            <Link href="/equipe-ia/aprovacoes" className="font-medium text-primary underline-offset-4 hover:underline">
              Ver a resposta que a Nina deixou pronta
            </Link>
          ) : (
            <div className="space-y-2">
              <p>Sem pergunta em aberto agora. Veja como a Nina teria respondido uma pergunta que você já respondeu. Nada é publicado.</p>
              <button
                type="button"
                disabled={carregandoDemo}
                onClick={async () => {
                  setCarregandoDemo(true);
                  const resposta = await fetch("/api/equipe-ia/demonstracao", { method: "POST" });
                  setDemo((await resposta.json().catch(() => null)) as Demonstracao | null);
                  setCarregandoDemo(false);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-primary/40 px-4 text-sm font-semibold text-primary disabled:opacity-50"
              >
                {carregandoDemo && <Loader2 className="h-4 w-4 animate-spin" />} Ver como a Nina responderia
              </button>
              {demo && demo.tipo !== "DEMONSTRACAO" && <p className="text-foreground">{demo.mensagem}</p>}
              {demo && demo.tipo === "DEMONSTRACAO" && (
                <div className="space-y-2 rounded-lg border border-border p-3 text-foreground">
                  <p><span className="font-semibold">Pergunta:</span> {demo.pergunta}</p>
                  <p><span className="font-semibold">Você respondeu:</span> {demo.respostaDaLoja}</p>
                  <p><span className="font-semibold">A Nina responderia:</span> {demo.respostaDaNina || demo.motivo || "Ela passaria para você."}</p>
                  <p className="text-xs text-muted-foreground">Demonstração. Nada foi enviado ao Mercado Livre.</p>
                </div>
              )}
            </div>
          ),
          passos.mlConectado && passos.ninaLigada && !passos.primeiraAprovacao
        )}
      </ol>
    </section>
  );
}
