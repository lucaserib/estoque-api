"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/components/ui/status-pill";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { DialogoAcaoAdmin, EstadoDaCarga, PainelAdmin, chamarAdmin } from "@/components/admin/ui";
import { formatRelativeTime } from "@/lib/format";

interface Chamado {
  id: string;
  assunto: string;
  status: "ABERTO" | "RESPONDIDO" | "FECHADO";
  respostaAdmin: string | null;
  createdAt: string;
  mensagens: Array<{ autor: string; conteudo: string }>;
  conta: { email: string | null };
  autor: { email: string | null; name: string | null };
}

interface Duvida {
  id: string;
  pergunta: string;
  createdAt: string;
  chamadoId: string | null;
  conta: { email: string | null };
}

interface Artigo {
  id: string;
  pergunta: string;
  resposta: string;
  tags: string[];
  tela: string | null;
  ativo: boolean;
  atualizadoPor: string;
}

interface Edicao {
  id: string | null;
  duvidaId: string | null;
  pergunta: string;
  resposta: string;
  tags: string;
  tela: string;
  ativo: boolean;
}

const VAZIO: Edicao = { id: null, duvidaId: null, pergunta: "", resposta: "", tags: "", tela: "", ativo: true };

export default function SuporteAgentePage() {
  const [dados, setDados] = useState<{ chamados: Chamado[]; duvidas: Duvida[]; artigos: Artigo[] } | null>(null);
  const [respostas, setRespostas] = useState<Record<string, string>>({});
  const [acao, setAcao] = useState<{ tipo: "RESPONDER" | "FECHAR" | "IGNORAR"; id: string } | null>(null);
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [salvandoArtigo, setSalvandoArtigo] = useState(false);

  const [falhou, setFalhou] = useState(false);

  const carregar = useCallback(() => {
    setFalhou(false);
    fetch("/api/admin/agente/suporte")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setDados)
      .catch(() => setFalhou(true));
  }, []);

  useEffect(() => carregar(), [carregar]);

  if (!dados) return <EstadoDaCarga falhou={falhou} aoTentarDeNovo={carregar} titulo="Não foi possível carregar o suporte do Kubo." />;

  return (
    <div className="space-y-5">
      <PainelAdmin titulo={`Chamados (${dados.chamados.filter((c) => c.status === "ABERTO").length} abertos)`}>
        {dados.chamados.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Nenhum chamado ainda.</p>
        ) : (
          <ul className="space-y-3">
            {dados.chamados.map((chamado) => (
              <li key={chamado.id} className="rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <StatusPill tone={chamado.status === "ABERTO" ? "warning" : chamado.status === "RESPONDIDO" ? "success" : "neutral"}>{chamado.status}</StatusPill>
                  <span>{chamado.autor.email} · {chamado.conta.email}</span>
                  <span>· {formatRelativeTime(chamado.createdAt)}</span>
                </div>
                <p className="mt-1.5 whitespace-pre-wrap text-sm text-foreground">{chamado.assunto}</p>
                {chamado.mensagens.length > 0 && (
                  <details className="mt-1 text-xs text-muted-foreground">
                    <summary className="cursor-pointer">Conversa antes do chamado</summary>
                    {chamado.mensagens.map((m, i) => (
                      <p key={i}>
                        <strong>{m.autor}:</strong> {m.conteudo}
                      </p>
                    ))}
                  </details>
                )}
                {chamado.respostaAdmin && <p className="mt-2 rounded-md bg-success/10 p-2 text-sm">{chamado.respostaAdmin}</p>}
                {chamado.status !== "FECHADO" && (
                  <div className="mt-2 space-y-2">
                    <Textarea
                      placeholder="Resposta para a loja (vai para a conversa, a notificação e o e-mail)"
                      value={respostas[chamado.id] ?? ""}
                      onChange={(e) => setRespostas((r) => ({ ...r, [chamado.id]: e.target.value }))}
                      rows={2}
                    />
                    <div className="flex gap-2">
                      <Button size="sm" disabled={(respostas[chamado.id] ?? "").trim().length < 3} onClick={() => setAcao({ tipo: "RESPONDER", id: chamado.id })}>
                        Responder
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setAcao({ tipo: "FECHAR", id: chamado.id })}>
                        Fechar
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </PainelAdmin>

      <div className="grid gap-5 lg:grid-cols-2">
        <PainelAdmin titulo="Dúvidas que a base não cobriu">
          {dados.duvidas.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma dúvida pendente.</p>
          ) : (
            <ul className="divide-y divide-divider">
              {dados.duvidas.map((duvida) => (
                <li key={duvida.id} className="py-2.5">
                  <p className="text-sm text-foreground">{duvida.pergunta}</p>
                  <p className="text-xs text-muted-foreground">
                    {duvida.conta.email} · {formatRelativeTime(duvida.createdAt)}
                    {duvida.chamadoId ? " · virou chamado" : ""}
                  </p>
                  <div className="mt-1.5 flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setEdicao({ ...VAZIO, duvidaId: duvida.id, pergunta: duvida.pergunta })}>
                      Virar artigo
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setAcao({ tipo: "IGNORAR", id: duvida.id })}>
                      Ignorar
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </PainelAdmin>

        <PainelAdmin titulo="Artigos da ajuda" acao={<Button size="sm" onClick={() => setEdicao(VAZIO)}>Novo artigo</Button>}>
          <p className="mb-2 text-xs text-muted-foreground">Além destes, o Kubo usa as 40 perguntas de docs/ajuda/perguntas-frequentes.md e o manual do usuário.</p>
          {dados.artigos.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nenhum artigo próprio ainda.</p>
          ) : (
            <ul className="divide-y divide-divider">
              {dados.artigos.map((artigo) => (
                <li key={artigo.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">{artigo.pergunta}</p>
                    <p className="line-clamp-2 text-xs text-muted-foreground">{artigo.resposta}</p>
                    {!artigo.ativo && <StatusPill tone="neutral">Desligado</StatusPill>}
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setEdicao({ id: artigo.id, duvidaId: null, pergunta: artigo.pergunta, resposta: artigo.resposta, tags: artigo.tags.join(", "), tela: artigo.tela ?? "", ativo: artigo.ativo })
                    }
                  >
                    Editar
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </PainelAdmin>
      </div>

      {edicao && (
        <PainelAdmin titulo={edicao.id ? "Editar artigo" : "Novo artigo"}>
          <div className="grid gap-3 lg:grid-cols-2">
            <label className="block text-sm">
              Pergunta
              <Input value={edicao.pergunta} onChange={(e) => setEdicao({ ...edicao, pergunta: e.target.value })} className="mt-1" />
            </label>
            <label className="block text-sm">
              Tela (caminho, opcional)
              <Input value={edicao.tela} onChange={(e) => setEdicao({ ...edicao, tela: e.target.value })} placeholder="/integracoes" className="mt-1" />
            </label>
            <label className="block text-sm lg:col-span-2">
              Resposta curta com o caminho na tela
              <Textarea value={edicao.resposta} onChange={(e) => setEdicao({ ...edicao, resposta: e.target.value })} rows={4} className="mt-1" />
            </label>
            <label className="block text-sm">
              Palavras de busca (separadas por vírgula)
              <Input value={edicao.tags} onChange={(e) => setEdicao({ ...edicao, tags: e.target.value })} className="mt-1" />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={edicao.ativo} onCheckedChange={(ativo) => setEdicao({ ...edicao, ativo })} />
              Ativo na base do Kubo
            </label>
          </div>
          <div className="mt-3 flex gap-2">
            <Button onClick={() => setSalvandoArtigo(true)}>Salvar artigo</Button>
            <Button variant="ghost" onClick={() => setEdicao(null)}>
              Cancelar
            </Button>
          </div>
        </PainelAdmin>
      )}

      <DialogoAcaoAdmin
        aberto={Boolean(acao)}
        aoFechar={() => setAcao(null)}
        titulo={acao?.tipo === "RESPONDER" ? "Responder chamado" : acao?.tipo === "FECHAR" ? "Fechar chamado" : "Ignorar dúvida"}
        rotuloConfirmar={acao?.tipo === "RESPONDER" ? "Enviar resposta" : "Confirmar"}
        aoConfirmar={async (motivo) => {
          if (!acao) return;
          if (acao.tipo === "IGNORAR") await chamarAdmin(`/api/admin/agente/suporte/duvidas/${acao.id}`, "POST", { motivo });
          else
            await chamarAdmin(`/api/admin/agente/suporte/chamados/${acao.id}`, "POST", {
              acao: acao.tipo,
              resposta: respostas[acao.id] ?? "",
              motivo,
            });
          carregar();
          return acao.tipo === "RESPONDER" ? "Resposta enviada para a loja." : "Feito.";
        }}
      />
      <DialogoAcaoAdmin
        aberto={salvandoArtigo}
        aoFechar={() => setSalvandoArtigo(false)}
        titulo="Salvar artigo da ajuda"
        rotuloConfirmar="Salvar"
        aoConfirmar={async (motivo) => {
          if (!edicao) return;
          const artigo = {
            pergunta: edicao.pergunta,
            resposta: edicao.resposta,
            tags: edicao.tags.split(",").map((t) => t.trim()).filter(Boolean),
            tela: edicao.tela.trim() || null,
            ativo: edicao.ativo,
          };
          if (edicao.id) await chamarAdmin(`/api/admin/agente/suporte/artigos/${edicao.id}`, "PUT", { artigo, motivo });
          else await chamarAdmin("/api/admin/agente/suporte/artigos", "POST", { artigo, motivo, duvidaId: edicao.duvidaId });
          setEdicao(null);
          carregar();
          return "Artigo salvo. O Kubo usa em até 5 minutos.";
        }}
      />
    </div>
  );
}
