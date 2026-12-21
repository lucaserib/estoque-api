"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ArrowUp, Loader2 } from "lucide-react";
import { LeitorSse } from "@/lib/sse";
import { cn } from "@/lib/utils";
import { Microfone } from "@/components/agente/Microfone";
import { avisarQueASalaMudou } from "./useSala";

interface TrabalhoCriado {
  trabalhoId: string;
  agente: string;
  titulo: string;
}

interface RespostaDoKubo {
  texto: string;
  trabalhos: TrabalhoCriado[];
  opcoes: { pergunta: string; opcoes: string[] } | null;
  erro: string | null;
  terminou: boolean;
}

export interface PropsBarraDePedido {
  audio: boolean;
  enviarAudioDireto: boolean;
  avisoDitadoVisto: boolean;
  pagina?: string;
  compacta?: boolean;
  nomes?: Record<string, string>;
  desabilitada?: boolean;
  aoEnviar?: () => void;
  pedidoInicial?: { texto: string; chave: number } | null;
  textoInicial?: { texto: string; chave: number } | null;
  focarAoPreencher?: boolean;
}

export function BarraDePedido({ audio, enviarAudioDireto, avisoDitadoVisto, pagina, compacta = false, nomes = {}, desabilitada = false, aoEnviar, pedidoInicial = null, textoInicial = null, focarAoPreencher = false }: PropsBarraDePedido) {
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);
  const [doAudio, setDoAudio] = useState(false);
  const [resposta, setResposta] = useState<RespostaDoKubo | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pedindoAvisoDitado, setPedindoAvisoDitado] = useState(false);
  const avisoVisto = useRef(avisoDitadoVisto);
  const campo = useRef<HTMLInputElement>(null);
  const resolverAviso = useRef<((ok: boolean) => void) | null>(null);

  const enviar = useCallback(
    async (conteudo: string, origem: "TEXTO" | "AUDIO") => {
      const pedido = conteudo.trim();
      if (!pedido || enviando) return;
      setEnviando(true);
      setAviso(null);
      setTexto("");
      setDoAudio(false);
      aoEnviar?.();
      const atual: RespostaDoKubo = { texto: "", trabalhos: [], opcoes: null, erro: null, terminou: false };
      setResposta({ ...atual });
      try {
        const resposta = await fetch("/api/equipe-ia/ordem", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ texto: pedido, origem, pagina }),
        });
        if (!resposta.ok || !resposta.body) {
          const corpo = await resposta.json().catch(() => ({}));
          throw new Error(corpo.error ?? "O Kubo não conseguiu receber o pedido.");
        }
        const leitor = resposta.body.getReader();
        const decodificador = new TextDecoder();
        const sse = new LeitorSse();
        for (;;) {
          const { value, done } = await leitor.read();
          const eventos = done ? sse.finalizar() : sse.alimentar(decodificador.decode(value, { stream: true }));
          for (const evento of eventos) {
            const dados = evento.dados as Record<string, unknown>;
            if (evento.evento === "texto") atual.texto += String(dados.delta ?? "");
            if (evento.evento === "trabalho") atual.trabalhos.push(dados as unknown as TrabalhoCriado);
            if (evento.evento === "opcoes") atual.opcoes = { pergunta: String(dados.pergunta ?? ""), opcoes: (dados.opcoes as string[]) ?? [] };
            if (evento.evento === "erro") atual.erro = String(dados.mensagem ?? "Não deu certo.");
            if (evento.evento === "fim") atual.terminou = true;
          }
          setResposta({ ...atual, trabalhos: [...atual.trabalhos] });
          if (done) break;
        }
        avisarQueASalaMudou();
      } catch (error) {
        setResposta({ ...atual, erro: error instanceof Error ? error.message : "O Kubo não conseguiu receber o pedido.", terminou: true });
      } finally {
        setEnviando(false);
      }
    },
    [aoEnviar, enviando, pagina]
  );

  useEffect(() => {
    if (!textoInicial) return;
    setTexto(textoInicial.texto);
    if (!focarAoPreencher || !campo.current) return;
    const alvo = campo.current;
    alvo.focus();
    requestAnimationFrame(() => alvo.setSelectionRange(textoInicial.texto.length, textoInicial.texto.length));
  }, [textoInicial, focarAoPreencher]);

  const pedidoJaEnviado = useRef<number | null>(null);
  useEffect(() => {
    if (!pedidoInicial || desabilitada || pedidoJaEnviado.current === pedidoInicial.chave) return;
    pedidoJaEnviado.current = pedidoInicial.chave;
    enviar(pedidoInicial.texto, "TEXTO");
  }, [pedidoInicial, desabilitada, enviar]);

  const transcrever = useCallback(async (arquivo: Blob, segundos: number) => {
    const formulario = new FormData();
    formulario.append("audio", arquivo, "pedido.webm");
    formulario.append("duracaoSegundos", String(segundos));
    const resposta = await fetch("/api/equipe-ia/transcrever", { method: "POST", body: formulario });
    const corpo = await resposta.json().catch(() => ({}));
    if (!resposta.ok) throw new Error(corpo.error ?? "Não consegui transcrever o áudio.");
    return String(corpo.texto ?? "");
  }, []);

  const antesDeOuvir = useCallback(async (modo: "navegador" | "servidor") => {
    if (modo !== "navegador" || avisoVisto.current) return true;
    setPedindoAvisoDitado(true);
    const ok = await new Promise<boolean>((resolver) => {
      resolverAviso.current = resolver;
    });
    setPedindoAvisoDitado(false);
    if (ok) {
      avisoVisto.current = true;
      fetch("/api/equipe-ia/configuracao", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ avisoDitadoVisto: true }) }).catch(() => {});
    }
    return ok;
  }, []);

  const aoFinalDoAudio = useCallback(
    (falado: string) => {
      if (enviarAudioDireto) {
        enviar(falado, "AUDIO");
        return;
      }
      setTexto(falado);
      setDoAudio(true);
    },
    [enviar, enviarAudioDireto]
  );

  return (
    <div className={cn("space-y-3", compacta && "space-y-2")}>
      {resposta && (
        <div className="rounded-card border border-border bg-card p-3 text-sm shadow-card" aria-live="polite" data-resposta-do-kubo>
          <p className="mb-1 text-xs font-semibold text-primary">Kubo</p>
          {resposta.texto ? <p className="whitespace-pre-line text-foreground">{resposta.texto}</p> : !resposta.erro && <p className="text-muted-foreground">Lendo o pedido…</p>}
          {resposta.trabalhos.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {resposta.trabalhos.map((t) => (
                <li key={t.trabalhoId} className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                  {nomes[t.agente] ?? t.agente}: {t.titulo}
                </li>
              ))}
            </ul>
          )}
          {resposta.opcoes && (
            <div className="mt-2 flex flex-wrap gap-2">
              {resposta.opcoes.opcoes.map((opcao) => (
                <button key={opcao} type="button" onClick={() => enviar(opcao, "TEXTO")} className="min-h-[36px] rounded-full border border-primary/40 px-3 text-xs font-medium text-primary hover:bg-primary/10">
                  {opcao}
                </button>
              ))}
            </div>
          )}
          {resposta.erro && <p className="mt-1 text-destructive-text">{resposta.erro}</p>}
        </div>
      )}

      {pedindoAvisoDitado && (
        <div className="rounded-lg border border-warning/40 bg-warning/[0.08] p-3 text-sm" role="alertdialog" aria-label="Aviso sobre o ditado">
          <p className="text-foreground">O ditado usa o reconhecimento de voz do seu navegador. Dependendo do navegador, o áudio pode ir para o fabricante dele (Google, Apple ou Microsoft) para virar texto. O Skubo não guarda o áudio.</p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" type="button" onClick={() => resolverAviso.current?.(true)}>
              Entendi, pode ouvir
            </Button>
            <Button variant="outline" size="sm" type="button" onClick={() => resolverAviso.current?.(false)}>
              Prefiro escrever
            </Button>
          </div>
        </div>
      )}

      {ouvindo && <p className="text-xs font-medium text-destructive-text">Ouvindo. Toque no microfone para parar.</p>}
      {doAudio && <p className="text-xs text-muted-foreground">Foi isso que você disse? Confira e envie.</p>}
      {aviso && <p className="text-xs text-destructive-text">{aviso}</p>}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          enviar(texto, doAudio ? "AUDIO" : "TEXTO");
        }}
        className="flex items-center gap-2 rounded-card border border-border bg-card p-1.5 shadow-card"
      >
        {audio && (
          <Microfone
            transcricaoServidor
            desabilitado={enviando || desabilitada}
            aoParcial={(parcial) => setTexto(parcial)}
            aoFinal={aoFinalDoAudio}
            aoOuvindo={setOuvindo}
            transcrever={transcrever}
            aoErro={setAviso}
            limiteSegundos={120}
            antesDeOuvir={antesDeOuvir}
            rotulo="Falar com o Kubo"
          />
        )}
        <input
          ref={campo}
          value={texto}
          onChange={(e) => setTexto(e.target.value.slice(0, 1000))}
          disabled={desabilitada}
          aria-label="Peça algo para a equipe"
          placeholder={audio ? "Peça algo para a equipe, escrevendo ou falando" : "Peça algo para a equipe"}
          className="h-11 min-w-0 flex-1 bg-transparent px-2 text-sm text-foreground outline-none placeholder:text-muted-foreground"
        />
        <button
          type="submit"
          disabled={!texto.trim() || enviando || desabilitada}
          aria-label="Enviar pedido"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"
        >
          {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
        </button>
      </form>
    </div>
  );
}
