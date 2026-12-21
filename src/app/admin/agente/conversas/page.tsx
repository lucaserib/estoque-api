"use client";

import { useCallback, useEffect, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { SelectNativo } from "@/components/ui/native-select";
import { Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { DialogoAcaoAdmin, PainelAdmin, chamarAdmin } from "@/components/admin/ui";
import { formatRelativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Sessao {
  id: string;
  origem: string;
  iniciadaEm: string;
  ultimaAtividadeEm: string;
  concluidaEm: string | null;
  percentualInicial: number;
  percentualFinal: number | null;
  conta: { email: string | null; name: string | null };
  autor: { email: string | null; name: string | null; role: string };
  _count: { mensagens: number; alteracoes: number };
}

interface Alteracao {
  id: string;
  propostaId: string;
  tipoPergunta: string;
  alvoTipo: string;
  antes: unknown;
  depois: unknown;
  status: string;
  interpretadoPor: string;
  confianca: number;
  versaoPrompt: string | null;
  textoCliente: string | null;
  corrigidaEm: string | null;
  desfeitaPor: string | null;
  createdAt: string;
}

interface Detalhe extends Sessao {
  mensagens: Array<{ id: string; autor: string; tipo: string; conteudo: string; canal: string | null; createdAt: string }>;
  alteracoes: Alteracao[];
  chamados: Array<{ id: string; assunto: string; status: string; respostaAdmin: string | null }>;
}

const TOM_STATUS: Record<string, "success" | "info" | "warning" | "critical" | "neutral"> = {
  APLICADA: "success",
  PROPOSTA: "info",
  DESCARTADA: "neutral",
  DESFEITA: "warning",
};

export default function ConversasAgentePage() {
  const [busca, setBusca] = useState("");
  const [concluida, setConcluida] = useState("");
  const [comChamado, setComChamado] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [lista, setLista] = useState<{ total: number; sessoes: Sessao[]; porPagina: number } | null>(null);
  const [aberta, setAberta] = useState<Detalhe | null>(null);
  const [desfazendo, setDesfazendo] = useState<string | null>(null);

  const carregar = useCallback(() => {
    setLista(null);
    const parametros = new URLSearchParams({ pagina: String(pagina), ...(busca ? { busca } : {}), ...(concluida ? { concluida } : {}), ...(comChamado ? { comChamado: "sim" } : {}) });
    fetch(`/api/admin/agente/conversas?${parametros}`)
      .then((r) => (r.ok ? r.json() : { total: 0, sessoes: [], porPagina: 25 }))
      .then(setLista);
  }, [busca, concluida, comChamado, pagina]);

  useEffect(() => {
    const espera = setTimeout(carregar, 250);
    return () => clearTimeout(espera);
  }, [carregar]);

  const abrir = async (id: string) => {
    const resposta = await fetch(`/api/admin/agente/conversas/${id}`);
    if (resposta.ok) setAberta(await resposta.json());
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <PainelAdmin titulo="Conversas">
        <div className="mb-3 flex flex-wrap gap-2">
          <Input placeholder="Conta, nome ou e-mail" value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(1); }} className="max-w-xs" />
          <SelectNativo value={concluida} onChange={(e) => { setConcluida(e.target.value); setPagina(1); }}>
            <option value="">Todas</option>
            <option value="sim">Concluídas</option>
            <option value="nao">Em aberto</option>
          </SelectNativo>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={comChamado} onCheckedChange={(marcado) => { setComChamado(marcado === true); setPagina(1); }} />
            Com chamado
          </label>
        </div>
        {!lista ? (
          <Skeleton className="h-64" />
        ) : lista.sessoes.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Nenhuma conversa.</p>
        ) : (
          <ul className="divide-y divide-divider">
            {lista.sessoes.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => abrir(s.id)} className={cn("w-full px-1 py-2.5 text-left hover:bg-muted/50", aberta?.id === s.id && "bg-primary/5")}>
                  <p className="truncate text-sm font-medium text-foreground">{s.conta.email ?? s.conta.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {s.autor.email} ({s.autor.role}) · {s.origem} · {formatRelativeTime(s.ultimaAtividadeEm)} · {s.percentualInicial}%
                    {s.percentualFinal !== null ? ` para ${s.percentualFinal}%` : ""} · {s._count.mensagens} mensagens · {s._count.alteracoes} alterações
                    {s.concluidaEm ? " · concluída" : ""}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
        {lista && lista.total > lista.porPagina && (
          <div className="mt-3 flex items-center justify-between text-sm">
            <Button size="sm" variant="outline" disabled={pagina === 1} onClick={() => setPagina((p) => p - 1)}>Anterior</Button>
            <span className="text-muted-foreground">Página {pagina} de {Math.ceil(lista.total / lista.porPagina)}</span>
            <Button size="sm" variant="outline" disabled={pagina * lista.porPagina >= lista.total} onClick={() => setPagina((p) => p + 1)}>Próxima</Button>
          </div>
        )}
      </PainelAdmin>

      <PainelAdmin titulo={aberta ? `Conversa de ${aberta.autor.email}` : "Transcrição"}>
        {!aberta ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Escolha uma conversa.</p>
        ) : (
          <div className="space-y-5">
            <ol className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
              {aberta.mensagens.map((m) => (
                <li key={m.id} className={cn("rounded-lg px-3 py-2 text-sm", m.autor === "CLIENTE" ? "ml-8 bg-primary/10" : m.autor === "SISTEMA" ? "bg-success/10" : "mr-8 bg-muted")}>
                  <p className="text-xs text-muted-foreground">
                    {m.autor} · {m.tipo}
                    {m.canal ? ` · ${m.canal}` : ""} · {new Date(m.createdAt).toLocaleString("pt-BR")}
                  </p>
                  <p className="whitespace-pre-wrap">{m.conteudo}</p>
                </li>
              ))}
            </ol>
            <div>
              <h3 className="mb-2 text-sm font-semibold">Alterações</h3>
              {aberta.alteracoes.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma alteração nesta conversa.</p>
              ) : (
                <ul className="space-y-2">
                  {aberta.alteracoes.map((a) => (
                    <li key={a.id} className="rounded-lg border border-border p-2.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill tone={TOM_STATUS[a.status] ?? "neutral"}>{a.status}</StatusPill>
                        <span className="font-medium">{a.tipoPergunta}</span>
                        <span className="text-muted-foreground">
                          {a.interpretadoPor} · confiança {Math.round(a.confianca * 100)}%{a.versaoPrompt ? ` · ${a.versaoPrompt}` : ""}
                          {a.corrigidaEm ? " · corrigida" : ""}
                        </span>
                        {a.status === "APLICADA" && (
                          <Button size="sm" variant="ghost" className="ml-auto h-7 gap-1 px-2 text-xs" onClick={() => setDesfazendo(a.propostaId)}>
                            <Undo2 className="h-3.5 w-3.5" />
                            Desfazer
                          </Button>
                        )}
                      </div>
                      {a.textoCliente && <p className="mt-1 text-muted-foreground">Cliente: “{a.textoCliente}”</p>}
                      <div className="mt-1 grid gap-1 sm:grid-cols-2">
                        <pre className="overflow-x-auto rounded bg-muted p-1.5">antes {JSON.stringify(a.antes)}</pre>
                        <pre className="overflow-x-auto rounded bg-muted p-1.5">depois {JSON.stringify(a.depois)}</pre>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {aberta.chamados.length > 0 && (
              <div className="text-sm">
                <h3 className="mb-1 font-semibold">Chamados</h3>
                {aberta.chamados.map((c) => (
                  <p key={c.id} className="text-muted-foreground">
                    {c.status}: {c.assunto}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </PainelAdmin>

      <DialogoAcaoAdmin
        aberto={Boolean(desfazendo)}
        aoFechar={() => setDesfazendo(null)}
        titulo="Desfazer alteração do Kubo"
        descricao="Volta os valores de antes pelos mesmos serviços das telas. Se o dado mudou depois por outra tela, nada é desfeito."
        rotuloConfirmar="Desfazer"
        perigoso
        aoConfirmar={async (motivo) => {
          if (!aberta || !desfazendo) return;
          await chamarAdmin(`/api/admin/agente/conversas/${aberta.id}/desfazer`, "POST", { propostaId: desfazendo, motivo });
          await abrir(aberta.id);
          return "Alteração desfeita.";
        }}
      />
    </div>
  );
}
