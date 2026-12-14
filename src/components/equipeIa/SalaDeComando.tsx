"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useLayout } from "@/app/context/LayoutContext";
import { AGENTES, IDS_AGENTES } from "@/modules/equipeIa/agentes";
import { BarraDePedido } from "./BarraDePedido";
import { Cena, type AgenteDaCena } from "./cena/Cena";
import { FormaDoEstado, TEXTO_DO_ESTADO } from "./EstadoDoAgente";
import { MenuEquipe } from "./MenuEquipe";
import { DiagnosticoGratis } from "./DiagnosticoGratis";
import { AcontecendoAgora, EsperandoVoce, PrimeiraVisita } from "./PaineisDaSala";
import { PainelAgente } from "./PainelAgente";
import { Personalizar } from "./Personalizar";
import { DiaDaLoja } from "./sala/DiaDaLoja";
import { TempoDeResposta, TempoPoupado } from "./sala/Graficos";
import { ListaDaEquipe } from "./sala/ListaDaEquipe";
import { ReputacaoMl } from "./sala/ReputacaoMl";
import { usePainel } from "./sala/usePainel";
import { avisarQueASalaMudou, useSala } from "./useSala";
import type { EstadoDaSala } from "@/modules/equipeIa/sala";

function resumoDaSala(estado: EstadoDaSala): string {
  if (estado.config.pausada || estado.config.pausadaPeloAdmin) return "A equipe está em pausa. As perguntas vão direto para você.";
  if (!estado.primeiraVisita.ninaLigada) return "A equipe ainda não começou. Siga os três passos para ligar a Nina.";
  if (estado.creditos.saldo === 0) return "Os créditos acabaram. As perguntas continuam chegando para você.";
  const trabalhando = estado.agentes.find((a) => a.estado === "TRABALHANDO");
  const parte1 = trabalhando ? `${trabalhando.nome} está trabalhando agora.` : "A equipe está livre agora.";
  const n = estado.totalEsperando;
  const parte2 = n === 0 ? "Nenhuma decisão esperando você." : `${n} ${n === 1 ? "decisão espera" : "decisões esperam"} por você.`;
  return `${parte1} ${parte2}`;
}

function Carregando() {
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-14 w-full rounded-card" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_372px]">
        <Skeleton className="h-64 w-full rounded-card" />
        <Skeleton className="h-64 w-full rounded-card" />
      </div>
    </div>
  );
}

export function SalaDeComando() {
  const { estado, erro, recarregar, marcarAtividade } = useSala();
  const { painel, falhou, recarregar: recarregarPainel } = usePainel();
  const { nomeLoja, logoUrl, isDarkMode } = useLayout();
  const router = useRouter();
  const [aberto, setAberto] = useState<{ tipo: "agente"; id: string } | { tipo: "personalizar" } | null>(null);
  const [pausando, setPausando] = useState(false);
  const lateral = useRef<HTMLDivElement>(null);
  const palco = useRef<HTMLDivElement>(null);

  const nomes = useMemo(() => Object.fromEntries((estado?.agentes ?? []).map((a) => [a.id, a.nome])), [estado?.agentes]);

  useEffect(() => {
    const alvo = aberto?.tipo === "agente" ? palco.current : lateral.current;
    if (!aberto || !alvo || window.matchMedia("(min-width: 1280px)").matches) return;
    alvo.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [aberto]);

  if (erro && !estado) return <ErrorState title="Não abriu a Sala de comando" description={erro} onRetry={recarregar} />;
  if (!estado) return <Carregando />;

  const semCredito = estado.creditos.saldo === 0 && estado.primeiraVisita.ninaLigada;
  const totalCreditos = estado.creditos.usadosNoCiclo + estado.creditos.saldo;
  const agenteAberto = aberto?.tipo === "agente" ? estado.agentes.find((a) => a.id === aberto.id) : null;
  const loja = { nome: nomeLoja ?? estado.loja.nome, logoUrl: logoUrl ?? estado.loja.logoUrl };
  const corDaNina = estado.agentes.find((a) => a.id === "nina")?.cor ?? "hsl(var(--primary))";
  const pausadaOuSemCredito = semCredito || ((estado.config.pausada || estado.config.pausadaPeloAdmin) && estado.primeiraVisita.ninaLigada);
  const agentesDaCena: AgenteDaCena[] = IDS_AGENTES.map((id) => {
    const daLoja = estado.agentes.find((a) => a.id === id);
    const queVem = painel?.queVem.find((a) => a.id === id);
    return {
      id,
      nome: daLoja?.nome ?? queVem?.nome ?? AGENTES[id].nome,
      cor: AGENTES[id].cor,
      corEscura: AGENTES[id].corEscura,
      estado: daLoja?.estado ?? "FORA_DO_PLANO",
      detalhe: daLoja ? (daLoja.trabalhoAtual ?? painel?.hoje[id] ?? null) : queVem?.encontraria ? `Encontraria hoje: ${queVem.encontraria}` : AGENTES[id].papel,
    };
  });
  const ambiente = estado.config.ambiente === "DIA" && isDarkMode ? "NOITE" : estado.config.ambiente;
  const membros = agentesDaCena.map((a) => ({ id: a.id, nome: a.nome, papel: AGENTES[a.id as keyof typeof AGENTES].papel, cor: a.cor, estado: a.estado, detalhe: a.detalhe ?? null }));
  const escolherNaCena = (id: string) =>
    estado.agentes.some((a) => a.id === id && a.estado !== "FORA_DO_PLANO") ? setAberto({ tipo: "agente", id }) : router.push(`/equipe-ia/agentes/${id}`);

  const alternarPausa = async () => {
    setPausando(true);
    const resposta = await fetch("/api/equipe-ia/pausa", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pausada: !estado.config.pausada }) });
    setPausando(false);
    if (!resposta.ok) toast.error("Não consegui mudar a pausa.");
    avisarQueASalaMudou();
  };

  return (
    <div className="space-y-4">
      <MenuEquipe esperando={estado.totalEsperando} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-[26px] font-semibold leading-tight tracking-[-0.02em] text-foreground sm:text-[28px]">Sala de comando</h1>
          <p className="mt-1 max-w-[62ch] text-sm text-muted-foreground" aria-live="polite">
            {resumoDaSala(estado)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/equipe-ia/planos" className="flex min-h-[44px] min-w-[180px] flex-col justify-center rounded-lg px-1 py-1 text-sm hover:bg-muted/60">
            {totalCreditos > 0 ? (
              <>
                <span>
                  <span className="font-semibold tabular-nums text-foreground">{estado.creditos.usadosNoCiclo}</span>
                  <span className="text-muted-foreground"> de {totalCreditos} créditos usados</span>
                </span>
                <span className="mt-1 block h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (estado.creditos.usadosNoCiclo / totalCreditos) * 100)}%` }} />
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">
                Sem créditos ainda. <span className="font-medium text-primary">Ver planos</span>
              </span>
            )}
          </Link>
          {estado.podeConfigurar && (
            <>
              <button type="button" onClick={() => setAberto({ tipo: "personalizar" })} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-muted">
                <SlidersHorizontal className="h-4 w-4" /> Personalizar
              </button>
              <button type="button" onClick={alternarPausa} disabled={pausando || estado.config.pausadaPeloAdmin} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50">
                {estado.config.pausada ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                {estado.config.pausada ? "Retomar equipe" : "Pausar equipe"}
              </button>
            </>
          )}
        </div>
      </div>

      {semCredito && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-warning/40 bg-warning/[0.08] p-3 text-sm" role="status">
          <p className="text-foreground">Os créditos da equipe acabaram. As perguntas seguem chegando para você em Aprovações.</p>
          <Link href="/equipe-ia/planos" className="inline-flex min-h-[40px] items-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground">
            Ver pacotes
          </Link>
        </div>
      )}

      {estado.podePedir && (
        <div className="scroll-mb-24">
          <BarraDePedido
            audio={estado.audio}
            enviarAudioDireto={estado.config.enviarAudioDireto}
            avisoDitadoVisto={estado.config.avisoDitadoVisto}
            pagina="/equipe-ia"
            nomes={nomes}
            aoEnviar={marcarAtividade}
          />
        </div>
      )}

      <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_372px] xl:items-start">
        <section aria-label="Escritório da equipe" className="order-3 min-w-0 overflow-hidden rounded-card border border-border/80 bg-card shadow-card xl:order-none xl:col-span-2">
          <div className="grid xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="min-w-0 border-b border-divider xl:border-b-0 xl:border-r">
              <div className="mx-auto max-w-[860px] px-1 pt-1">
                <Cena
                  agentes={agentesDaCena}
                  ambiente={ambiente}
                  corLoja={estado.config.corLoja}
                  loja={loja}
                  semCredito={pausadaOuSemCredito}
                  selecionado={agenteAberto?.id ?? null}
                  aoEscolher={escolherNaCena}
                  semanas={painel?.semanas.map((s) => s.minutosPoupados) ?? []}
                  agoraHora={painel?.agoraHora ?? null}
                />
              </div>
              <ul className="flex flex-wrap gap-x-4 gap-y-1 px-4 pb-3 pt-1 text-xs text-muted-foreground" aria-label="Legenda dos estados">
                {(["TRABALHANDO", "ESPERANDO", "LIVRE", "DESLIGADO", "FORA_DO_PLANO"] as const).map((e) => (
                  <li key={e} className="flex items-center gap-1.5">
                    <FormaDoEstado estado={e} /> {TEXTO_DO_ESTADO[e]}
                  </li>
                ))}
              </ul>
            </div>
            <div ref={palco} className="min-w-0 scroll-mt-4">
              {agenteAberto ? (
                <PainelAgente agente={agenteAberto} podeConfigurar={estado.podeConfigurar} aoFechar={() => setAberto(null)} embutido />
              ) : (
                <ListaDaEquipe membros={membros} loja={loja} plano={estado.creditos.plano} selecionado={null} aoEscolher={escolherNaCena} />
              )}
            </div>
          </div>
        </section>
        <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-4">
          <div className="order-4 min-w-0 xl:order-none">
            {painel ? (
              <DiaDaLoja painel={painel} raias={estado.agentes.map((a) => ({ id: a.id, nome: a.nome, cor: a.cor }))} />
            ) : falhou ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border/80 bg-card p-4 text-sm shadow-card" role="status">
                <p className="text-muted-foreground">Os gráficos do dia não carregaram. O resto da sala segue funcionando.</p>
                <button type="button" onClick={recarregarPainel} className="inline-flex min-h-[40px] items-center rounded-lg border border-border px-4 font-medium text-foreground hover:bg-muted">
                  Tentar de novo
                </button>
              </div>
            ) : (
              <Skeleton className="h-48 w-full rounded-card" />
            )}
          </div>
          {painel && (
            <div className="order-5 grid min-w-0 gap-4 md:grid-cols-2 xl:order-none">
              <TempoPoupado semanas={painel.semanas} />
              <TempoDeResposta tempo={painel.tempo} cor={corDaNina} />
            </div>
          )}
        </div>
        <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-4">
          {aberto?.tipo === "personalizar" && (
            <div ref={lateral} className="order-1 min-w-0 scroll-mt-4 xl:order-none">
              <Personalizar estado={estado} aoFechar={() => setAberto(null)} />
            </div>
          )}
          {!estado.primeiraVisita.concluida && aberto?.tipo !== "personalizar" && (
            <div className="order-1 min-w-0 space-y-4 xl:order-none">
              <PrimeiraVisita estado={estado} />
              <DiagnosticoGratis />
            </div>
          )}
          <div className="order-2 min-w-0 xl:order-none">
            <EsperandoVoce estado={estado} />
          </div>
          {painel?.reputacao && (
            <div className="order-6 min-w-0 xl:order-none">
              <ReputacaoMl reputacao={painel.reputacao} />
            </div>
          )}
          <div className="order-7 min-w-0 xl:order-none">
            <AcontecendoAgora estado={estado} />
          </div>
        </div>
      </div>
    </div>
  );
}
