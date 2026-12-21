"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useLayout } from "@/app/context/LayoutContext";
import { cn } from "@/lib/utils";
import { AGENTES, IDS_AGENTES } from "@/modules/equipeIa/agentes";
import { avisoDeCreditosAcabando } from "@/modules/equipeIa/avisoDeCreditos";
import { BarraDePedido } from "./BarraDePedido";
import { Cena, type AgenteDaCena } from "./cena/Cena";
import { caminhoDoErro, prazoCurto } from "./cena/estados";
import { useMovimentoDaCena } from "./cena/useMovimentoDaCena";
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
import { abertasPorAgente, usePropostasAbertas } from "./sala/usePropostasAbertas";
import { avisarQueASalaMudou, useSala } from "./useSala";
import type { EstadoDaSala } from "@/modules/equipeIa/sala";

export function resumoDaSala(estado: EstadoDaSala, noBalcao: string[] = []): string {
  if (estado.config.pausada || estado.config.pausadaPeloAdmin) return "A equipe está em pausa. As perguntas vão direto para você.";
  if (!estado.primeiraVisita.ninaLigada) return "A equipe ainda não começou. Siga os três passos para ligar a Nina.";
  if (estado.creditos.saldo === 0) return "Os créditos acabaram. As perguntas continuam chegando para você.";
  const n = estado.totalEsperando;
  if (n === 0) {
    const trabalhando = estado.agentes.find((a) => a.estado === "TRABALHANDO");
    return `${trabalhando ? `${trabalhando.nome} está trabalhando agora.` : "A equipe está livre agora."} Nenhuma decisão esperando você.`;
  }
  const decisoes = `${n} ${n === 1 ? "decisão espera" : "decisões esperam"} por você.`;
  if (noBalcao.length === 0) return decisoes;
  const nomes = noBalcao.length > 1 ? `${noBalcao.slice(0, -1).join(", ")} e ${noBalcao.at(-1)}` : noBalcao[0];
  return `${decisoes} ${nomes} ${noBalcao.length > 1 ? "estão" : "está"} no balcão.`;
}

export function saudacao(hora: number, nome: string | null | undefined): string {
  const parte = hora >= 5 && hora < 12 ? "Bom dia" : hora >= 12 && hora < 18 ? "Boa tarde" : "Boa noite";
  const primeiro = nome?.trim().split(/\s+/)[0];
  return primeiro ? `${parte}, ${primeiro}.` : `${parte}.`;
}

function minusculaInicial(texto: string): string {
  return texto.charAt(0).toLowerCase() + texto.slice(1);
}

function AgoraNaEquipe({ estado }: { estado: EstadoDaSala }) {
  const classe = "inline-flex min-h-[40px] max-w-full items-center gap-2 rounded-full border border-border bg-card px-3 text-sm";
  if (estado.config.pausada || estado.config.pausadaPeloAdmin) {
    return (
      <span className={classe}>
        <FormaDoEstado estado="PAUSADO" /> <span className="text-muted-foreground">Equipe em pausa</span>
      </span>
    );
  }
  const trabalhando = estado.agentes.find((a) => a.estado === "TRABALHANDO");
  if (!trabalhando) {
    return (
      <span className={classe}>
        <FormaDoEstado estado="LIVRE" /> <span className="text-muted-foreground">Equipe livre agora</span>
      </span>
    );
  }
  return (
    <span className={classe} data-agora-na-equipe>
      <span aria-hidden className="eq-agora h-2 w-2 shrink-0 rounded-full bg-success" />
      <span className="min-w-0 truncate">
        <span className="font-semibold text-foreground">{trabalhando.nome}</span> <span className="text-muted-foreground">{trabalhando.trabalhoAtual ? minusculaInicial(trabalhando.trabalhoAtual) : "está trabalhando"}</span>
      </span>
    </span>
  );
}

const LEGENDA = ["TRABALHANDO", "ESPERANDO", "LIVRE", "ERRO", "DESLIGADO", "FORA_DO_PLANO"] as const;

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
  const { data: sessao } = useSession();
  const router = useRouter();
  const [aberto, setAberto] = useState<{ tipo: "agente"; id: string } | { tipo: "personalizar" } | null>(null);
  const [pausando, setPausando] = useState(false);
  const [falarCom, setFalarCom] = useState<{ texto: string; chave: number } | null>(null);
  const lateral = useRef<HTMLDivElement>(null);
  const painelDoAgente = useRef<HTMLDivElement>(null);
  const propostas = usePropostasAbertas(estado ? estado.totalEsperando : null);

  const nomes = useMemo(() => Object.fromEntries((estado?.agentes ?? []).map((a) => [a.id, a.nome])), [estado?.agentes]);
  const agentesEmMovimento = useMemo(() => (estado ? IDS_AGENTES.map((id) => ({ id, estado: estado.agentes.find((a) => a.id === id)?.estado ?? ("FORA_DO_PLANO" as const) })) : []), [estado]);
  const movimento = useMovimentoDaCena({ agentes: agentesEmMovimento, esperando: estado?.esperando ?? [], eventos: estado?.eventos ?? [] });

  useEffect(() => {
    const alvo = aberto?.tipo === "agente" ? painelDoAgente.current : lateral.current;
    if (!aberto || !alvo || window.matchMedia("(min-width: 1280px)").matches) return;
    alvo.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [aberto]);

  if (erro && !estado) return <ErrorState title="Não abriu a Sala de comando" description={erro} onRetry={recarregar} />;
  if (!estado) return <Carregando />;

  const semCredito = estado.creditos.saldo === 0 && estado.primeiraVisita.ninaLigada;
  const totalCreditos = estado.creditos.usadosNoCiclo + estado.creditos.saldo;
  const creditosAcabando = avisoDeCreditosAcabando(estado.creditos.usadosNoCiclo, estado.creditos.saldo);
  const agenteAberto = aberto?.tipo === "agente" ? estado.agentes.find((a) => a.id === aberto.id) : null;
  const loja = { nome: nomeLoja ?? estado.loja.nome, logoUrl: logoUrl ?? estado.loja.logoUrl };
  const corDaNina = estado.agentes.find((a) => a.id === "nina")?.cor ?? "hsl(var(--primary))";
  const contagem = abertasPorAgente(propostas ?? estado.esperando);
  const agentesDaCena: AgenteDaCena[] = IDS_AGENTES.map((id) => {
    const daLoja = estado.agentes.find((a) => a.id === id);
    const queVem = painel?.queVem.find((a) => a.id === id);
    return {
      id,
      nome: daLoja?.nome ?? queVem?.nome ?? AGENTES[id].nome,
      papel: AGENTES[id].papel,
      cor: AGENTES[id].cor,
      corEscura: AGENTES[id].corEscura,
      estado: daLoja?.estado ?? "FORA_DO_PLANO",
      detalhe: daLoja ? (daLoja.trabalhoAtual ?? painel?.hoje[id] ?? null) : null,
      abertas: contagem[id] ?? 0,
      plano: queVem?.plano ?? null,
      encontraria: queVem?.encontraria ?? null,
      caminho: daLoja?.estado === "ERRO" ? caminhoDoErro(id, estado.eventos) : null,
    };
  });
  const membros = agentesDaCena.map((a) => ({
    id: a.id,
    nome: a.nome,
    papel: AGENTES[a.id].papel,
    cor: a.cor,
    estado: a.estado,
    detalhe: a.estado === "FORA_DO_PLANO" ? (a.encontraria ? `Encontraria hoje: ${a.encontraria}` : a.plano ? `No plano ${a.plano}` : null) : (a.detalhe ?? null),
  }));
  const nomesNoBalcao = movimento.balcao.map((id) => nomes[id] ?? AGENTES[id].nome);
  const prazos = (propostas ?? estado.esperando).filter((p) => p.agente === "caio").map((p) => p.expiraEm);
  const escolherNaCena = (id: string) =>
    estado.agentes.some((a) => a.id === id && a.estado !== "FORA_DO_PLANO") ? setAberto((atual) => (atual?.tipo === "agente" && atual.id === id ? null : { tipo: "agente", id })) : router.push(`/equipe-ia/agentes/${id}`);
  const personalizar = estado.podeConfigurar ? () => setAberto({ tipo: "personalizar" }) : undefined;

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
          <h1 className="font-display text-2xl font-semibold text-foreground sm:text-title">{saudacao(new Date().getHours(), sessao?.user?.name)}</h1>
          <p className="mt-1 max-w-[62ch] text-sm text-muted-foreground" aria-live="polite">
            {resumoDaSala(estado, nomesNoBalcao)}
          </p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <AgoraNaEquipe estado={estado} />
          <Link href="/equipe-ia/planos" className="flex min-h-[44px] min-w-[180px] flex-col justify-center rounded-lg px-1 py-1 text-sm hover:bg-muted/60">
            {totalCreditos > 0 ? (
              <>
                <span>
                  <span className="font-semibold tabular-nums text-foreground">{estado.creditos.usadosNoCiclo}</span>
                  <span className="text-muted-foreground"> de {totalCreditos} créditos usados</span>
                </span>
                <span className="mt-1 block h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
                  <span className={cn("block h-full rounded-full", creditosAcabando ? "bg-warning" : "bg-primary")} style={{ width: `${Math.min(100, (estado.creditos.usadosNoCiclo / totalCreditos) * 100)}%` }} />
                </span>
                {creditosAcabando && (
                  <span className="mt-1 block text-xs text-warning-text" data-testid="creditos-acabando">
                    {creditosAcabando.texto} <span className="font-medium text-primary">{creditosAcabando.rotulo}</span>
                  </span>
                )}
              </>
            ) : (
              <span className="text-muted-foreground">
                Sem créditos ainda. <span className="font-medium text-primary">Ver planos</span>
              </span>
            )}
          </Link>
          {estado.podeConfigurar && (
            <>
              <Button variant="outline" size="lg" type="button" onClick={() => setAberto({ tipo: "personalizar" })} className="gap-2">
                <SlidersHorizontal className="h-4 w-4" /> Personalizar
              </Button>
              <Button variant="outline" size="lg" type="button" onClick={alternarPausa} disabled={pausando || estado.config.pausadaPeloAdmin} className="gap-2">
                {estado.config.pausada ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                {estado.config.pausada ? "Retomar equipe" : "Pausar equipe"}
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_372px] xl:items-start">
        <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-4">
          <section aria-label="Escritório da equipe" data-cartao-cena className="order-1 min-w-0 overflow-hidden rounded-card border border-border/80 bg-card shadow-card xl:order-none">
            <div className="px-0.5 pt-1 sm:px-3 sm:pt-3">
              <Cena
                agentes={agentesDaCena}
                tema={isDarkMode ? "escuro" : "claro"}
                ambiente={estado.config.ambiente}
                corLoja={estado.config.corLoja}
                loja={loja}
                semCredito={semCredito}
                avisoDoKubo={semCredito ? { texto: "Os créditos da equipe acabaram. As perguntas seguem chegando para você em Aprovações.", rotulo: "Ver planos", href: "/equipe-ia/planos" } : null}
                selecionado={agenteAberto?.id ?? null}
                aoEscolher={escolherNaCena}
                aoPersonalizar={personalizar}
                lugares={movimento.lugares}
                baloes={movimento.baloes}
                simulacaoNaSaida={movimento.simulacaoNaSaida}
                prazoDoCaio={prazoCurto(prazos, Date.now())}
              />
            </div>
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 px-4 pb-3">
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Legenda dos estados">
                {LEGENDA.map((e) => (
                  <li key={e} className="flex items-center gap-1.5">
                    <FormaDoEstado estado={e} /> {e === "ESPERANDO" ? "precisa de você" : TEXTO_DO_ESTADO[e]}
                  </li>
                ))}
              </ul>
              <p className="max-w-[44ch] text-xs text-muted-foreground max-sm:hidden">Clique num agente para ver o que ele está fazendo e as propostas dele. Quem precisa de você vem até o balcão.</p>
            </div>
            {estado.podePedir && (
              <div className="scroll-mb-24 border-t border-divider p-3 sm:p-4">
                <BarraDePedido
                  audio={estado.audio}
                  enviarAudioDireto={estado.config.enviarAudioDireto}
                  avisoDitadoVisto={estado.config.avisoDitadoVisto}
                  pagina="/equipe-ia"
                  nomes={nomes}
                  aoEnviar={marcarAtividade}
                  textoInicial={falarCom}
                  focarAoPreencher
                />
              </div>
            )}
          </section>
          <div className="order-3 min-w-0 xl:order-none">
            <AcontecendoAgora estado={estado} />
          </div>
        </div>

        <div className="order-2 flex min-w-0 flex-col gap-4 xl:order-none">
          {aberto?.tipo === "personalizar" && (
            <div ref={lateral} className="min-w-0 scroll-mt-4">
              <Personalizar estado={estado} aoFechar={() => setAberto(null)} />
            </div>
          )}
          {!estado.primeiraVisita.concluida && aberto?.tipo !== "personalizar" && (
            <div className="min-w-0">
              <PrimeiraVisita estado={estado} />
            </div>
          )}
          <div ref={painelDoAgente} className="min-w-0 scroll-mt-4">
            {agenteAberto ? (
              <PainelAgente
                agente={agenteAberto}
                podeConfigurar={estado.podeConfigurar}
                aoFechar={() => setAberto(null)}
                propostas={propostas}
                noBalcao={movimento.balcao.includes(agenteAberto.id)}
                caminho={agentesDaCena.find((a) => a.id === agenteAberto.id)?.caminho ?? null}
                aoFalar={estado.podePedir ? (nome) => setFalarCom({ texto: `${nome}, `, chave: Date.now() }) : undefined}
              />
            ) : (
              <EsperandoVoce estado={estado} />
            )}
          </div>
          <div className="min-w-0 rounded-card border border-border/80 bg-card shadow-card">
            <ListaDaEquipe membros={membros} loja={loja} plano={estado.creditos.plano} selecionado={agenteAberto?.id ?? null} aoEscolher={escolherNaCena} />
          </div>
          {painel?.reputacao && <ReputacaoMl reputacao={painel.reputacao} />}
        </div>
      </div>

      {!estado.primeiraVisita.concluida && (
        <div className="min-w-0">
          <DiagnosticoGratis />
        </div>
      )}
      <div className="min-w-0">
        {painel ? (
          <DiaDaLoja painel={painel} raias={estado.agentes.map((a) => ({ id: a.id, nome: a.nome, cor: a.cor }))} />
        ) : falhou ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border/80 bg-card p-4 text-sm shadow-card" role="status">
            <p className="text-muted-foreground">Os gráficos do dia não carregaram. O resto da sala segue funcionando.</p>
            <Button variant="outline" type="button" onClick={recarregarPainel}>
              Tentar de novo
            </Button>
          </div>
        ) : (
          <Skeleton className="h-48 w-full rounded-card" />
        )}
      </div>
      {painel && (
        <div className="grid min-w-0 gap-4 md:grid-cols-2">
          <TempoPoupado semanas={painel.semanas} />
          <TempoDeResposta tempo={painel.tempo} cor={corDaNina} />
        </div>
      )}
    </div>
  );
}
