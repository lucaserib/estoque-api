"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { artigoDoAgente } from "@/modules/equipeIa/agentes";
import type { PropostaPublica } from "@/modules/equipeIa/sala";
import { MenuEquipe } from "./MenuEquipe";
import { avisarQueASalaMudou } from "./useSala";
import { MOTIVOS_DE_RECUSA, aprovarProposta, haQuanto, recusarProposta } from "./PaineisDaSala";

function prazo(proposta: PropostaPublica): string {
  if (!proposta.expiraEm) return "Sem prazo";
  const horas = Math.round((new Date(proposta.expiraEm).getTime() - Date.now()) / 3_600_000);
  if (horas <= 0) return "Vence agora";
  if (horas < 24) return `Vence em ${horas} h`;
  return `Vale até ${new Date(proposta.expiraEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" })}`;
}

const FATO_USADO = "Fato usado";

type Filtro = "TODAS" | "RECLAMACOES" | "RESPOSTAS" | "COMPRAS" | "ANUNCIOS" | "PRECO_ADS" | "PEDIDOS";

const RESPOSTAS = new Set(["RESPONDER_PERGUNTA", "RESPONDER_MENSAGEM", "RESPONDER_RECLAMACAO"]);

const TITULO_DA_RESPOSTA: Record<string, { titulo: string; entrada: string }> = {
  RESPONDER_PERGUNTA: { titulo: "Responder pergunta do anúncio", entrada: "Comprador perguntou" },
  RESPONDER_MENSAGEM: { titulo: "Responder mensagem de pós-venda", entrada: "Comprador escreveu" },
  RESPONDER_RECLAMACAO: { titulo: "Responder reclamação", entrada: "Comprador escreveu na reclamação" },
};

const ROTULO_DA_SITUACAO: Record<string, string> = { SUBSTITUIDA: "juntada pelo Kubo" };

function situacaoLegivel(status: string): string {
  return ROTULO_DA_SITUACAO[status] ?? status.toLowerCase();
}

const ACAO_DO_TIPO: Record<string, { titulo: string; aprovar: string }> = {
  RASCUNHO_PEDIDO_COMPRA: { titulo: "Rascunho de pedido de compra", aprovar: "Criar o rascunho" },
  ATUALIZAR_DESCRICAO: { titulo: "Descrição do anúncio", aprovar: "Publicar a descrição" },
  SUGESTAO_PRECO: { titulo: "Sugestão de preço", aprovar: "Vou mudar no Mercado Livre" },
  SUGESTAO_ADS: { titulo: "Sugestão de Mercado Ads", aprovar: "Vou fazer no Mercado Ads" },
};

function doFiltro(proposta: PropostaPublica, filtro: Filtro): boolean {
  if (filtro === "RECLAMACOES") return proposta.tipoAcao === "RESPONDER_RECLAMACAO";
  if (filtro === "RESPOSTAS") return proposta.tipoAcao === "RESPONDER_PERGUNTA" || proposta.tipoAcao === "RESPONDER_MENSAGEM";
  if (filtro === "COMPRAS") return proposta.tipoAcao === "RASCUNHO_PEDIDO_COMPRA";
  if (filtro === "ANUNCIOS") return proposta.tipoAcao === "ATUALIZAR_DESCRICAO";
  if (filtro === "PRECO_ADS") return proposta.tipoAcao === "SUGESTAO_PRECO" || proposta.tipoAcao === "SUGESTAO_ADS";
  if (filtro === "PEDIDOS") return proposta.tipoAcao === "PEDIDO_PARA_PESSOA";
  return true;
}

function DetalheGenerico({ proposta, aoVoltar, aoDecidir }: { proposta: PropostaPublica; aoVoltar: () => void; aoDecidir: () => void }) {
  const [ocupado, setOcupado] = useState(false);
  const [recusando, setRecusando] = useState(false);
  const [outroMotivo, setOutroMotivo] = useState("");
  const aberta = proposta.status === "ABERTA";
  const acao = ACAO_DO_TIPO[proposta.tipoAcao] ?? { titulo: proposta.titulo, aprovar: "Aprovar" };

  const aprovar = async () => {
    setOcupado(true);
    const ok = await aprovarProposta(proposta.id);
    setOcupado(false);
    if (ok) aoDecidir();
  };

  const recusar = async (motivo: string) => {
    setOcupado(true);
    const ok = await recusarProposta(proposta.id, motivo);
    setOcupado(false);
    if (ok) aoDecidir();
  };

  const desfazerAgora = async () => {
    setOcupado(true);
    const resposta = await fetch(`/api/equipe-ia/propostas/${proposta.id}/desfazer`, { method: "POST" });
    const corpo = await resposta.json().catch(() => ({}));
    setOcupado(false);
    if (resposta.ok) toast.success(corpo.mensagem ?? "Desfeito.");
    else toast.error(corpo.mensagem ?? corpo.error ?? "Não deu para desfazer.");
    avisarQueASalaMudou();
    aoDecidir();
  };

  return (
    <section aria-labelledby="titulo-proposta" className="rounded-card border border-border/80 bg-card p-4 shadow-card sm:p-5">
      <button type="button" onClick={aoVoltar} className="mb-2 inline-flex min-h-[40px] items-center gap-1 text-sm text-fg2 lg:hidden">
        <ArrowLeft className="h-4 w-4" /> Voltar para a lista
      </button>
      <h2 id="titulo-proposta" className="font-display text-lg font-semibold text-foreground">
        {acao.titulo}
      </h2>
      <p className="text-sm text-muted-foreground">
        Proposta do {proposta.agenteNome}, {haQuanto(proposta.criadaEm)}. {prazo(proposta)}.
      </p>
      <p className="mt-4 text-base font-semibold text-foreground">{proposta.titulo}</p>
      {proposta.antes !== null ? (
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <div>
            <p className="text-xs font-semibold text-muted-foreground">Hoje</p>
            <p className="mt-1 max-h-72 overflow-auto whitespace-pre-wrap rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">{proposta.antes.trim() || "Sem descrição."}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-foreground">Depois</p>
            <p className="mt-1 max-h-72 overflow-auto whitespace-pre-wrap rounded-xl border border-primary/30 bg-primary/[0.04] p-3 text-sm text-foreground">{proposta.texto}</p>
          </div>
        </div>
      ) : (
        proposta.texto && <p className="mt-1 text-sm text-foreground">{proposta.texto}</p>
      )}

      {proposta.memoria.length > 0 && (
        <>
          <h3 className="mt-5 text-sm font-semibold text-foreground">A conta</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {proposta.memoria.map((item, i) => (
              <li key={`${item.rotulo}-${i}`} className="flex justify-between gap-3 border-b border-divider pb-1">
                <span className="text-muted-foreground">{item.rotulo}</span>
                <span className="text-right tabular-nums text-foreground">{item.valor}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 className="mt-5 text-sm font-semibold text-foreground">Por quê</h3>
      <p className="text-sm text-muted-foreground">{proposta.motivo}</p>
      {proposta.risco && (
        <>
          <h3 className="mt-5 text-sm font-semibold text-foreground">O que pode dar errado</h3>
          <p className="text-sm text-muted-foreground">{proposta.risco}</p>
        </>
      )}

      {!aberta ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted px-3 py-2 text-sm text-foreground">
          <p>
            Decidida: {situacaoLegivel(proposta.status)}.{proposta.motivoRecusa ? ` Motivo: ${proposta.motivoRecusa}` : ""}
          </p>
          {proposta.desfazerAte && new Date(proposta.desfazerAte).getTime() > Date.now() && proposta.podeAprovar && (
            <button type="button" disabled={ocupado} onClick={desfazerAgora} className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-border bg-card px-4 font-medium hover:bg-muted disabled:opacity-50">
              {ocupado && <Loader2 className="h-4 w-4 animate-spin" />} Desfazer
            </button>
          )}
        </div>
      ) : proposta.podeAprovar ? (
        <div className="mt-5 space-y-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={ocupado} onClick={aprovar} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {ocupado && <Loader2 className="h-4 w-4 animate-spin" />}
              {acao.aprovar}
            </button>
            <button type="button" disabled={ocupado} onClick={() => setRecusando((v) => !v)} className="min-h-[44px] rounded-lg border border-border px-5 text-sm font-medium text-foreground hover:bg-muted">
              Recusar
            </button>
          </div>
          {recusando && (
            <div className="flex gap-2" role="group" aria-label="Motivo da recusa">
              <input value={outroMotivo} onChange={(e) => setOutroMotivo(e.target.value.slice(0, 300))} placeholder="Por que não agora?" aria-label="Motivo da recusa" className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm" />
              <button type="button" disabled={!outroMotivo.trim() || ocupado} onClick={() => recusar(outroMotivo)} className="min-h-[44px] rounded-lg border border-border px-4 text-sm">
                Recusar
              </button>
            </div>
          )}
        </div>
      ) : (
        <p className="mt-5 text-sm text-muted-foreground">Seu papel não aprova este tipo de proposta.</p>
      )}
    </section>
  );
}

function DetalheDoPedido({ proposta, aoVoltar, aoDecidir }: { proposta: PropostaPublica; aoVoltar: () => void; aoDecidir: () => void }) {
  const [ocupado, setOcupado] = useState(false);
  const [dispensando, setDispensando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const aberta = proposta.status === "ABERTA";

  const feito = async () => {
    setOcupado(true);
    const ok = await aprovarProposta(proposta.id);
    setOcupado(false);
    if (ok) aoDecidir();
  };

  const dispensar = async () => {
    setOcupado(true);
    const ok = await recusarProposta(proposta.id, motivo.trim() || "Dispensado", "Dispensado. A equipe anotou.");
    setOcupado(false);
    if (ok) aoDecidir();
  };

  return (
    <section aria-labelledby="titulo-proposta" className="rounded-card border border-border/80 bg-card p-4 shadow-card sm:p-5">
      <button type="button" onClick={aoVoltar} className="mb-2 inline-flex min-h-[40px] items-center gap-1 text-sm text-fg2 lg:hidden">
        <ArrowLeft className="h-4 w-4" /> Voltar para a lista
      </button>
      <h2 id="titulo-proposta" className="font-display text-lg font-semibold text-foreground">
        Pedido para você
      </h2>
      <p className="text-sm text-muted-foreground">
        {artigoDoAgente(proposta.agente) === "o" ? "Do" : "Da"} {proposta.agenteNome}, {haQuanto(proposta.criadaEm)}. {prazo(proposta)}.
      </p>
      <p className="mt-4 text-base font-semibold text-foreground">{proposta.titulo}</p>
      <p className="mt-1 text-sm text-muted-foreground">{proposta.motivo}</p>
      {proposta.texto && <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-foreground">{proposta.texto}</p>}
      <p className="mt-4 rounded-xl bg-muted/60 px-3 py-2 text-sm text-foreground">
        Faça isso no Mercado Livre ou no Skubo. Depois marque Feito para {artigoDoAgente(proposta.agente)} {proposta.agenteNome} saber. A equipe não faz esta parte sozinha.
      </p>
      {!aberta ? (
        <p className="mt-5 rounded-xl bg-muted px-3 py-2 text-sm text-foreground">
          {proposta.status === "APROVADA" ? "Feito." : `Dispensado.${proposta.motivoRecusa ? ` Motivo: ${proposta.motivoRecusa}` : ""}`}
        </p>
      ) : proposta.podeAprovar ? (
        <div className="mt-5 space-y-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={ocupado} onClick={feito} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {ocupado && !dispensando && <Loader2 className="h-4 w-4 animate-spin" />} Feito
            </button>
            <button type="button" disabled={ocupado} onClick={() => setDispensando((v) => !v)} className="min-h-[44px] rounded-lg border border-border px-5 text-sm font-medium text-foreground hover:bg-muted">
              Dispensar
            </button>
          </div>
          {dispensando && (
            <div className="flex gap-2">
              <input value={motivo} onChange={(e) => setMotivo(e.target.value.slice(0, 300))} placeholder="Motivo, se quiser" aria-label="Motivo para dispensar" className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm" />
              <button type="button" disabled={ocupado} onClick={dispensar} className="min-h-[44px] rounded-lg border border-border px-4 text-sm">
                Dispensar pedido
              </button>
            </div>
          )}
        </div>
      ) : (
        <p className="mt-5 text-sm text-muted-foreground">Seu papel não fecha este pedido.</p>
      )}
    </section>
  );
}

function Detalhe({ proposta, aoVoltar, aoDecidir }: { proposta: PropostaPublica; aoVoltar: () => void; aoDecidir: () => void }) {
  const [texto, setTexto] = useState(proposta.texto);
  const [usarSempre, setUsarSempre] = useState(false);
  const [corrigiuFato, setCorrigiuFato] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [recusando, setRecusando] = useState(false);
  const [outroMotivo, setOutroMotivo] = useState("");
  const [pergunta, setPergunta] = useState("");
  const [explicacao, setExplicacao] = useState<string | null>(null);
  const [perguntando, setPerguntando] = useState(false);
  const mudou = texto.trim() !== proposta.texto.trim();
  const limite = proposta.limite ?? 2000;
  const aberta = proposta.status === "ABERTA";
  const fatos = proposta.memoria.filter((item) => item.rotulo === FATO_USADO);
  const outrasContas = proposta.memoria.filter((item) => item.rotulo !== FATO_USADO);

  useEffect(() => {
    setTexto(proposta.texto);
    setUsarSempre(false);
    setCorrigiuFato(false);
    setRecusando(false);
    setExplicacao(null);
  }, [proposta.id, proposta.texto]);

  const aprovar = async () => {
    setOcupado(true);
    const ok = await aprovarProposta(proposta.id, mudou ? { texto, usarSempre, corrigiuFato } : {});
    setOcupado(false);
    if (ok) aoDecidir();
  };

  const recusar = async (motivo: string) => {
    setOcupado(true);
    const ok = await recusarProposta(proposta.id, motivo);
    setOcupado(false);
    if (ok) aoDecidir();
  };

  const perguntar = async () => {
    setPerguntando(true);
    const resposta = await fetch(`/api/equipe-ia/propostas/${proposta.id}/perguntar`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pergunta }) });
    const corpo = await resposta.json().catch(() => ({}));
    setExplicacao(corpo.texto ?? corpo.error ?? "Não consegui responder agora.");
    setPerguntando(false);
  };

  return (
    <section aria-labelledby="titulo-proposta" className="rounded-card border border-border/80 bg-card p-4 shadow-card sm:p-5">
      <button type="button" onClick={aoVoltar} className="mb-2 inline-flex min-h-[40px] items-center gap-1 text-sm text-fg2 lg:hidden">
        <ArrowLeft className="h-4 w-4" /> Voltar para a lista
      </button>
      <h2 id="titulo-proposta" className="font-display text-lg font-semibold text-foreground">
        {(TITULO_DA_RESPOSTA[proposta.tipoAcao] ?? TITULO_DA_RESPOSTA.RESPONDER_PERGUNTA).titulo}
      </h2>
      <p className="text-sm text-muted-foreground">
        Proposta {artigoDoAgente(proposta.agente) === "o" ? "do" : "da"} {proposta.agenteNome}, {haQuanto(proposta.criadaEm)}. {prazo(proposta)}.
      </p>

      {proposta.pergunta && (
        <div className="mt-4 rounded-xl bg-muted/60 p-3">
          <p className="text-xs font-semibold text-muted-foreground">{(TITULO_DA_RESPOSTA[proposta.tipoAcao] ?? TITULO_DA_RESPOSTA.RESPONDER_PERGUNTA).entrada}</p>
          <p className="mt-1 text-sm text-foreground">{proposta.pergunta}</p>
          {proposta.anuncio && <p className="mt-1 text-xs text-muted-foreground">Anúncio: {proposta.anuncio}</p>}
        </div>
      )}

      <label htmlFor="texto-resposta" className="mt-4 block text-sm font-semibold text-foreground">
        {proposta.texto ? "Resposta" : "Sua resposta"}
      </label>
      <textarea
        id="texto-resposta"
        value={texto}
        disabled={!aberta || !proposta.podeAprovar}
        onChange={(e) => setTexto(e.target.value.slice(0, limite))}
        rows={4}
        placeholder={proposta.texto ? undefined : "A equipe deixou esta para você. Escreva a resposta."}
        className="mt-1 w-full rounded-xl border border-input bg-background p-3 text-sm text-foreground outline-none focus:ring-1 focus:ring-ring"
      />
      <p className="text-right text-xs text-muted-foreground tabular-nums">
        {texto.length} de {limite}
      </p>
      {mudou && proposta.texto && (
        <div className="mt-1 space-y-1 text-sm text-foreground">
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-4 w-4" checked={usarSempre} onChange={(e) => setUsarSempre(e.target.checked)} /> Usar sempre assim em perguntas parecidas
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-4 w-4" checked={corrigiuFato} onChange={(e) => setCorrigiuFato(e.target.checked)} /> A {proposta.agenteNome} errou um fato
          </label>
        </div>
      )}

      {fatos.length > 0 && (
        <>
          <h3 className="mt-5 text-sm font-semibold text-foreground">De onde veio cada fato</h3>
          <ul className="mt-2 flex flex-wrap gap-2" aria-label="Fatos citados">
            {fatos.map((fato, i) => {
              const [rotulo, ...resto] = fato.valor.split(": ");
              return (
                <li key={`${fato.valor}-${i}`} className="rounded-lg border border-border px-2.5 py-1.5 text-[13px]">
                  <span className="font-semibold text-foreground">{resto.length ? resto.join(": ") : rotulo}</span>
                  {resto.length > 0 && <span className="block text-xs text-muted-foreground">{rotulo}</span>}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <h3 className="mt-5 text-sm font-semibold text-foreground">Por que essa resposta</h3>
      <p className="text-sm text-muted-foreground">{proposta.motivo}</p>
      {outrasContas.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm">
          {outrasContas.map((item, i) => (
            <li key={`${item.rotulo}-${i}`} className="flex justify-between gap-3 border-b border-divider pb-1">
              <span className="text-muted-foreground">{item.rotulo}</span>
              <span className="text-right text-foreground">{item.valor}</span>
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-5 text-sm font-semibold text-foreground">O que pode dar errado</h3>
      <p className="text-sm text-muted-foreground">
        {proposta.risco ? `${proposta.risco} ` : ""}
        {proposta.semDesfazer ? "Resposta publicada no Mercado Livre não tem desfazer." : ""}
      </p>

      {!aberta ? (
        <p className="mt-5 rounded-xl bg-muted px-3 py-2 text-sm text-foreground">Decidida: {situacaoLegivel(proposta.status)}.{proposta.motivoRecusa ? ` Motivo: ${proposta.motivoRecusa}` : ""}</p>
      ) : proposta.podeAprovar ? (
        <div className="mt-5 space-y-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={ocupado || !texto.trim()} onClick={aprovar} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {ocupado && <Loader2 className="h-4 w-4 animate-spin" />}
              {mudou ? "Aprovar com o meu texto" : "Aprovar e publicar"}
            </button>
            <button type="button" disabled={ocupado} onClick={() => setRecusando((v) => !v)} className="min-h-[44px] rounded-lg border border-border px-5 text-sm font-medium text-foreground hover:bg-muted">
              Recusar
            </button>
          </div>
          {recusando && (
            <div className="space-y-2" role="group" aria-label="Motivo da recusa">
              <div className="flex flex-wrap gap-1.5">
                {MOTIVOS_DE_RECUSA.slice(0, 3).map((motivo) => (
                  <button key={motivo} type="button" disabled={ocupado} onClick={() => recusar(motivo)} className="min-h-[40px] rounded-full border border-border px-3 text-sm hover:bg-muted">
                    {motivo}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input value={outroMotivo} onChange={(e) => setOutroMotivo(e.target.value.slice(0, 300))} placeholder="Outro motivo" aria-label="Outro motivo" className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm" />
                <button type="button" disabled={!outroMotivo.trim() || ocupado} onClick={() => recusar(outroMotivo)} className="min-h-[44px] rounded-lg border border-border px-4 text-sm">
                  Recusar
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <p className="mt-5 text-sm text-muted-foreground">Seu papel não aprova este tipo de proposta.</p>
      )}

      {proposta.texto && (
        <div className="mt-6 border-t border-divider pt-4">
          <label htmlFor="pergunta-agente" className="text-sm font-semibold text-foreground">
            Perguntar para {artigoDoAgente(proposta.agente)} {proposta.agenteNome}
          </label>
          <div className="mt-2 flex gap-2">
            <input id="pergunta-agente" value={pergunta} onChange={(e) => setPergunta(e.target.value.slice(0, 400))} placeholder="Ex.: de onde veio essa medida?" className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm" />
            <button type="button" disabled={pergunta.trim().length < 2 || perguntando} onClick={perguntar} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-primary/40 px-4 text-sm font-semibold text-primary disabled:opacity-50">
              {perguntando && <Loader2 className="h-4 w-4 animate-spin" />} Perguntar
            </button>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Usa 1 crédito.</p>
          {explicacao && <p className="mt-2 rounded-xl bg-muted/60 p-3 text-sm text-foreground">{explicacao}</p>}
        </div>
      )}
    </section>
  );
}

export function Aprovacoes() {
  const router = useRouter();
  const busca = useSearchParams();
  const [aba, setAba] = useState<"abertas" | "decididas">("abertas");
  const [propostas, setPropostas] = useState<PropostaPublica[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [selecionada, setSelecionada] = useState<string | null>(busca.get("proposta"));
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [aprovandoVarias, setAprovandoVarias] = useState(false);
  const [unica, setUnica] = useState<PropostaPublica | null>(null);
  const [filtro, setFiltro] = useState<Filtro>("TODAS");

  const carregar = useCallback(async () => {
    try {
      const resposta = await fetch(`/api/equipe-ia/propostas${aba === "decididas" ? "?status=decididas" : ""}`, { cache: "no-store" });
      const corpo = await resposta.json().catch(() => ({}));
      if (!resposta.ok) throw new Error(corpo.error ?? "Não consegui abrir as aprovações.");
      setPropostas(corpo.propostas);
      setErro(null);
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não consegui abrir as aprovações.");
    }
  }, [aba]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useEffect(() => {
    if (selecionada || !propostas?.length || typeof window === "undefined") return;
    if (window.matchMedia("(min-width: 1024px)").matches) setSelecionada(propostas[0].id);
  }, [propostas, selecionada]);

  useEffect(() => {
    if (!selecionada || propostas?.some((p) => p.id === selecionada)) return setUnica(null);
    fetch(`/api/equipe-ia/propostas/${selecionada}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((corpo) => setUnica(corpo?.proposta ?? null))
      .catch(() => setUnica(null));
  }, [selecionada, propostas]);

  const atual = useMemo(() => propostas?.find((p) => p.id === selecionada) ?? unica ?? null, [propostas, selecionada, unica]);
  const visiveis = (propostas ?? []).filter((p) => doFiltro(p, filtro));
  const contagem = (f: Filtro) => (propostas ?? []).filter((p) => doFiltro(p, f)).length;
  const respostasProntas = (propostas ?? []).filter((p) => p.status === "ABERTA" && p.texto && p.podeAprovar && (p.tipoAcao === "RESPONDER_PERGUNTA" || p.tipoAcao === "RESPONDER_MENSAGEM"));

  const escolher = (id: string | null) => {
    setSelecionada(id);
    router.replace(id ? `/equipe-ia/aprovacoes?proposta=${id}` : "/equipe-ia/aprovacoes", { scroll: false });
  };

  const aprovarMarcadas = async () => {
    setAprovandoVarias(true);
    const resposta = await fetch("/api/equipe-ia/propostas/aprovar-varios", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: [...marcadas] }) });
    setAprovandoVarias(false);
    if (resposta.ok) {
      setMarcadas(new Set());
      await carregar();
    }
  };

  if (erro && !propostas) return <ErrorState title="Não abriram as aprovações" description={erro} onRetry={carregar} />;

  return (
    <div className="space-y-4">
      <MenuEquipe esperando={aba === "abertas" ? propostas?.length ?? 0 : undefined} />
      <div>
        <h1 className="font-display text-[28px] font-semibold leading-tight tracking-[-0.02em] text-foreground">Aprovações</h1>
        <p className="mt-1 text-sm text-muted-foreground">O que sai do limite de cada agente para aqui, com a conta aberta. Aprovação só dentro do Skubo, nunca por link de e-mail.</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1 rounded-xl bg-muted p-1" role="tablist" aria-label="Situação">
          {(["abertas", "decididas"] as const).map((item) => (
            <button key={item} type="button" role="tab" aria-selected={aba === item} onClick={() => { setAba(item); setPropostas(null); }} className={cn("min-h-[40px] rounded-lg px-4 text-sm", aba === item ? "bg-card font-semibold text-foreground shadow-sm" : "text-fg2")}>
              {item === "abertas" ? "Esperando você" : "Decididas"}
            </button>
          ))}
        </div>
        {aba === "abertas" && marcadas.size > 0 && (
          <button type="button" onClick={aprovarMarcadas} disabled={aprovandoVarias} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
            {aprovandoVarias && <Loader2 className="h-4 w-4 animate-spin" />} Aprovar {marcadas.size} {marcadas.size === 1 ? "resposta" : "respostas"}
          </button>
        )}
      </div>

      {propostas && propostas.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar">
          {(
            [
              ["TODAS", "Todas"],
              ["RECLAMACOES", "Reclamações"],
              ["RESPOSTAS", "Respostas"],
              ["COMPRAS", "Compras"],
              ["ANUNCIOS", "Anúncios"],
              ["PRECO_ADS", "Preço e Ads"],
              ["PEDIDOS", "Pedidos para você"],
            ] as const
          )
            .filter(([f]) => f === "TODAS" || contagem(f) > 0)
            .map(([f, nome]) => (
              <button
                key={f}
                type="button"
                aria-pressed={filtro === f}
                onClick={() => setFiltro(f)}
                className={cn("min-h-[36px] rounded-full border px-3 text-sm font-medium", filtro === f ? "border-foreground bg-foreground text-background" : "border-border bg-card text-fg2 hover:bg-muted")}
              >
                {nome}, <span className="tabular-nums">{contagem(f)}</span>
              </button>
            ))}
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className={cn("space-y-2", atual && "hidden lg:block")}>
          {!propostas ? (
            <>
              <Skeleton className="h-20 w-full rounded-card" />
              <Skeleton className="h-20 w-full rounded-card" />
            </>
          ) : visiveis.length === 0 ? (
            <p className="rounded-card border border-border/80 bg-card p-4 text-sm text-muted-foreground">{aba === "abertas" ? "Nada parado. A equipe segue dentro dos limites que você definiu." : "Nenhuma decisão ainda."}</p>
          ) : (
            <ul className="space-y-2">
              {visiveis.map((proposta) => {
                const podeMarcar = respostasProntas.some((p) => p.id === proposta.id);
                return (
                  <li key={proposta.id} className={cn("flex items-start gap-2 rounded-card border bg-card p-3 shadow-card", selecionada === proposta.id ? "border-primary" : "border-border/80")}>
                    {podeMarcar && (
                      <input
                        type="checkbox"
                        aria-label={`Marcar: ${proposta.titulo}`}
                        className="mt-1 h-5 w-5 shrink-0"
                        checked={marcadas.has(proposta.id)}
                        onChange={(e) =>
                          setMarcadas((atual) => {
                            const nova = new Set(atual);
                            if (e.target.checked) nova.add(proposta.id);
                            else nova.delete(proposta.id);
                            return nova;
                          })
                        }
                      />
                    )}
                    <button type="button" onClick={() => escolher(proposta.id)} className="min-h-[44px] min-w-0 flex-1 text-left">
                      <p className="line-clamp-2 text-sm font-semibold text-foreground">{proposta.titulo}</p>
                      <p className="text-xs text-muted-foreground">
                        {proposta.agenteNome} · {aba === "abertas" ? prazo(proposta) : situacaoLegivel(proposta.status)}
                        {proposta.tipoAcao === "PEDIDO_PARA_PESSOA" ? " · pedido para você" : !proposta.texto && aba === "abertas" ? " · para você responder" : ""}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {atual ? (
          atual.tipoAcao === "PEDIDO_PARA_PESSOA" ? (
            <DetalheDoPedido key={atual.id} proposta={atual} aoVoltar={() => escolher(null)} aoDecidir={() => { escolher(null); carregar(); }} />
          ) : !RESPOSTAS.has(atual.tipoAcao) ? (
            <DetalheGenerico key={atual.id} proposta={atual} aoVoltar={() => escolher(null)} aoDecidir={() => { escolher(null); carregar(); }} />
          ) : (
            <Detalhe key={atual.id} proposta={atual} aoVoltar={() => escolher(null)} aoDecidir={() => { escolher(null); carregar(); }} />
          )
        ) : (
          <p className="hidden rounded-card border border-dashed border-border p-6 text-sm text-muted-foreground lg:block">Escolha uma proposta para ver a conta e decidir.</p>
        )}
      </div>
    </div>
  );
}
