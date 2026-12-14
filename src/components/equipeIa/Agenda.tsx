"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { AgendaDaSemana, SituacaoNaAgenda } from "@/modules/equipeIa/agendaDaSemana";
import { MenuEquipe } from "./MenuEquipe";

const SITUACAO: Record<SituacaoNaAgenda, { texto: string; classe: string }> = {
  FEITA: { texto: "Feita", classe: "bg-success/10 text-success-text" },
  EM_ANDAMENTO: { texto: "Em andamento", classe: "bg-primary/10 text-primary" },
  FALHOU: { texto: "Falhou", classe: "bg-destructive/10 text-destructive-text" },
  NAO_RODOU: { texto: "Não rodou", classe: "bg-muted text-muted-foreground" },
  PREVISTA: { texto: "", classe: "" },
};

const DIAS = [
  [1, "Seg"],
  [2, "Ter"],
  [3, "Qua"],
  [4, "Qui"],
  [5, "Sex"],
  [6, "Sáb"],
  [0, "Dom"],
] as const;

const O_QUE: Array<[string, string]> = [
  ["parados", "Produtos parados"],
  ["acabando", "Produtos que vão acabar"],
  ["margem_negativa", "Anúncios com margem negativa"],
  ["sem_resposta", "Perguntas sem resposta"],
  ["reclamacoes", "Reclamações abertas"],
  ["ads_sem_lucro", "Ads sem lucro"],
];

interface Previa {
  titulo: string;
  nomeAgente: string;
  quando: string;
  gastoTexto: string;
}

interface Entendida {
  item: string;
  parametro: number | null;
  dias: number[];
  horaMin: number;
}

function hora(minutos: number): string {
  return `${Math.floor(minutos / 60)}h${minutos % 60 ? String(minutos % 60).padStart(2, "0") : ""}`;
}

function deslocar(data: string, dias: number): string {
  return new Date(new Date(`${data}T15:00:00Z`).getTime() + dias * 86_400_000).toISOString().slice(0, 10);
}

function NovaRotina({ aberta, aoFechar, aoSalvar }: { aberta: boolean; aoFechar: () => void; aoSalvar: () => void }) {
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [entendida, setEntendida] = useState<Entendida | null>(null);
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [naoEntendi, setNaoEntendi] = useState(false);
  const [formulario, setFormulario] = useState<Entendida>({ item: "parados", parametro: 60, dias: [1], horaMin: 8 * 60 });

  const limpar = () => {
    setTexto("");
    setEntendida(null);
    setPrevia(null);
    setNaoEntendi(false);
  };

  const entender = async () => {
    setOcupado(true);
    const resposta = await fetch("/api/equipe-ia/rotinas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto }) });
    const corpo = await resposta.json().catch(() => ({}));
    setOcupado(false);
    if (!resposta.ok) return toast.error(corpo.error ?? "Não consegui entender agora.");
    setEntendida(corpo.entendida);
    setPrevia(corpo.previa);
    setNaoEntendi(!corpo.entendida);
  };

  const salvar = async (dados: Entendida) => {
    setOcupado(true);
    const resposta = await fetch("/api/equipe-ia/rotinas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ salvar: dados }) });
    const corpo = await resposta.json().catch(() => ({}));
    setOcupado(false);
    if (!resposta.ok) return toast.error(corpo.error ?? "Não consegui salvar.");
    toast.success(`Rotina salva: ${corpo.previa.titulo}, ${corpo.previa.quando.toLowerCase()}.`);
    limpar();
    aoSalvar();
  };

  return (
    <Dialog open={aberta} onOpenChange={(valor) => { if (!valor) { limpar(); aoFechar(); } }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Nova rotina da loja</DialogTitle>
          <DialogDescription>Escreva o que quer receber e quando. A equipe monta o relatório por código, sem gastar crédito.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <label className="block text-sm">
            <span className="text-foreground">O que e quando</span>
            <textarea
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value.slice(0, 300));
                setEntendida(null);
                setPrevia(null);
                setNaoEntendi(false);
              }}
              rows={3}
              placeholder="Toda segunda me mostra o que está parado há 60 dias"
              className="mt-1 w-full rounded-lg border border-input bg-background p-3 text-sm text-foreground"
            />
          </label>
          {!previa && !naoEntendi && (
            <button type="button" onClick={entender} disabled={ocupado || texto.trim().length < 3} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {ocupado && <Loader2 className="h-4 w-4 animate-spin" />} Entender
            </button>
          )}
          {previa && entendida && (
            <div className="rounded-xl border border-border bg-muted/40 p-4 text-sm" aria-live="polite">
              <p className="font-semibold text-foreground">{previa.titulo}</p>
              <p className="text-muted-foreground">
                {previa.nomeAgente} manda: {previa.quando.toLowerCase()}.
              </p>
              <p className="mt-1 text-muted-foreground">{previa.gastoTexto}</p>
              <button type="button" onClick={() => salvar(entendida)} disabled={ocupado} className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                {ocupado && <Loader2 className="h-4 w-4 animate-spin" />} Salvar rotina
              </button>
            </div>
          )}
          {naoEntendi && (
            <div className="space-y-3 rounded-xl border border-border p-4 text-sm" aria-live="polite">
              <p className="text-foreground">Não entendi. Escolha aqui:</p>
              <label className="block">
                <span className="text-muted-foreground">O que</span>
                <select value={formulario.item} onChange={(e) => setFormulario({ ...formulario, item: e.target.value, parametro: e.target.value === "parados" ? 60 : e.target.value === "acabando" ? 7 : null })} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3">
                  {O_QUE.map(([valor, rotulo]) => (
                    <option key={valor} value={valor}>
                      {rotulo}
                    </option>
                  ))}
                </select>
              </label>
              <fieldset>
                <legend className="text-muted-foreground">Dias</legend>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {DIAS.map(([dia, rotulo]) => {
                    const marcado = formulario.dias.includes(dia);
                    return (
                      <button
                        key={dia}
                        type="button"
                        aria-pressed={marcado}
                        onClick={() => setFormulario({ ...formulario, dias: marcado ? formulario.dias.filter((d) => d !== dia) : [...formulario.dias, dia] })}
                        className={cn("min-h-[40px] rounded-lg border px-3", marcado ? "border-primary bg-primary/10 font-semibold text-primary" : "border-border text-foreground")}
                      >
                        {rotulo}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              <label className="block">
                <span className="text-muted-foreground">Hora</span>
                <input type="time" value={`${String(Math.floor(formulario.horaMin / 60)).padStart(2, "0")}:${String(formulario.horaMin % 60).padStart(2, "0")}`} onChange={(e) => { const [h, m] = e.target.value.split(":").map(Number); setFormulario({ ...formulario, horaMin: (h || 0) * 60 + (m || 0) }); }} className="mt-1 h-11 rounded-lg border border-input bg-background px-3" />
              </label>
              <p className="text-muted-foreground">Custa 0 créditos: o relatório é feito por código.</p>
              <button type="button" onClick={() => salvar(formulario)} disabled={ocupado || formulario.dias.length === 0} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                {ocupado && <Loader2 className="h-4 w-4 animate-spin" />} Salvar rotina
              </button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function Agenda() {
  const [semana, setSemana] = useState<string | null>(null);
  const [dados, setDados] = useState<AgendaDaSemana | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [nova, setNova] = useState(false);

  const carregar = useCallback(async () => {
    const resposta = await fetch(`/api/equipe-ia/agenda${semana ? `?semana=${semana}` : ""}`, { cache: "no-store" });
    const corpo = await resposta.json().catch(() => ({}));
    if (!resposta.ok) return setErro(corpo.error ?? "Não consegui abrir a agenda.");
    setDados(corpo);
    setErro(null);
  }, [semana]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const apagar = async (id: string, titulo: string) => {
    if (!window.confirm(`Apagar a rotina "${titulo}"?`)) return;
    const resposta = await fetch(`/api/equipe-ia/rotinas/${id}`, { method: "DELETE" });
    if (!resposta.ok) return toast.error("Não consegui apagar.");
    toast.success("Rotina apagada.");
    carregar();
  };

  if (erro && !dados) return <ErrorState title="Não abriu a agenda" description={erro} onRetry={carregar} />;
  if (!dados) return <Skeleton className="h-96 w-full rounded-card" />;

  return (
    <div className="space-y-5">
      <MenuEquipe />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[28px] font-semibold leading-tight tracking-[-0.02em] text-foreground">Agenda da equipe</h1>
          <p className="mt-1 max-w-[62ch] text-sm text-muted-foreground">A rotina de cada agente e as tarefas que vieram deles, na mesma semana.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-border">
            <button type="button" aria-label="Semana anterior" onClick={() => setSemana(deslocar(dados.inicio, -7))} className="grid h-11 w-11 place-items-center text-foreground hover:bg-muted">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setSemana(null)} className="min-h-[44px] px-3 text-sm font-medium text-foreground hover:bg-muted">
              Esta semana
            </button>
            <button type="button" aria-label="Próxima semana" onClick={() => setSemana(deslocar(dados.inicio, 7))} className="grid h-11 w-11 place-items-center text-foreground hover:bg-muted">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {dados.podeConfigurar && (
            <button type="button" onClick={() => setNova(true)} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">
              <Plus className="h-4 w-4" /> Nova rotina
            </button>
          )}
        </div>
      </div>

      <section aria-label="Semana" className="min-w-0 overflow-hidden rounded-card border border-border/80 bg-card shadow-card">
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[880px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="w-[170px] px-4 py-3 text-left text-[13px] font-medium text-muted-foreground">
                  Agente
                </th>
                {dados.dias.map((dia) => (
                  <th key={dia.data} scope="col" className={cn("px-2 py-3 text-left text-[13px] font-medium", dia.hoje ? "text-primary" : "text-muted-foreground")}>
                    {dia.rotulo}
                    {dia.hoje && <span className="sr-only">, hoje</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {dados.linhas.map((linha) => (
                <tr key={linha.agente} className="border-b border-divider align-top last:border-0">
                  <th scope="row" className="px-4 py-3 text-left font-normal">
                    <Link href={`/equipe-ia/agentes/${linha.agente}`} className="flex items-center gap-2.5 hover:underline">
                      <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] font-display text-[13px] font-bold text-white" style={{ background: linha.cor }}>
                        {linha.nome.slice(0, 1)}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-semibold text-foreground">{linha.nome}</span>
                        <span className="block truncate text-xs text-muted-foreground">{linha.papel}</span>
                      </span>
                    </Link>
                  </th>
                  {linha.dias.map((ocorrencias, indice) => (
                    <td key={dados.dias[indice].data} className={cn("px-2 py-3", dados.dias[indice].hoje && "bg-primary/[0.04]")}>
                      <ul className="space-y-1.5">
                        {ocorrencias.map((o) => (
                          <li key={o.rotinaId} className={cn("rounded-lg border px-2 py-1.5 text-xs", o.daLoja ? "border-dashed border-primary/40" : "border-border/80")}>
                            <span className="block font-medium text-foreground">
                              {o.hora} {o.titulo}
                            </span>
                            {SITUACAO[o.situacao].texto && <span className={cn("mt-1 inline-block rounded-full px-1.5 py-0.5 text-[11px] font-medium", SITUACAO[o.situacao].classe)}>{SITUACAO[o.situacao].texto}</span>}
                            {o.daLoja && <span className="ml-1 text-[11px] text-muted-foreground">da loja</span>}
                          </li>
                        ))}
                      </ul>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="titulo-rotinas-loja" className="rounded-card border border-border/80 bg-card p-5 shadow-card">
          <h2 id="titulo-rotinas-loja" className="font-display text-base font-semibold text-foreground">
            Rotinas da loja ({dados.rotinasDaLoja.length} de 10)
          </h2>
          {dados.rotinasDaLoja.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Nenhuma ainda. Em Nova rotina, escreva algo como "toda segunda me mostra o que está parado há 60 dias".</p>
          ) : (
            <ul className="mt-3 divide-y divide-divider text-sm">
              {dados.rotinasDaLoja.map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">{r.titulo}</p>
                    <p className="text-muted-foreground">
                      {r.agenteNome}, {r.quando.toLowerCase()}. {r.gastoTexto}
                    </p>
                  </div>
                  {dados.podeConfigurar && (
                    <button type="button" aria-label={`Apagar a rotina ${r.titulo}`} onClick={() => apagar(r.id, r.titulo)} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {dados.silencio && (
            <p className="mt-4 rounded-lg bg-muted px-3 py-2 text-[13px] text-muted-foreground">
              Horário de silêncio: das {hora(dados.silencio.inicioMin)} às {hora(dados.silencio.fimMin)} ninguém chama você. As rotinas desse horário esperam o fim do silêncio; só reclamação com prazo curto avisa na hora.
            </p>
          )}
        </section>

        <section aria-labelledby="titulo-tarefas-equipe" className="rounded-card border border-border/80 bg-card p-5 shadow-card">
          <h2 id="titulo-tarefas-equipe" className="font-display text-base font-semibold text-foreground">
            Tarefas que vieram dos agentes
          </h2>
          {dados.tarefas.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Nenhuma tarefa aberta pela equipe.</p>
          ) : (
            <ul className="mt-3 divide-y divide-divider text-sm">
              {dados.tarefas.map((t) => (
                <li key={t.id} className="py-2.5">
                  <p className={cn("font-medium", t.concluida ? "text-muted-foreground line-through" : "text-foreground")}>{t.titulo}</p>
                  <p className="text-muted-foreground">
                    {[t.agenteNome ? `de ${t.agenteNome}` : null, t.responsavel ? `com ${t.responsavel}` : null, t.prazo ? `até ${new Date(t.prazo).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" })}` : null].filter(Boolean).join(", ") || "sem responsável"}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <Link href="/operacao" className="mt-3 inline-flex min-h-[40px] items-center text-sm font-medium text-primary hover:underline">
            Abrir as tarefas da operação
          </Link>
        </section>
      </div>

      <NovaRotina aberta={nova} aoFechar={() => setNova(false)} aoSalvar={() => { setNova(false); carregar(); }} />
    </div>
  );
}
