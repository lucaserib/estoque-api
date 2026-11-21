"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, ExternalLink, LifeBuoy, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AvatarKubo } from "./AvatarKubo";
import type { ItemAjuda } from "./useConversaKubo";

interface Chamado {
  id: string;
  assunto: string;
  status: "ABERTO" | "RESPONDIDO" | "FECHADO";
  respostaAdmin: string | null;
  createdAt: string;
}

interface Props {
  itens: ItemAjuda[];
  nome: string;
  imagemUrl: string | null;
  aoAbrirChamado: (assunto: string) => Promise<string>;
  aoIrParaLoja: (pergunta: string) => void;
  aoNavegar: () => void;
  aoVoltarParaPergunta?: () => void;
}

const SUGESTOES = ["Como conecto o Bling?", "O que é vincular um anúncio?", "Onde coloco a alíquota de imposto?", "Como convido alguém da equipe?"];

export function AbaAjuda({ itens, nome, imagemUrl, aoAbrirChamado, aoIrParaLoja, aoNavegar, aoVoltarParaPergunta }: Props) {
  const [chamados, setChamados] = useState<Chamado[]>([]);
  const [formularioAberto, setFormularioAberto] = useState(false);
  const [assunto, setAssunto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const carregarChamados = useCallback(() => {
    fetch("/api/agente/ajuda")
      .then((r) => (r.ok ? r.json() : { chamados: [] }))
      .then((dados: { chamados: Chamado[] }) => setChamados(dados.chamados ?? []))
      .catch(() => undefined);
  }, []);

  useEffect(() => carregarChamados(), [carregarChamados]);

  const ultima = itens[itens.length - 1];

  const abrirFormulario = (texto: string) => {
    setAssunto(texto);
    setFormularioAberto(true);
    setAviso(null);
  };

  return (
    <div className="space-y-3 px-3 py-3 sm:px-4">
      {itens.length === 0 && (
        <div className="space-y-2">
          <p className="text-sm text-fg2">Escreva a dúvida embaixo. Eu respondo com o que está no manual do Skubo.</p>
          <div className="flex flex-wrap gap-2">
            {SUGESTOES.map((sugestao) => (
              <span key={sugestao} className="rounded-full bg-muted px-3 py-1 text-xs text-fg2">
                {sugestao}
              </span>
            ))}
          </div>
        </div>
      )}
      {itens.map((item) => (
        <div key={item.id} className="space-y-2">
          <div className="flex justify-end">
            <p className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3 py-2 text-sm text-primary-foreground">{item.pergunta}</p>
          </div>
          <div className="flex items-start gap-2" data-testid="resposta-ajuda">
            <AvatarKubo tamanho={26} imagemUrl={imagemUrl} nome={nome} estado={item.carregando ? "pensando" : "parado"} className="mt-0.5" />
            <div className="max-w-[88%] space-y-2 rounded-2xl rounded-tl-md bg-muted px-3 py-2 text-sm text-foreground">
              {item.carregando ? (
                <p className="text-muted-foreground">Procurando no manual…</p>
              ) : item.erro ? (
                <p className="text-destructive">{item.erro}</p>
              ) : item.resposta ? (
                <>
                  <p className="whitespace-pre-wrap">{item.resposta.texto}</p>
                  {item.resposta.fonte && (
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <BookOpen className="h-3.5 w-3.5" />
                      Da base: {item.resposta.fonte.titulo}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {item.resposta.tela && (
                      <Button asChild size="sm" variant="outline" className="h-9">
                        <Link href={item.resposta.tela} onClick={aoNavegar}>
                          Ir para a tela
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    )}
                    {item.resposta.irParaAnalise && (
                      <Button type="button" size="sm" variant="outline" className="h-9" onClick={() => aoIrParaLoja(item.pergunta)}>
                        <Sparkles className="h-3.5 w-3.5" />
                        Perguntar sobre a loja
                      </Button>
                    )}
                    {item.resposta.oferecerChamado && (
                      <Button type="button" size="sm" className="h-9" onClick={() => abrirFormulario(item.pergunta)}>
                        <LifeBuoy className="h-3.5 w-3.5" />
                        Falar com uma pessoa
                      </Button>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ))}

      {aoVoltarParaPergunta && ultima && !ultima.carregando && (
        <Button type="button" size="sm" variant="outline" className="min-h-10" onClick={aoVoltarParaPergunta}>
          <ArrowLeft className="h-4 w-4" />
          Voltar para a pergunta
        </Button>
      )}

      {!formularioAberto && ultima?.resposta && !ultima.resposta.oferecerChamado && (
        <button type="button" className="text-xs text-primary underline-offset-4 hover:underline" onClick={() => abrirFormulario(ultima.pergunta)}>
          Não resolveu? Falar com uma pessoa
        </button>
      )}

      {formularioAberto && (
        <form
          className="space-y-2 rounded-xl border border-border bg-card p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setEnviando(true);
            try {
              setAviso(await aoAbrirChamado(assunto));
              setFormularioAberto(false);
              carregarChamados();
            } catch (error) {
              setAviso(error instanceof Error ? error.message : "Não consegui enviar agora.");
            } finally {
              setEnviando(false);
            }
          }}
        >
          <label htmlFor="assunto-chamado" className="text-sm font-medium">
            O que você precisa?
          </label>
          <Textarea id="assunto-chamado" value={assunto} onChange={(e) => setAssunto(e.target.value)} rows={3} maxLength={1000} className="text-base sm:text-sm" />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={enviando || assunto.trim().length < 3} className="min-h-10">
              Enviar para a equipe
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setFormularioAberto(false)} className="min-h-10">
              Cancelar
            </Button>
          </div>
        </form>
      )}
      {aviso && (
        <p className="rounded-lg bg-success/10 px-3 py-2 text-sm text-foreground" role="status">
          {aviso}
        </p>
      )}

      {chamados.length > 0 && (
        <section aria-label="Seus chamados" className="space-y-2 border-t border-border pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Seus chamados</p>
          {chamados.map((chamado) => (
            <div key={chamado.id} className="rounded-lg border border-border p-2.5 text-sm">
              <p className="line-clamp-2 text-foreground">{chamado.assunto}</p>
              {chamado.respostaAdmin ? (
                <p className="mt-1 whitespace-pre-wrap rounded-md bg-success/10 px-2 py-1.5 text-fg2">{chamado.respostaAdmin}</p>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">Aguardando a equipe</p>
              )}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
