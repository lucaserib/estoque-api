"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CalendarCheck, ChevronLeft, History, KanbanSquare, Loader2, PackageSearch, RotateCcw, Truck, XCircle } from "lucide-react";
import { toast } from "sonner";
import { ErroApiOperacao } from "@/components/operacao/api";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard, type StatCardStatus } from "@/components/ui/stat-card";
import { StatusPill } from "@/components/ui/status-pill";
import { cn } from "@/lib/utils";
import type { ModoEnvio } from "@/modules/reposicao/dominio/dataLimite";
import { diaComSemana, diasEntre, ehDia } from "@/modules/reposicao/dominio/dias";
import { emProdutos, emUnidades } from "@/modules/reposicao/dominio/textos";
import type { EnvioDetalhado } from "@/modules/reposicao/envios";
import { agirNoEnvio, buscarEnvio, type AcaoNoEnvio } from "./apiDoEnvio";
import { DialogoDoEnvio } from "./DialogoDoEnvio";
import type { DadosDoMovimentoDoEnvio, ModoDoDialogoDoEnvio } from "./movimentoDoEnvio";

type Carga =
  | { situacao: "CARREGANDO" }
  | { situacao: "ERRO"; mensagem: string }
  | { situacao: "NAO_ENCONTRADO" }
  | { situacao: "PRONTO"; envio: EnvioDetalhado; podeAgir: boolean };

type Tom = "critical" | "warning" | "success" | "info" | "primary" | "neutral";

const TOM_DA_SITUACAO: Record<EnvioDetalhado["situacao"], Tom> = {
  A_AGENDAR: "warning",
  AGENDADO: "info",
  A_CAMINHO: "primary",
  RECEBENDO: "primary",
  DISPONIVEL: "success",
  CANCELADO: "neutral",
};

const ROTULO_DO_MODO_DE_ENVIO: Record<ModoEnvio, string> = {
  COLETA: "Coleta pelo Mercado Livre",
  ENTREGA_PROPRIA: "Entrega própria",
};

const FRASE_DO_DIA_AGENDADO: Record<ModoEnvio, string> = {
  COLETA: "Dia em que o Mercado Livre busca a carga.",
  ENTREGA_PROPRIA: "Dia em que você entrega no centro de distribuição.",
};

const COLUNAS_DOS_ITENS = "xl:grid-cols-[minmax(0,1fr)_180px_100px_100px_120px]";

const FRASE_FIXA = "O Skubo não cria o envio nem agenda no Mercado Livre. Faça isso no painel do Mercado Livre e conte aqui o que ficou marcado.";

const formatoDoDia = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });
const formatoDaHora = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });

function dataEHora(iso: string): string {
  const quando = new Date(iso);
  if (Number.isNaN(quando.getTime())) return "-";
  return `${formatoDoDia.format(quando)} às ${formatoDaHora.format(quando)}`;
}

function diaLegivel(dia: string | null): string {
  return dia && ehDia(dia) ? diaComSemana(dia) : "-";
}

function quandoEmDias(hoje: string, dia: string, passado: string): string {
  const dias = diasEntre(hoje, dia);
  if (dias === 0) return "Hoje";
  if (dias === 1) return "Amanhã";
  if (dias === -1) return `${passado} ontem`;
  return dias > 0 ? `Daqui a ${dias} dias` : `${passado} há ${-dias} dias`;
}

function tomDoLimite(hoje: string, limite: string): StatCardStatus {
  if (limite < hoje) return "destructive";
  return limite === hoje ? "warning" : "neutral";
}

interface BlocoDeData {
  chave: string;
  rotulo: string;
  dia: string | null;
  frase: string;
  contar: boolean;
  passado?: string;
  tom: StatCardStatus;
}

function prazosDoEnvio(envio: EnvioDetalhado): BlocoDeData[] {
  const aberto = envio.acoes.cancelar;
  const faltaAgendar = envio.situacao === "A_AGENDAR";
  const faltaDespachar = faltaAgendar || envio.situacao === "AGENDADO";
  return [
    {
      chave: "agendar-ate",
      rotulo: "Agendar até",
      dia: envio.agendarAte,
      frase: "Último dia para pedir a agenda.",
      contar: faltaAgendar,
      tom: faltaAgendar ? tomDoLimite(envio.hoje, envio.agendarAte) : "neutral",
    },
    {
      chave: "despachar-ate",
      rotulo: "Despachar até",
      dia: envio.despacharAte,
      frase: "Último dia para a carga sair.",
      contar: faltaDespachar,
      tom: faltaDespachar ? tomDoLimite(envio.hoje, envio.despacharAte) : "neutral",
    },
    {
      chave: "disponivel-ate",
      rotulo: "Disponível até",
      dia: envio.disponivelAte,
      frase: "A carga precisa estar liberada no Full.",
      contar: aberto,
      tom: "neutral",
    },
    {
      chave: "acaba",
      rotulo: "Acaba",
      dia: envio.rupturaPrevista,
      frase: "Primeiro dia sem estoque no Full.",
      contar: aberto,
      passado: "Acabou",
      tom: "neutral",
    },
  ];
}

function marcosDoEnvio(envio: EnvioDetalhado): BlocoDeData[] {
  const marcos: BlocoDeData[] = [];
  if (envio.dataAgendada) {
    marcos.push({ chave: "agendado-para", rotulo: "Agendado para", dia: envio.dataAgendada, frase: FRASE_DO_DIA_AGENDADO[envio.modoEnvio], contar: false, tom: "neutral" });
  }
  if (envio.dataDespacho) {
    marcos.push({ chave: "saiu-em", rotulo: "Saiu em", dia: envio.dataDespacho, frase: "Dia em que a carga saiu do galpão.", contar: false, tom: "neutral" });
  }
  if (envio.chegadaPrevista) {
    marcos.push({
      chave: "chega-ate",
      rotulo: "Chega até",
      dia: envio.chegadaPrevista,
      frase: "Previsão de quando fica disponível no Full.",
      contar: false,
      tom: envio.alerta ? "warning" : "neutral",
    });
  }
  return marcos;
}

function GradeDeDatas({ titulo, blocos, hoje }: { titulo: string; blocos: BlocoDeData[]; hoje: string }) {
  return (
    <section aria-label={titulo} className="space-y-2">
      <h2 className="text-sm font-semibold text-foreground">{titulo}</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {blocos.map((bloco) => {
          const dia = bloco.dia !== null && ehDia(bloco.dia) ? bloco.dia : null;
          const quando = bloco.contar && dia && ehDia(hoje) ? `${quandoEmDias(hoje, dia, bloco.passado ?? "Venceu")}. ` : "";
          return (
            <div key={bloco.chave} className="min-w-0" data-testid={`envio-${bloco.chave}`}>
              <StatCard size="sm" className="h-full" label={bloco.rotulo} value={diaLegivel(bloco.dia)} note={`${quando}${bloco.frase}`} status={bloco.tom} />
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Dado({ rotulo, valor, testId }: { rotulo: string; valor: string; testId?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd className="mt-0.5 break-words text-sm font-medium text-foreground" data-testid={testId}>
        {valor}
      </dd>
    </div>
  );
}

function Moldura({ children, ocupada }: { children: React.ReactNode; ocupada?: boolean }) {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6" aria-busy={ocupada || undefined}>
      <Link href="/reposicao" className="inline-flex min-h-10 items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        Reposição
      </Link>
      {children}
    </div>
  );
}

export function PaginaDoEnvio({ envioId }: { envioId: string }) {
  const [carga, setCarga] = useState<Carga>({ situacao: "CARREGANDO" });
  const [dialogo, setDialogo] = useState<ModoDoDialogoDoEnvio | null>(null);
  const [confirmandoCancelar, setConfirmandoCancelar] = useState(false);
  const [reabrindo, setReabrindo] = useState(false);
  const alerta = useRef<HTMLDivElement>(null);
  const mostrarAlerta = useRef(false);

  const carregar = useCallback(async () => {
    try {
      const resposta = await buscarEnvio(envioId);
      setCarga({ situacao: "PRONTO", envio: resposta.envio, podeAgir: resposta.podeAgir });
    } catch (e) {
      if (e instanceof ErroApiOperacao && e.status === 404) {
        setCarga({ situacao: "NAO_ENCONTRADO" });
        return;
      }
      const mensagem = e instanceof ErroApiOperacao ? e.message : "Confira a conexão e tente de novo.";
      setCarga((atual) => (atual.situacao === "PRONTO" ? atual : { situacao: "ERRO", mensagem }));
    }
  }, [envioId]);

  useEffect(() => {
    setCarga({ situacao: "CARREGANDO" });
    carregar();
    window.addEventListener("focus", carregar);
    return () => window.removeEventListener("focus", carregar);
  }, [carregar]);

  useEffect(() => {
    if (!mostrarAlerta.current || carga.situacao !== "PRONTO") return;
    mostrarAlerta.current = false;
    alerta.current?.scrollIntoView({ block: "nearest" });
  }, [carga]);

  const agir = async (acao: AcaoNoEnvio) => {
    const resposta = await agirNoEnvio(envioId, acao);
    mostrarAlerta.current = Boolean(resposta.alerta);
    setCarga({ situacao: "PRONTO", envio: resposta.envio, podeAgir: resposta.podeAgir });
    return resposta;
  };

  const confirmarDialogo = async (dados: DadosDoMovimentoDoEnvio) => {
    if (dados.dataAgendada) {
      await agir({ acao: "agendar", dataAgendada: dados.dataAgendada, ...(dados.numeroEnvioMl !== undefined ? { numeroEnvioMl: dados.numeroEnvioMl } : {}) });
      toast.success(`Envio agendado para ${diaLegivel(dados.dataAgendada)}.`);
    } else if (dados.dataDespacho) {
      await agir({ acao: "despachar", dataDespacho: dados.dataDespacho });
      toast.success(`Despacho marcado em ${diaLegivel(dados.dataDespacho)}.`);
    }
    setDialogo(null);
  };

  const cancelar = async () => {
    try {
      await agir({ acao: "cancelar" });
      toast.success("Envio cancelado.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível cancelar o envio.");
    }
  };

  const reabrir = async () => {
    setReabrindo(true);
    try {
      await agir({ acao: "reabrir" });
      toast.success("O envio voltou para a fila de agendamento.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível voltar o envio para a fila.");
    } finally {
      setReabrindo(false);
    }
  };

  if (carga.situacao === "CARREGANDO") {
    return (
      <Moldura ocupada>
        <PageHeader title="Envio ao Full" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="envio-carregando">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 rounded-card" />
          ))}
        </div>
        <Skeleton className="h-36 w-full rounded-card" />
        <Skeleton className="h-64 w-full rounded-card" />
      </Moldura>
    );
  }

  if (carga.situacao === "NAO_ENCONTRADO") {
    return (
      <Moldura>
        <PageHeader title="Envio ao Full" />
        <EmptyState
          data-testid="envio-nao-encontrado"
          icon={PackageSearch}
          title="Envio não encontrado"
          description="Este envio não existe mais ou é de outra conta."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/reposicao">Voltar para a Reposição</Link>
            </Button>
          }
        />
      </Moldura>
    );
  }

  if (carga.situacao === "ERRO") {
    return (
      <Moldura>
        <PageHeader title="Envio ao Full" />
        <ErrorState data-testid="envio-erro" title="Não foi possível abrir o envio" description={carga.mensagem} onRetry={carregar} />
      </Moldura>
    );
  }

  const { envio, podeAgir } = carga;
  const aberto = envio.acoes.cancelar;
  const marcos = marcosDoEnvio(envio);
  const carregamento = `${emProdutos(envio.totais.produtos)}, ${emUnidades(envio.totais.planejadas)}`;
  const jaRecebe = envio.totais.recebidas > 0 || envio.situacao === "RECEBENDO" || envio.situacao === "DISPONIVEL";
  const proximoPasso = envio.situacao === "A_AGENDAR" ? "agendar" : "despachar";
  const historico = [...envio.historico].sort((a, b) => b.em.localeCompare(a.em));

  return (
    <Moldura>
      <PageHeader
        title={`Envio ao Full ${envio.numero}`}
        subtitle={`${carregamento} para o Full.`}
        actions={
          <>
            <StatusPill tone={TOM_DA_SITUACAO[envio.situacao]} data-testid="envio-situacao">
              {envio.rotuloDaSituacao}
            </StatusPill>
            {envio.tarefa && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/operacao?tarefa=${envio.tarefa.id}`} data-testid="envio-link-cartao">
                  <KanbanSquare aria-hidden="true" />
                  Ver o cartão no quadro
                </Link>
              </Button>
            )}
          </>
        }
      />

      {envio.textoDoAlerta && (
        <Alert ref={alerta} variant="warning" data-testid="envio-alerta">
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          <AlertDescription>{envio.textoDoAlerta}</AlertDescription>
        </Alert>
      )}

      <GradeDeDatas titulo="Prazos do envio" blocos={prazosDoEnvio(envio)} hoje={envio.hoje} />
      {marcos.length > 0 && <GradeDeDatas titulo="O que já ficou marcado" blocos={marcos} hoje={envio.hoje} />}

      {aberto && (
        <SectionCard title="Conte o que você já fez" data-testid="envio-acoes">
          <div className="space-y-3">
            {podeAgir ? (
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                {envio.acoes.agendar && (
                  <Button variant={proximoPasso === "agendar" ? "default" : "outline"} className="h-11 sm:h-9" onClick={() => setDialogo("agendar")} disabled={reabrindo}>
                    <CalendarCheck aria-hidden="true" />
                    Agendei
                  </Button>
                )}
                {envio.acoes.despachar && (
                  <Button variant={proximoPasso === "despachar" ? "default" : "outline"} className="h-11 sm:h-9" onClick={() => setDialogo("despachar")} disabled={reabrindo}>
                    <Truck aria-hidden="true" />
                    Despachei
                  </Button>
                )}
                {envio.acoes.reabrir && (
                  <Button variant="outline" className="h-11 sm:h-9" onClick={reabrir} disabled={reabrindo}>
                    {reabrindo ? <Loader2 className="animate-spin" aria-hidden="true" /> : <RotateCcw aria-hidden="true" />}
                    Voltar para a fila
                  </Button>
                )}
                {envio.acoes.cancelar && (
                  <Button variant="outline" className="h-11 text-destructive-text sm:h-9" onClick={() => setConfirmandoCancelar(true)} disabled={reabrindo}>
                    <XCircle aria-hidden="true" />
                    Cancelar envio
                  </Button>
                )}
              </div>
            ) : (
              <p className="text-sm text-foreground">Você pode ver este envio. Só quem edita tarefas marca o que foi feito.</p>
            )}
            <p className="max-w-[70ch] text-sm text-muted-foreground" data-testid="envio-frase-fixa">
              {FRASE_FIXA}
            </p>
          </div>
        </SectionCard>
      )}

      <SectionCard title="Dados do envio">
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          <Dado rotulo="Conta do Mercado Livre" valor={envio.contaMl ?? "-"} testId="envio-conta-ml" />
          <Dado rotulo="Número do envio no Mercado Livre" valor={envio.numeroEnvioMl ?? "-"} testId="envio-numero-ml" />
          <Dado rotulo="Modo de envio" valor={ROTULO_DO_MODO_DE_ENVIO[envio.modoEnvio] ?? "-"} testId="envio-modo" />
          <Dado rotulo="Carga planejada" valor={carregamento} />
          {jaRecebe && <Dado rotulo="Recebido pelo Mercado Livre" valor={`${emUnidades(envio.totais.recebidas)} de ${emUnidades(envio.totais.planejadas)}`} />}
          {envio.primeiroRecebimentoEm && <Dado rotulo="Começou a chegar em" valor={dataEHora(envio.primeiroRecebimentoEm)} />}
          {envio.ultimoRecebimentoEm && <Dado rotulo="Última chegada em" valor={dataEHora(envio.ultimoRecebimentoEm)} />}
          {envio.fechadoEm && <Dado rotulo="Fechado em" valor={dataEHora(envio.fechadoEm)} />}
        </dl>
      </SectionCard>

      <SectionCard title="Itens do envio" description={carregamento} contentClassName={envio.itens.length > 0 ? "p-0" : undefined} data-testid="envio-itens">
        {envio.itens.length === 0 ? (
          <EmptyState className="border-0 py-8" icon={PackageSearch} title="Este envio não tem itens" description="Os produtos saíram do envio ou ainda não entraram." />
        ) : (
          <>
            <div aria-hidden="true" className={cn("hidden gap-x-6 border-b border-border bg-accent px-5 py-2.5 text-xs font-medium text-muted-foreground xl:grid", COLUNAS_DOS_ITENS)}>
              <span>Produto</span>
              <span>SKU</span>
              <span className="text-right">Planejado</span>
              <span className="text-right">Recebido</span>
              <span>Zera no Full</span>
            </div>
            <ul className="divide-y divide-divider">
              {envio.itens.map((item) => (
                <li key={item.produtoId} className="px-5 py-3.5 xl:py-3" data-testid="envio-item">
                  <dl className={cn("grid grid-cols-3 gap-x-4 gap-y-2 xl:items-center xl:gap-x-6", COLUNAS_DOS_ITENS)}>
                    <div className="col-span-3 min-w-0 xl:col-span-1">
                      <dt className="sr-only">Produto</dt>
                      <dd className="break-words text-sm font-medium text-foreground">
                        <Link href={`/produtos/${item.produtoId}`} className="underline-offset-4 hover:underline">
                          {item.nome}
                        </Link>
                      </dd>
                    </div>
                    <div className="col-span-3 -mt-1.5 flex min-w-0 gap-1 text-xs text-muted-foreground xl:col-span-1 xl:mt-0 xl:text-sm">
                      <dt className="xl:sr-only">SKU</dt>
                      <dd className="min-w-0 break-words">{item.sku || "-"}</dd>
                    </div>
                    <div className="min-w-0 xl:text-right">
                      <dt className="text-xs text-muted-foreground xl:sr-only">Planejado</dt>
                      <dd className="text-sm tabular-nums text-foreground">{emUnidades(item.planejada)}</dd>
                    </div>
                    <div className="min-w-0 xl:text-right">
                      <dt className="text-xs text-muted-foreground xl:sr-only">Recebido</dt>
                      <dd className="text-sm tabular-nums text-foreground">{emUnidades(item.recebida)}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground xl:sr-only">Zera no Full</dt>
                      <dd className="text-sm tabular-nums text-foreground">{diaLegivel(item.ruptura)}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          </>
        )}
      </SectionCard>

      <SectionCard title="Histórico" data-testid="envio-historico">
        {envio.historico.length === 0 ? (
          <EmptyState className="border-0 py-8" icon={History} title="Nada registrado ainda" description="O que o Beto e a equipe fizerem neste envio aparece aqui." />
        ) : (
          <ol className="space-y-4">
            {historico.map((evento) => (
              <li key={evento.id} className="flex gap-3" data-testid="envio-evento">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-border" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="break-words text-sm text-foreground">{evento.texto}</p>
                  <time dateTime={evento.em} className="text-xs text-muted-foreground">
                    {dataEHora(evento.em)}
                  </time>
                </div>
              </li>
            ))}
          </ol>
        )}
      </SectionCard>

      <DialogoDoEnvio
        modo={dialogo}
        modoEnvio={envio.modoEnvio}
        hoje={envio.hoje}
        inicial={{ dataAgendada: envio.dataAgendada, numeroEnvioMl: envio.numeroEnvioMl }}
        aoCancelar={() => setDialogo(null)}
        aoConfirmar={confirmarDialogo}
      />
      <ConfirmDialog
        open={confirmandoCancelar}
        onOpenChange={setConfirmandoCancelar}
        title="Cancelar este envio?"
        description="O cartão sai do quadro. Se os produtos continuarem precisando ir ao Full, o Beto abre outro cartão em alguns dias."
        confirmLabel="Sim, cancelar"
        cancelLabel="Manter envio"
        onConfirm={cancelar}
      />
    </Moldura>
  );
}
