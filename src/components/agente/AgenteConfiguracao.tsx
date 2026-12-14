"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { SendHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BotaoResposta } from "@/modules/agente/tipos";
import { PainelAssistente, type PerguntaInicial } from "@/components/ia/PainelAssistente";
import { useAcessoIa } from "@/components/ia/useAcessoIa";
import { AbaAjuda } from "./AbaAjuda";
import { AbaConfigurar } from "./AbaConfigurar";
import { AvatarKubo, type EstadoAvatar } from "./AvatarKubo";
import type { AbaKubo } from "./eventos";
import { Microfone } from "./Microfone";
import { NotaDeCompra } from "./NotaDeCompra";
import { AbaEquipe } from "@/components/equipeIa/AbaEquipe";
import { codigoDoErro, type Desvio, useConversaKubo } from "./useConversaKubo";
import { classificarIntencao } from "@/modules/equipeIa/kubo/intencao";

type Conversa = ReturnType<typeof useConversaKubo>;

interface Props {
  aberto: boolean;
  aoMudar: (aberto: boolean) => void;
  aba: AbaKubo;
  aoMudarAba: (aba: AbaKubo) => void;
  conversa: Conversa;
  nome: string;
  imagemUrl: string | null;
  audio: boolean;
  transcricaoServidor: boolean;
  perguntaLoja: PerguntaInicial | null;
  aoPerguntarSobreLoja: (pergunta: string, enviar?: boolean) => void;
  papel: string | null;
  equipeDisponivel?: boolean;
  textoEquipe?: { texto: string; chave: number } | null;
}

const ABAS: Array<{ id: AbaKubo; rotulo: string }> = [
  { id: "configurar", rotulo: "Configurar" },
  { id: "ajuda", rotulo: "Ajuda" },
  { id: "equipe", rotulo: "Equipe" },
  { id: "loja", rotulo: "Perguntar sobre a loja" },
];

function useAreaVisivel(ativo: boolean) {
  const [area, setArea] = useState<{ topo: number; altura: number } | null>(null);
  useEffect(() => {
    if (!ativo || typeof window === "undefined" || !window.visualViewport) return;
    const atualizar = () => {
      const vista = window.visualViewport!;
      setArea(window.innerWidth < 640 ? { topo: vista.offsetTop, altura: vista.height } : null);
    };
    atualizar();
    window.visualViewport.addEventListener("resize", atualizar);
    window.visualViewport.addEventListener("scroll", atualizar);
    return () => {
      window.visualViewport?.removeEventListener("resize", atualizar);
      window.visualViewport?.removeEventListener("scroll", atualizar);
    };
  }, [ativo]);
  return area;
}

export function AgenteConfiguracao({
  aberto,
  aoMudar,
  aba,
  aoMudarAba,
  conversa,
  nome,
  imagemUrl,
  audio,
  transcricaoServidor,
  perguntaLoja,
  aoPerguntarSobreLoja,
  papel,
  equipeDisponivel = false,
  textoEquipe = null,
}: Props) {
  const router = useRouter();
  const { visivel: iaVisivel } = useAcessoIa();
  const [texto, setTexto] = useState("");
  const [canal, setCanal] = useState<"TEXTO" | "AUDIO">("TEXTO");
  const [ouvindo, setOuvindo] = useState(false);
  const [avisoMicrofone, setAvisoMicrofone] = useState<string | null>(null);
  const [encaminhado, setEncaminhado] = useState<string | null>(null);
  const [pedidoEquipe, setPedidoEquipe] = useState<{ texto: string; chave: number } | null>(null);
  const campo = useRef<HTMLTextAreaElement | null>(null);
  const area = useAreaVisivel(aberto);
  const { estado } = conversa;

  const fechar = useCallback(() => aoMudar(false), [aoMudar]);

  const tratarDesvio = useCallback(
    (desvio: Desvio | null) => {
      if (!desvio) return;
      if (desvio.acao) {
        router.push(desvio.acao.href);
        fechar();
      } else if (desvio.ajuda) {
        aoMudarAba("ajuda");
        if (desvio.ajuda.texto) conversa.perguntarAjuda(desvio.ajuda.texto);
      }
    },
    [router, fechar, aoMudarAba, conversa]
  );

  const encaminhar = (mensagem: string): boolean => {
    const intencao = classificarIntencao(mensagem);
    if (!intencao) return false;
    if (intencao.tipo === "NUMERO" && iaVisivel) {
      setEncaminhado("Isso é pergunta sobre os números da loja. Mandei para Perguntar sobre a loja.");
      aoPerguntarSobreLoja(mensagem, true);
      return true;
    }
    if ((intencao.tipo === "ORDEM" || intencao.tipo === "ACAO") && equipeDisponivel) {
      setEncaminhado("Isso é um pedido para a equipe. Mandei para a aba Equipe.");
      setPedidoEquipe({ texto: mensagem, chave: Date.now() });
      aoMudarAba("equipe");
      return true;
    }
    if (intencao.tipo === "AJUDA" && aba !== "ajuda") {
      setEncaminhado("Isso é dúvida de uso. Respondo aqui na Ajuda.");
      aoMudarAba("ajuda");
      conversa.perguntarAjuda(mensagem);
      return true;
    }
    return false;
  };

  const enviar = async () => {
    const mensagem = texto.trim();
    if (!mensagem) return;
    setTexto("");
    const canalUsado = canal;
    setCanal("TEXTO");
    setEncaminhado(null);
    if (encaminhar(mensagem)) return;
    if (aba === "ajuda" || !estado.pergunta) {
      if (aba !== "ajuda") aoMudarAba("ajuda");
      await conversa.perguntarAjuda(mensagem);
      return;
    }
    tratarDesvio(await conversa.responder({ texto: mensagem, canal: canalUsado }, estado.pergunta.chave));
  };

  const aoBotao = async (botao: BotaoResposta) => {
    if (!estado.pergunta) return;
    if (botao.acao === "PULAR") {
      tratarDesvio(await conversa.pular(estado.pergunta.chave));
      return;
    }
    tratarDesvio(await conversa.responder({ botaoId: botao.id, canal: "BOTAO" }, estado.pergunta.chave));
  };

  const podeEnviarNota = papel === "ADMIN" || papel === "COMPRAS";
  const estadoAvatar: EstadoAvatar = estado.concluido ? "comemorando" : ouvindo ? "ouvindo" : estado.carregando ? "pensando" : "parado";
  const campoBloqueado = aba === "configurar" && Boolean(estado.cartao);

  return (
    <DialogPrimitive.Root open={aberto} onOpenChange={aoMudar}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-[1px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className={cn(
            "fixed inset-x-0 top-0 z-[60] flex h-[100dvh] flex-col bg-background outline-none",
            "sm:inset-x-auto sm:left-1/2 sm:top-1/2 sm:h-[min(720px,88vh)] sm:w-[560px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border sm:border-border sm:shadow-lift"
          )}
          style={area ? { top: area.topo, height: area.altura } : { paddingTop: "env(safe-area-inset-top)" }}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            if (window.innerWidth >= 640) campo.current?.focus();
          }}
        >
          <header className="flex shrink-0 items-center gap-3 border-b border-border px-3 py-2.5 sm:px-4">
            <AvatarKubo estado={estadoAvatar} imagemUrl={imagemUrl} nome={nome} tamanho={40} />
            <div className="min-w-0 flex-1">
              <DialogPrimitive.Title className="text-sm font-semibold text-foreground">{nome}</DialogPrimitive.Title>
              <div className="mt-1 flex items-center gap-2">
                <div
                  className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
                  role="progressbar"
                  aria-valuenow={estado.percentual}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Configuração da loja"
                >
                  <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${estado.percentual}%` }} />
                </div>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground" data-testid="percentual-loja">
                  Loja {estado.percentual}% configurada
                </span>
              </div>
            </div>
            <DialogPrimitive.Close className="flex h-10 w-10 items-center justify-center rounded-lg text-fg2 hover:bg-muted" aria-label="Fechar o Kubo">
              <X className="h-5 w-5" />
            </DialogPrimitive.Close>
          </header>

          <div role="tablist" aria-label="O que você quer fazer" className="flex shrink-0 gap-1 border-b border-border px-2 py-1.5 sm:px-3">
            {ABAS.filter((item) => item.id !== "equipe" || equipeDisponivel).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={aba === item.id}
                onClick={() => {
                  setEncaminhado(null);
                  aoMudarAba(item.id);
                }}
                className={cn(
                  "min-h-9 flex-1 rounded-lg px-2 text-xs font-medium transition-colors sm:text-sm",
                  aba === item.id ? "bg-primary/10 text-primary" : "text-fg2 hover:bg-muted"
                )}
              >
                {item.rotulo}
              </button>
            ))}
          </div>

          {encaminhado && (
            <p className="shrink-0 border-b border-border bg-primary/5 px-4 py-2 text-xs text-fg2" role="status">
              {encaminhado}
            </p>
          )}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" role="tabpanel">
            {aba === "configurar" && (
              <AbaConfigurar
                estado={estado}
                nome={nome}
                imagemUrl={imagemUrl}
                aoBotao={aoBotao}
                aoConfirmar={async (opcoes) => {
                  if (!estado.cartao) return;
                  try {
                    tratarDesvio(await conversa.confirmar(estado.cartao.propostaId, opcoes));
                  } catch (error) {
                    if (codigoDoErro(error) !== "AVISO_PENDENTE") throw error;
                  }
                }}
                aoCorrigir={async () => {
                  if (estado.cartao) tratarDesvio(await conversa.corrigir(estado.cartao.propostaId));
                }}
                aoPular={async () => {
                  if (estado.pergunta) tratarDesvio(await conversa.pular(estado.pergunta.chave));
                }}
                aoEnviarFormulario={async (campos) => {
                  if (estado.pergunta) tratarDesvio(await conversa.responder({ campos, canal: "FORMULARIO" }, estado.pergunta.chave));
                }}
                aoDesfazer={conversa.desfazer}
                aoNavegar={fechar}
                extraNoTopo={podeEnviarNota ? <NotaDeCompra carregando={estado.carregando} aoEnviar={conversa.enviarNotas} /> : null}
              />
            )}
            {aba === "ajuda" && (
              <AbaAjuda
                itens={conversa.ajuda}
                nome={nome}
                imagemUrl={imagemUrl}
                aoAbrirChamado={conversa.abrirChamado}
                aoIrParaLoja={aoPerguntarSobreLoja}
                aoNavegar={fechar}
                aoVoltarParaPergunta={estado.pergunta && !estado.concluido ? () => aoMudarAba("configurar") : undefined}
              />
            )}
            {aba === "equipe" && <AbaEquipe aoNavegar={fechar} pedidoInicial={pedidoEquipe} textoInicial={textoEquipe} />}
            {aba === "loja" &&
              (iaVisivel ? (
                <div className="flex h-full min-h-0 flex-col">
                  <p className="shrink-0 border-b border-border bg-muted/40 px-4 py-2 text-xs text-fg2">
                    Aqui o Skubo IA analisa os números da loja. Cada pergunta usa 5 créditos de IA.
                  </p>
                  <div className="min-h-0 flex-1">
                    <PainelAssistente modo="lateral" perguntaInicial={perguntaLoja} aoFechar={fechar} aoNavegar={() => window.innerWidth < 640 && fechar()} />
                  </div>
                </div>
              ) : (
                <p className="m-4 rounded-xl bg-muted px-3 py-3 text-sm text-fg2">
                  A análise da loja com IA ainda não está disponível na sua conta. Configurar a loja e tirar dúvidas comigo continuam grátis.
                </p>
              ))}
          </div>

          {aba !== "loja" && aba !== "equipe" && (
            <footer className="shrink-0 border-t border-border bg-card px-3 pb-2 pt-2 sm:px-4" style={{ paddingBottom: area ? 8 : "max(0.5rem, env(safe-area-inset-bottom))" }}>
              {avisoMicrofone && (
                <p className="mb-1.5 text-xs text-warning-text" role="status">
                  {avisoMicrofone}
                </p>
              )}
              <form
                className="flex items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  enviar();
                }}
              >
                <label htmlFor="mensagem-kubo" className="sr-only">
                  Mensagem para o {nome}
                </label>
                <textarea
                  id="mensagem-kubo"
                  ref={campo}
                  rows={1}
                  value={texto}
                  disabled={campoBloqueado}
                  onChange={(e) => {
                    setTexto(e.target.value);
                    if (!e.target.value) setCanal("TEXTO");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      enviar();
                    }
                  }}
                  placeholder={
                    campoBloqueado ? "Use os botões do cartão" : aba === "ajuda" ? "Escreva sua dúvida" : audio ? "Escreva ou fale…" : "Escreva sua resposta"
                  }
                  className="max-h-28 min-h-10 flex-1 resize-none rounded-xl border border-input bg-background px-3 py-2 text-base outline-none focus:ring-1 focus:ring-ring sm:text-sm"
                />
                {audio && (
                  <Microfone
                    transcricaoServidor={transcricaoServidor}
                    desabilitado={campoBloqueado || estado.carregando}
                    aoOuvindo={setOuvindo}
                    aoParcial={(parcial) => {
                      setTexto(parcial);
                      setCanal("AUDIO");
                    }}
                    aoFinal={(final) => {
                      setTexto(final);
                      setCanal("AUDIO");
                      setAvisoMicrofone("Confira o texto e envie.");
                      campo.current?.focus();
                    }}
                    transcrever={conversa.transcrever}
                    aoErro={setAvisoMicrofone}
                  />
                )}
                <button
                  type="submit"
                  disabled={!texto.trim() || estado.carregando || campoBloqueado}
                  aria-label="Enviar"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"
                >
                  <SendHorizontal className="h-4 w-4" />
                </button>
              </form>
              <div className="mt-1 flex justify-end">
                <button type="button" onClick={fechar} className="min-h-8 px-1 text-xs text-muted-foreground hover:text-foreground">
                  Continuar depois
                </button>
              </div>
            </footer>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
