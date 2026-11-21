"use client";

import { useCallback, useRef, useState } from "react";
import type { RespostaAjuda } from "@/modules/agente/ajuda";
import type { PerguntaApresentada } from "@/modules/agente/fila";
import type { CartaoConfirmacao, FormularioPergunta, MensagemVisivel, RespostaAgente } from "@/modules/agente/sessao";
import { avisarKuboAtualizou } from "./eventos";

export type { CartaoConfirmacao, FormularioPergunta, MensagemVisivel, PerguntaApresentada, RespostaAjuda };

export interface EstadoConversa {
  sessaoId: string | null;
  mensagens: MensagemVisivel[];
  pergunta: PerguntaApresentada | null;
  cartao: CartaoConfirmacao | null;
  formulario: FormularioPergunta | null;
  percentual: number;
  pendentes: number;
  carregando: boolean;
  erro: string | null;
  concluido: { bonus: number } | null;
}

export interface ItemAjuda {
  id: string;
  pergunta: string;
  resposta: RespostaAjuda | null;
  carregando: boolean;
  erro: string | null;
}

const INICIAL: EstadoConversa = {
  sessaoId: null,
  mensagens: [],
  pergunta: null,
  cartao: null,
  formulario: null,
  percentual: 0,
  pendentes: 0,
  carregando: false,
  erro: null,
  concluido: null,
};

class ErroKubo extends Error {
  constructor(mensagem: string, readonly codigo: string | null, readonly status: number) {
    super(mensagem);
  }
}

async function chamar<T>(url: string, corpo?: unknown, metodo = "POST"): Promise<T> {
  const resposta = await fetch(url, {
    method: metodo,
    headers: corpo instanceof FormData ? undefined : { "Content-Type": "application/json" },
    body: corpo === undefined ? undefined : corpo instanceof FormData ? corpo : JSON.stringify(corpo),
  });
  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) {
    throw new ErroKubo(
      typeof dados.error === "string" ? dados.error : "Não consegui fazer isso agora. Tente de novo.",
      typeof dados.codigo === "string" ? dados.codigo : null,
      resposta.status
    );
  }
  return dados as T;
}

export function mensagemDeErro(error: unknown): string {
  return error instanceof Error ? error.message : "Não consegui fazer isso agora. Tente de novo.";
}

export function codigoDoErro(error: unknown): string | null {
  return error instanceof ErroKubo ? error.codigo : null;
}

export interface Desvio {
  acao: { href: string } | null;
  ajuda: { texto: string } | null;
}

export function useConversaKubo() {
  const [estado, setEstado] = useState<EstadoConversa>(INICIAL);
  const [ajuda, setAjuda] = useState<ItemAjuda[]>([]);
  const sessaoRef = useRef<string | null>(null);

  const aplicar = useCallback((resposta: RespostaAgente): Desvio => {
    sessaoRef.current = resposta.sessaoId;
    setEstado((atual) => ({
      ...atual,
      sessaoId: resposta.sessaoId,
      mensagens: [...atual.mensagens, ...resposta.mensagens.filter((m) => !atual.mensagens.some((a) => a.id === m.id))],
      pergunta: resposta.pergunta,
      cartao: resposta.cartao,
      formulario: resposta.formulario,
      percentual: resposta.percentual,
      pendentes: resposta.pendentes,
      carregando: false,
      erro: null,
      concluido: resposta.concluido ?? atual.concluido,
    }));
    if (resposta.mensagens.some((m) => m.tipo === "RESULTADO")) avisarKuboAtualizou();
    return { acao: resposta.acao, ajuda: resposta.ajuda };
  }, []);

  const executar = useCallback(
    async (passo: () => Promise<RespostaAgente>): Promise<Desvio | null> => {
      setEstado((atual) => ({ ...atual, carregando: true, erro: null }));
      try {
        return aplicar(await passo());
      } catch (error) {
        setEstado((atual) => ({ ...atual, carregando: false, erro: mensagemDeErro(error) }));
        if (codigoDoErro(error) === "AVISO_PENDENTE") throw error;
        return null;
      }
    },
    [aplicar]
  );

  const abrir = useCallback(
    (origem: "AUTOMATICA" | "BOLHA" | "BOTAO_TELA", perguntaChave?: string | null) =>
      executar(() => chamar<RespostaAgente>("/api/agente/sessao", { origem, perguntaChave: perguntaChave ?? null })),
    [executar]
  );

  const responder = useCallback(
    (entrada: { botaoId?: string; texto?: string; campos?: Record<string, unknown>; canal: "BOTAO" | "TEXTO" | "AUDIO" | "FORMULARIO" }, perguntaChave: string) =>
      executar(() => chamar<RespostaAgente>("/api/agente/responder", { sessaoId: sessaoRef.current, perguntaChave, ...entrada })),
    [executar]
  );

  const confirmar = useCallback(
    (propostaId: string, opcoes: { substituir: string[]; confirmoAvisos: boolean }) =>
      executar(() => chamar<RespostaAgente>("/api/agente/confirmar", { sessaoId: sessaoRef.current, propostaId, ...opcoes })),
    [executar]
  );

  const corrigir = useCallback(
    (propostaId: string) => executar(() => chamar<RespostaAgente>("/api/agente/corrigir", { sessaoId: sessaoRef.current, propostaId })),
    [executar]
  );

  const pular = useCallback(
    (perguntaChave: string) => executar(() => chamar<RespostaAgente>("/api/agente/pular", { sessaoId: sessaoRef.current, perguntaChave })),
    [executar]
  );

  const desfazer = useCallback(async (propostaId: string): Promise<string | null> => {
    try {
      const resultado = await chamar<{ desfeitas: number; mensagem: MensagemVisivel | null }>("/api/agente/desfazer", {
        sessaoId: sessaoRef.current,
        propostaId,
      });
      if (resultado.mensagem) {
        setEstado((atual) => ({ ...atual, mensagens: [...atual.mensagens, resultado.mensagem!] }));
      }
      avisarKuboAtualizou();
      return null;
    } catch (error) {
      return mensagemDeErro(error);
    }
  }, []);

  const perguntarAjuda = useCallback(async (pergunta: string) => {
    const id = `${Date.now()}`;
    setAjuda((atual) => [...atual, { id, pergunta, resposta: null, carregando: true, erro: null }]);
    try {
      const resposta = await chamar<RespostaAjuda>("/api/agente/ajuda", { pergunta, sessaoId: sessaoRef.current });
      setAjuda((atual) => atual.map((item) => (item.id === id ? { ...item, resposta, carregando: false } : item)));
    } catch (error) {
      setAjuda((atual) => atual.map((item) => (item.id === id ? { ...item, carregando: false, erro: mensagemDeErro(error) } : item)));
    }
  }, []);

  const abrirChamado = useCallback(async (assunto: string): Promise<string> => {
    const resultado = await chamar<{ id: string; mensagem: string }>("/api/agente/chamado", { assunto, sessaoId: sessaoRef.current });
    return resultado.mensagem;
  }, []);

  const transcrever = useCallback(async (audio: Blob, duracaoSegundos: number): Promise<string> => {
    const corpo = new FormData();
    corpo.append("audio", audio, audio.type.includes("mp4") ? "resposta.mp4" : "resposta.webm");
    corpo.append("duracaoSegundos", String(duracaoSegundos));
    const resultado = await chamar<{ texto: string }>("/api/agente/transcrever", corpo);
    return resultado.texto;
  }, []);

  const enviarNotas = useCallback(
    (arquivos: File[]) =>
      executar(() => {
        const corpo = new FormData();
        if (sessaoRef.current) corpo.append("sessaoId", sessaoRef.current);
        arquivos.forEach((arquivo) => corpo.append("xml", arquivo, arquivo.name));
        return chamar<RespostaAgente>("/api/agente/nfe", corpo);
      }),
    [executar]
  );

  const limparErro = useCallback(() => setEstado((atual) => ({ ...atual, erro: null })), []);

  return { estado, ajuda, abrir, responder, confirmar, corrigir, pular, desfazer, perguntarAjuda, abrirChamado, transcrever, enviarNotas, limparErro };
}
