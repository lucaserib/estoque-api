"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ExternalLink, PartyPopper, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { BotaoResposta } from "@/modules/agente/tipos";
import { AvatarKubo } from "./AvatarKubo";
import { CartaoSalvar } from "./CartaoSalvar";
import { FormularioPergunta } from "./FormularioPergunta";
import type { EstadoConversa, MensagemVisivel } from "./useConversaKubo";

interface Props {
  estado: EstadoConversa;
  nome: string;
  imagemUrl: string | null;
  aoBotao: (botao: BotaoResposta) => void;
  aoConfirmar: (opcoes: { substituir: string[]; confirmoAvisos: boolean }) => void;
  aoCorrigir: () => void;
  aoPular: () => void;
  aoEnviarFormulario: (campos: Record<string, unknown>) => void;
  aoDesfazer: (propostaId: string) => Promise<string | null>;
  aoNavegar: () => void;
  extraNoTopo?: React.ReactNode;
}

function Bolha({ mensagem, nome, imagemUrl, children }: { mensagem: MensagemVisivel; nome: string; imagemUrl: string | null; children?: React.ReactNode }) {
  if (mensagem.autor === "CLIENTE") {
    return (
      <div className="flex justify-end" data-testid="mensagem-cliente">
        <p className="max-w-[85%] whitespace-pre-wrap rounded-card rounded-br-md bg-primary px-3 py-2 text-sm text-primary-foreground">{mensagem.conteudo}</p>
      </div>
    );
  }
  if (mensagem.autor === "SISTEMA") {
    return (
      <div className="rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-sm text-foreground" data-testid="mensagem-sistema">
        <p className="mb-0.5 text-xs font-semibold text-success-text">Equipe do Skubo</p>
        <p className="whitespace-pre-wrap">{mensagem.conteudo}</p>
        {children}
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2" data-testid="mensagem-kubo">
      <AvatarKubo tamanho={26} imagemUrl={imagemUrl} nome={nome} estado="parado" className="mt-0.5" />
      <div className="max-w-[88%] rounded-card rounded-tl-md bg-muted px-3 py-2 text-sm text-foreground">
        <p className="whitespace-pre-wrap">{mensagem.conteudo}</p>
        {children}
      </div>
    </div>
  );
}

export function AbaConfigurar({
  estado,
  nome,
  imagemUrl,
  aoBotao,
  aoConfirmar,
  aoCorrigir,
  aoPular,
  aoEnviarFormulario,
  aoDesfazer,
  aoNavegar,
  extraNoTopo,
}: Props) {
  const fim = useRef<HTMLDivElement | null>(null);
  const [desfazendo, setDesfazendo] = useState<string | null>(null);
  const [erroDesfazer, setErroDesfazer] = useState<string | null>(null);
  const confeteDisparado = useRef(false);

  const desfeitas = useMemo(
    () =>
      new Set(
        estado.mensagens
          .filter((m) => m.tipo === "RESULTADO" && (m.dados as { desfeita?: boolean } | null)?.desfeita)
          .map((m) => (m.dados as { propostaId: string }).propostaId)
      ),
    [estado.mensagens]
  );

  useEffect(() => {
    fim.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [estado.mensagens.length, estado.cartao, estado.formulario, estado.pergunta?.chave]);

  useEffect(() => {
    if (!estado.concluido || confeteDisparado.current) return;
    confeteDisparado.current = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    import("canvas-confetti")
      .then(({ default: confete }) => confete({ particleCount: 120, spread: 75, origin: { y: 0.4 }, zIndex: 80 }))
      .catch(() => undefined);
  }, [estado.concluido]);

  const ultimaPergunta = estado.pergunta;
  const mensagensVisiveis = estado.mensagens.filter((m) => m.tipo !== "CONFIRMACAO" && m.tipo !== "AJUDA");

  return (
    <div className="space-y-3 px-3 py-3 sm:px-4" aria-live="polite">
      {extraNoTopo}
      {mensagensVisiveis.map((mensagem) => {
        const dados = mensagem.dados as { propostaId?: string; podeDesfazer?: boolean; desfeita?: boolean } | null;
        const podeDesfazer = mensagem.tipo === "RESULTADO" && dados?.podeDesfazer && dados.propostaId && !desfeitas.has(dados.propostaId);
        return (
          <Bolha key={mensagem.id} mensagem={mensagem} nome={nome} imagemUrl={imagemUrl}>
            {podeDesfazer && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="mt-1 h-8 px-2 text-xs"
                disabled={desfazendo === dados!.propostaId}
                onClick={async () => {
                  setDesfazendo(dados!.propostaId!);
                  setErroDesfazer(await aoDesfazer(dados!.propostaId!));
                  setDesfazendo(null);
                }}
              >
                <Undo2 className="h-3.5 w-3.5" />
                Desfazer
              </Button>
            )}
          </Bolha>
        );
      })}
      {erroDesfazer && (
        <p className="rounded-lg bg-warning/10 px-3 py-2 text-sm text-warning-text" role="alert">
          {erroDesfazer}
        </p>
      )}

      {estado.concluido ? (
        <div className="space-y-3 rounded-lg border border-success/40 bg-success/10 p-4 text-center" data-testid="kubo-concluido">
          <AvatarKubo tamanho={64} imagemUrl={imagemUrl} nome={nome} estado="comemorando" className="mx-auto" />
          <p className="flex items-center justify-center gap-2 text-base font-semibold text-foreground">
            <PartyPopper className="h-5 w-5 text-success-text" />
            Loja 100% configurada
          </p>
          {estado.concluido.bonus > 0 && (
            <p className="text-sm text-fg2">Ganhou {estado.concluido.bonus} créditos extras para usar em &quot;Perguntar sobre a loja&quot;.</p>
          )}
        </div>
      ) : estado.cartao ? (
        <CartaoSalvar
          key={estado.cartao.propostaId}
          cartao={estado.cartao}
          carregando={estado.carregando}
          aoConfirmar={aoConfirmar}
          aoCorrigir={aoCorrigir}
          aoPular={aoPular}
        />
      ) : estado.formulario && ultimaPergunta ? (
        <FormularioPergunta
          key={`${estado.formulario.perguntaChave}-${estado.mensagens.length}`}
          formulario={estado.formulario}
          tipoPergunta={ultimaPergunta.tipo}
          carregando={estado.carregando}
          aoEnviar={aoEnviarFormulario}
          aoPular={aoPular}
        />
      ) : ultimaPergunta ? (
        <div className="space-y-2" data-testid="pergunta-atual">
          {ultimaPergunta.referencia && (
            <p className="truncate text-xs text-muted-foreground">
              {ultimaPergunta.referencia.rotulo}
              {ultimaPergunta.referencia.detalhe ? ` · ${ultimaPergunta.referencia.detalhe}` : ""}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {ultimaPergunta.botoes.map((botao) =>
              botao.acao === "ABRIR" && botao.href ? (
                <Button key={botao.id} asChild size="sm" className="min-h-10">
                  <Link href={botao.href} onClick={aoNavegar}>
                    {botao.rotulo}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              ) : (
                <Button
                  key={botao.id}
                  type="button"
                  size="sm"
                  variant={botao.acao === "RESPONDER" ? "outline" : "ghost"}
                  className={cn("min-h-10", botao.acao === "RESPONDER" && "border-primary/40")}
                  disabled={estado.carregando}
                  onClick={() => aoBotao(botao)}
                >
                  {botao.rotulo}
                </Button>
              )
            )}
          </div>
        </div>
      ) : (
        !estado.carregando &&
        estado.sessaoId && (
          <p className="rounded-lg bg-muted px-3 py-2 text-sm text-fg2">Por agora não tenho mais perguntas. Se tiver dúvida, use a aba Ajuda.</p>
        )
      )}

      {estado.carregando && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground" aria-label="Kubo está pensando">
          <AvatarKubo tamanho={22} imagemUrl={imagemUrl} nome={nome} estado="pensando" />
          Pensando…
        </div>
      )}
      {estado.erro && (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          {estado.erro}
        </p>
      )}
      <div ref={fim} />
    </div>
  );
}
