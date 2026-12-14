"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { cn } from "@/lib/utils";

interface ResultadoReconhecimento {
  isFinal: boolean;
  0: { transcript: string };
}

interface EventoReconhecimento {
  resultIndex: number;
  results: ArrayLike<ResultadoReconhecimento>;
}

interface Reconhecimento {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((evento: EventoReconhecimento) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
}

type ConstrutorReconhecimento = new () => Reconhecimento;

function construtorDoNavegador(): ConstrutorReconhecimento | null {
  if (typeof window === "undefined") return null;
  const janela = window as unknown as { SpeechRecognition?: ConstrutorReconhecimento; webkitSpeechRecognition?: ConstrutorReconhecimento };
  return janela.SpeechRecognition ?? janela.webkitSpeechRecognition ?? null;
}

function tipoDeGravacao(): string | null {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") return null;
  for (const tipo of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"]) {
    if (MediaRecorder.isTypeSupported(tipo)) return tipo;
  }
  return null;
}

const LIMITE_SEGUNDOS = 60;

interface Props {
  transcricaoServidor: boolean;
  desabilitado?: boolean;
  aoParcial: (texto: string) => void;
  aoFinal: (texto: string) => void;
  aoOuvindo: (ouvindo: boolean) => void;
  transcrever: (audio: Blob, segundos: number) => Promise<string>;
  aoErro: (mensagem: string) => void;
  limiteSegundos?: number;
  antesDeOuvir?: (modo: "navegador" | "servidor") => Promise<boolean>;
  rotulo?: string;
}

export function Microfone({
  transcricaoServidor,
  desabilitado,
  aoParcial,
  aoFinal,
  aoOuvindo,
  transcrever,
  aoErro,
  limiteSegundos = LIMITE_SEGUNDOS,
  antesDeOuvir,
  rotulo = "Responder por áudio",
}: Props) {
  const [modo, setModo] = useState<"navegador" | "servidor" | null>(null);
  const [ativo, setAtivo] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const reconhecimento = useRef<Reconhecimento | null>(null);
  const gravador = useRef<MediaRecorder | null>(null);
  const pedacos = useRef<Blob[]>([]);
  const inicio = useRef(0);
  const relogio = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (construtorDoNavegador()) setModo("navegador");
    else if (transcricaoServidor && tipoDeGravacao() && typeof navigator.mediaDevices?.getUserMedia === "function") setModo("servidor");
    else setModo(null);
  }, [transcricaoServidor]);

  useEffect(() => aoOuvindo(ativo), [ativo, aoOuvindo]);

  const pararRelogio = () => {
    if (relogio.current) clearInterval(relogio.current);
    relogio.current = null;
  };

  const parar = useCallback(() => {
    reconhecimento.current?.stop();
    if (gravador.current && gravador.current.state !== "inactive") gravador.current.stop();
    pararRelogio();
  }, []);

  useEffect(() => () => parar(), [parar]);

  const iniciarNavegador = () => {
    const Construtor = construtorDoNavegador();
    if (!Construtor) return;
    const instancia = new Construtor();
    instancia.lang = "pt-BR";
    instancia.interimResults = true;
    instancia.continuous = false;
    let final = "";
    instancia.onresult = (evento) => {
      let parcial = "";
      for (let i = evento.resultIndex; i < evento.results.length; i++) {
        const resultado = evento.results[i];
        if (resultado.isFinal) final += resultado[0].transcript;
        else parcial += resultado[0].transcript;
      }
      aoParcial(`${final}${parcial}`.trim());
    };
    instancia.onerror = () => aoErro("Não consegui ouvir. Tente de novo ou escreva.");
    instancia.onend = () => {
      setAtivo(false);
      if (final.trim()) aoFinal(final.trim());
    };
    reconhecimento.current = instancia;
    setAtivo(true);
    instancia.start();
  };

  const iniciarServidor = async () => {
    const tipo = tipoDeGravacao();
    if (!tipo) return;
    try {
      const fluxo = await navigator.mediaDevices.getUserMedia({ audio: true });
      const instancia = new MediaRecorder(fluxo, { mimeType: tipo });
      pedacos.current = [];
      instancia.ondataavailable = (evento) => {
        if (evento.data.size > 0) pedacos.current.push(evento.data);
      };
      instancia.onstop = async () => {
        fluxo.getTracks().forEach((faixa) => faixa.stop());
        setAtivo(false);
        const duracao = Math.max(1, Math.round((Date.now() - inicio.current) / 1000));
        const audio = new Blob(pedacos.current, { type: tipo.split(";")[0] });
        pedacos.current = [];
        setEnviando(true);
        try {
          const texto = await transcrever(audio, duracao);
          if (texto) aoFinal(texto);
          else aoErro("Não entendi o áudio. Tente de novo ou escreva.");
        } catch (error) {
          aoErro(error instanceof Error ? error.message : "Não consegui transcrever o áudio.");
        } finally {
          setEnviando(false);
        }
      };
      gravador.current = instancia;
      inicio.current = Date.now();
      setSegundos(0);
      relogio.current = setInterval(() => {
        const passados = Math.round((Date.now() - inicio.current) / 1000);
        setSegundos(passados);
        if (passados >= limiteSegundos) parar();
      }, 500);
      setAtivo(true);
      instancia.start();
    } catch {
      aoErro("Não tenho permissão para usar o microfone. Libere no navegador ou escreva.");
    }
  };

  if (!modo) return null;

  return (
    <button
      type="button"
      onClick={async () => {
        if (ativo) return parar();
        if (antesDeOuvir && !(await antesDeOuvir(modo))) return;
        if (modo === "navegador") iniciarNavegador();
        else await iniciarServidor();
      }}
      disabled={desabilitado || enviando}
      aria-pressed={ativo}
      aria-label={ativo ? "Parar de gravar" : rotulo}
      title={ativo ? "Parar de gravar" : rotulo}
      className={cn(
        "flex h-10 min-w-10 shrink-0 items-center justify-center gap-1 rounded-full px-2.5 text-sm transition-colors disabled:opacity-50",
        ativo ? "bg-destructive text-destructive-foreground" : "bg-muted text-fg2 hover:bg-muted/80"
      )}
    >
      {ativo ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
      {ativo && modo === "servidor" && <span className="tabular-nums">{limiteSegundos - segundos}s</span>}
      {enviando && <span className="text-xs">ouvindo…</span>}
    </button>
  );
}
