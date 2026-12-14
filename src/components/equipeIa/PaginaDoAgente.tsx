"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import type { PaginaDoAgente as DadosDaPagina } from "@/modules/equipeIa/paginaDoAgente";
import { ControlesDoAgente } from "./ControlesDoAgente";
import { FormaDoEstado, TEXTO_DO_ESTADO } from "./EstadoDoAgente";
import { MenuEquipe } from "./MenuEquipe";
import { formatarMinutos, haQuanto } from "./PaineisDaSala";
import { GraficoDoMes } from "./sala/GraficoDoMes";
import { reais } from "./sala/Graficos";

function Cartao({ titulo, id, auxiliar, children, className }: { titulo: string; id: string; auxiliar?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={cn("rounded-card border border-border/80 bg-card shadow-card", className)}>
      <div className="flex items-baseline justify-between gap-3 px-5 pt-4">
        <h2 id={id} className="font-display text-base font-semibold text-foreground">
          {titulo}
        </h2>
        {auxiliar && <span className="text-[13px] text-muted-foreground">{auxiliar}</span>}
      </div>
      {children}
    </section>
  );
}

function porcentagem(fracao: number | null): string {
  return fracao === null ? "-" : `${Math.round(fracao * 100)}%`;
}

function horaDoDia(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}

const TOM = { ok: "text-success-text", ajuste: "text-warning-text", recusa: "text-destructive-text" } as const;

export function PaginaDoAgente({ agente }: { agente: string }) {
  const [dados, setDados] = useState<DadosDaPagina | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const resposta = await fetch(`/api/equipe-ia/agentes/${agente}`, { cache: "no-store" }).catch(() => null);
    const corpo = resposta ? await resposta.json().catch(() => ({})) : {};
    if (!resposta?.ok) return setErro(corpo.error ?? "Não consegui abrir a página do agente.");
    setErro(null);
    setDados(corpo as DadosDaPagina);
  }, [agente]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  if (erro && !dados) return <ErrorState title="Não abriu a página do agente" description={erro} onRetry={carregar} />;
  if (!dados) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-36 w-full rounded-card" />
        <Skeleton className="h-64 w-full rounded-card" />
      </div>
    );
  }

  const { agente: a } = dados;
  const naEquipe = a.disponivel && a.noPlano;
  const ehNina = a.id === "nina";
  const alternarAprendizado = async (id: string, ativa: boolean) => {
    const resposta = await fetch(`/api/equipe-ia/aprendizados/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ativa }) });
    if (resposta.ok) setDados((atual) => (atual ? { ...atual, aprendizados: atual.aprendizados.map((x) => (x.id === id ? { ...x, ativa } : x)) } : atual));
  };
  const numeros = [
    { rotulo: ehNina ? "Respondidas hoje" : "Feitos hoje", valor: String(dados.hoje.feitos), nota: null },
    ...(ehNina ? [{ rotulo: "Tempo até a resposta", valor: dados.hoje.medianaMin === null ? "-" : formatarMinutos(dados.hoje.medianaMin), nota: "mediana de hoje" }] : []),
    { rotulo: "Aprovadas sem mudança", valor: porcentagem(dados.hoje.semMudanca30), nota: "nos últimos 30 dias" },
    ...(dados.hoje.custoCentavos !== null ? [{ rotulo: "Custo de IA hoje", valor: reais(dados.hoje.custoCentavos), nota: "estimado pelos tokens" }] : []),
  ];

  return (
    <div className="space-y-4">
      <MenuEquipe />
      <Link href="/equipe-ia" className="inline-flex min-h-[40px] items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ChevronLeft className="h-4 w-4" /> Sala de comando
      </Link>

      <section className="grid gap-5 rounded-card border border-border/80 bg-card p-5 shadow-card lg:grid-cols-[minmax(0,1fr)_340px]" aria-labelledby="titulo-pagina-agente">
        <div className="flex min-w-0 gap-4">
          <span aria-hidden className={cn("grid h-14 w-14 shrink-0 place-items-center rounded-2xl font-display text-2xl font-bold", naEquipe ? "text-white" : "border border-dashed border-muted-foreground/60 bg-muted text-muted-foreground")} style={naEquipe ? { background: a.cor } : undefined}>
            {a.nome.slice(0, 1)}
          </span>
          <div className="min-w-0">
            <h1 id="titulo-pagina-agente" className="font-display text-[26px] font-semibold leading-tight text-foreground">
              {a.nome}
            </h1>
            <p className="text-sm text-muted-foreground">{a.papel}</p>
            <p className="mt-2 max-w-[62ch] text-sm text-foreground">{a.faz}</p>
            {a.estado ? (
              <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-foreground">
                <FormaDoEstado estado={a.estado} /> {a.trabalhoAtual ? `Trabalhando agora: ${a.trabalhoAtual}` : TEXTO_DO_ESTADO[a.estado]}
              </p>
            ) : a.disponivel && !a.noPlano ? (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <p className="text-sm font-medium text-foreground">{a.planoQueInclui ? `Vem no plano ${a.planoQueInclui}.` : "Não vem no plano da loja."}</p>
                <Link href="/equipe-ia/planos" className="inline-flex min-h-[40px] items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
                  Ver os planos
                </Link>
              </div>
            ) : (
              <p className="mt-2 text-sm font-medium text-muted-foreground">Chega em breve.</p>
            )}
          </div>
        </div>
        {naEquipe && a.id !== "kubo" && <ControlesDoAgente agente={a} podeConfigurar={dados.podeConfigurar} progresso={a.progresso} aoMudar={carregar} />}
      </section>

      {!naEquipe ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Cartao titulo="O que encontraria hoje" id="titulo-encontraria">
            <p className="px-5 pb-5 pt-2 text-sm text-foreground">{dados.encontraria ?? "Nada a apontar na loja hoje."}</p>
          </Cartao>
          <Cartao titulo="O que nunca vai fazer sem você" id="titulo-nunca">
            <p className="px-5 pb-5 pt-2 text-sm text-foreground">{a.nunca}</p>
          </Cartao>
        </div>
      ) : (
        <>
          <section aria-label="Hoje" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {numeros.map((n) => (
              <div key={n.rotulo} className="rounded-card border border-border/80 bg-card p-4 shadow-card">
                <p className="text-[13px] text-muted-foreground">{n.rotulo}</p>
                <p className="font-display text-2xl font-semibold tabular-nums text-foreground">{n.valor}</p>
                {n.nota && <p className="text-xs text-muted-foreground">{n.nota}</p>}
              </div>
            ))}
          </section>

          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
            <div className="min-w-0 space-y-4">
              <Cartao titulo="Últimos 30 dias" id="titulo-mes" auxiliar="barras: feitos; linha: aprovadas sem mudança">
                <GraficoDoMes serie={dados.serie} cor={a.cor} rotulo={ehNina ? "Respondidas" : "Feitos"} />
              </Cartao>
              <Cartao titulo="Decisões recentes" id="titulo-decisoes" auxiliar={<Link href="/equipe-ia/aprovacoes" className="text-primary underline-offset-4 hover:underline">Ver aprovações</Link>}>
                {dados.decisoes.length === 0 ? (
                  <p className="px-5 pb-5 pt-2 text-sm text-muted-foreground">Nenhuma decisão ainda. Quando você aprovar ou recusar algo, o resultado aparece aqui.</p>
                ) : (
                  <ul className="divide-y divide-divider px-5 pb-2 pt-1">
                    {dados.decisoes.map((d) => (
                      <li key={d.id} className="py-3 text-sm">
                        <p className="text-foreground">{d.titulo}</p>
                        <p className="mt-0.5 text-[13px]">
                          <span className={cn("font-medium", TOM[d.resultado.tom])}>{d.resultado.texto}</span>
                          <span className="text-muted-foreground"> {haQuanto(d.em)}</span>
                        </p>
                        {d.motivo && <p className="mt-0.5 text-[13px] text-muted-foreground">Motivo: {d.motivo}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </Cartao>
            </div>
            <div className="min-w-0 space-y-4">
              <Cartao titulo="O que nunca faz sem você" id="titulo-nunca">
                <p className="px-5 pb-5 pt-2 text-sm text-foreground">{a.nunca}</p>
              </Cartao>
              <Cartao titulo="Limites e rotina" id="titulo-limites">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 px-5 pb-5 pt-3 text-sm">
                  {dados.limites && a.id !== "kubo" && (
                    <div className="flex flex-col">
                      <dt className="order-2 text-[12.5px] text-muted-foreground">por dia, no Faz com limite</dt>
                      <dd className="order-1 font-semibold tabular-nums text-foreground">{dados.limites.porDia === null ? "sem limite" : dados.limites.porDia}</dd>
                    </div>
                  )}
                  {dados.rotinas.map((r) => (
                    <div key={r.titulo} className="flex flex-col">
                      <dt className="order-2 text-[12.5px] text-muted-foreground">{r.titulo}</dt>
                      <dd className="order-1 font-semibold text-foreground">{r.ativa ? r.quando : "parada"}</dd>
                    </div>
                  ))}
                  <div className="flex flex-col">
                    <dt className="order-2 text-[12.5px] text-muted-foreground">horário de silêncio</dt>
                    <dd className="order-1 font-semibold tabular-nums text-foreground">{dados.silencio ? `${horaDoDia(dados.silencio.inicioMin)} às ${horaDoDia(dados.silencio.fimMin)}` : "sem silêncio"}</dd>
                  </div>
                  {dados.fatiaPercentual !== null && (
                    <div className="flex flex-col">
                      <dt className="order-2 text-[12.5px] text-muted-foreground">fatia do orçamento da equipe</dt>
                      <dd className="order-1 font-semibold tabular-nums text-foreground">{dados.fatiaPercentual}%</dd>
                    </div>
                  )}
                </dl>
              </Cartao>
              {a.id !== "kubo" && (
                <Cartao titulo="O que você ensinou" id="titulo-ensinou">
                  {dados.aprendizados.length === 0 ? (
                    <p className="px-5 pb-5 pt-2 text-sm text-muted-foreground">Nenhuma regra ainda. Ao ajustar uma resposta, marque &quot;usar sempre&quot; ou escreva uma regra em Personalizar.</p>
                  ) : (
                    <ul className="divide-y divide-divider px-5 pb-2 pt-1">
                      {dados.aprendizados.map((x) => (
                        <li key={x.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                          <span className={cn("min-w-0", x.ativa ? "text-foreground" : "text-muted-foreground line-through")}>{x.regra}</span>
                          <Switch checked={x.ativa} disabled={!dados.podeConfigurar} onCheckedChange={(ativa) => alternarAprendizado(x.id, ativa)} aria-label={x.ativa ? "Regra ligada" : "Regra desligada"} />
                        </li>
                      ))}
                    </ul>
                  )}
                </Cartao>
              )}
              {dados.custoCiclo && (
                <Cartao titulo="Custo neste ciclo" id="titulo-custo">
                  <div className="space-y-1 px-5 pb-5 pt-2 text-sm">
                    <p className="text-foreground">
                      <strong className="font-semibold tabular-nums">{reais(dados.custoCiclo.centavos)}</strong> de IA, dentro da fatia de <span className="tabular-nums">{reais(dados.custoCiclo.fatiaCentavos)}</span>.
                    </p>
                    {dados.custoCiclo.cacheFracao !== null && <p className="text-muted-foreground">{porcentagem(dados.custoCiclo.cacheFracao)} da entrada lida do cache.</p>}
                  </div>
                </Cartao>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
