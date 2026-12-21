"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { useLayout } from "@/app/context/LayoutContext";
import { AssistenteIa } from "@/components/ia/AssistenteIa";
import { type DetalheAbrirAssistente, EVENTO_ABRIR_ASSISTENTE, EVENTO_ABRIR_VENDA_IA } from "@/components/ia/eventos";
import type { PerguntaInicial } from "@/components/ia/PainelAssistente";
import { cn } from "@/lib/utils";
import { AgenteConfiguracao } from "./AgenteConfiguracao";
import { AvatarKubo } from "./AvatarKubo";
import { type AbaKubo, type DetalheAbrirKubo, EVENTO_ABRIR_KUBO, EVENTO_KUBO_ATUALIZOU } from "./eventos";
import { useConversaKubo } from "./useConversaKubo";

interface EstadoKubo {
  ligado: boolean;
  nome?: string;
  imagemUrl?: string | null;
  percentual?: number;
  pendentes?: number;
  criticas?: number;
  abrirSozinho?: boolean;
  atrasoSegundos?: number;
  audio?: boolean;
  transcricaoServidor?: boolean;
}

const CAMINHOS_SEM_ABERTURA_AUTOMATICA = ["/assinatura", "/admin", "/ia", "/planos"];
const ATRASO_MINIMO_MS = 8000;
const NOVA_TENTATIVA_MS = 2000;

function podeAbrirAqui(caminho: string): boolean {
  if (CAMINHOS_SEM_ABERTURA_AUTOMATICA.some((c) => caminho === c || caminho.startsWith(`${c}/`))) return false;
  const busca = new URLSearchParams(window.location.search);
  if (busca.has("code") || busca.has("state") || busca.has("error")) return false;
  return true;
}

function outroModalAberto(): boolean {
  return Boolean(
    document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [data-tour-ativo]')
  );
}

export function Kubo() {
  const caminho = usePathname();
  const { data: sessao } = useSession();
  const { isSidebarCollapsed } = useLayout();
  const conversa = useConversaKubo();
  const [estado, setEstado] = useState<EstadoKubo | null>(null);
  const [aberto, setAberto] = useState(false);
  const [aba, setAba] = useState<AbaKubo>("configurar");
  const [perguntaLoja, setPerguntaLoja] = useState<PerguntaInicial | null>(null);
  const [textoEquipe, setTextoEquipe] = useState<{ texto: string; chave: number } | null>(null);
  const [equipeDisponivel, setEquipeDisponivel] = useState(false);
  const tentouAbrirSozinho = useRef(false);
  const { abrir: abrirConversa, estado: estadoConversa } = conversa;

  const carregar = useCallback(() => {
    fetch("/api/agente/estado")
      .then((r) => (r.ok ? r.json() : { ligado: false }))
      .then((dados: EstadoKubo) => setEstado(dados))
      .catch(() => setEstado({ ligado: false }));
  }, []);

  useEffect(() => carregar(), [carregar]);

  useEffect(() => {
    fetch("/api/equipe-ia/acesso")
      .then((r) => (r.ok ? r.json() : { disponivel: false }))
      .then((dados: { disponivel?: boolean }) => setEquipeDisponivel(Boolean(dados.disponivel)))
      .catch(() => setEquipeDisponivel(false));
  }, []);

  useEffect(() => {
    window.addEventListener(EVENTO_KUBO_ATUALIZOU, carregar);
    return () => window.removeEventListener(EVENTO_KUBO_ATUALIZOU, carregar);
  }, [carregar]);

  const abrir = useCallback(
    (detalhe: DetalheAbrirKubo & { origem?: "AUTOMATICA" | "BOLHA" | "BOTAO_TELA" } = {}) => {
      const pedido = detalhe.aba ?? "configurar";
      const destino = pedido === "equipe" && !equipeDisponivel ? "loja" : pedido;
      setAba(destino);
      setAberto(true);
      if (destino === "equipe") {
        if (detalhe.pergunta) setTextoEquipe({ texto: detalhe.pergunta, chave: Date.now() });
        return;
      }
      if (destino === "loja") {
        if (detalhe.pergunta) setPerguntaLoja({ texto: detalhe.pergunta, enviar: detalhe.enviar, chave: Date.now() });
        return;
      }
      if (destino === "ajuda" && detalhe.pergunta) {
        conversa.perguntarAjuda(detalhe.pergunta);
        return;
      }
      if (destino === "configurar" && (!estadoConversa.sessaoId || detalhe.perguntaChave)) {
        abrirConversa(detalhe.origem ?? (detalhe.perguntaChave ? "BOTAO_TELA" : "BOLHA"), detalhe.perguntaChave ?? null);
      }
    },
    [abrirConversa, estadoConversa.sessaoId, conversa, equipeDisponivel]
  );

  useEffect(() => {
    const aoAbrirKubo = (evento: Event) => abrir((evento as CustomEvent<DetalheAbrirKubo>).detail ?? {});
    const aoAbrirAssistente = (evento: Event) => {
      const detalhe = (evento as CustomEvent<DetalheAbrirAssistente>).detail ?? {};
      abrir({ aba: "loja", pergunta: detalhe.pergunta, enviar: detalhe.enviar });
    };
    const aoAbrirVenda = () => abrir({ aba: "loja" });
    window.addEventListener(EVENTO_ABRIR_KUBO, aoAbrirKubo);
    window.addEventListener(EVENTO_ABRIR_ASSISTENTE, aoAbrirAssistente);
    window.addEventListener(EVENTO_ABRIR_VENDA_IA, aoAbrirVenda);
    return () => {
      window.removeEventListener(EVENTO_ABRIR_KUBO, aoAbrirKubo);
      window.removeEventListener(EVENTO_ABRIR_ASSISTENTE, aoAbrirAssistente);
      window.removeEventListener(EVENTO_ABRIR_VENDA_IA, aoAbrirVenda);
    };
  }, [abrir]);

  useEffect(() => {
    const atalho = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "j") {
        e.preventDefault();
        if (aberto && aba === "loja") setAberto(false);
        else abrir({ aba: "loja" });
      }
    };
    window.addEventListener("keydown", atalho);
    return () => window.removeEventListener("keydown", atalho);
  }, [abrir, aberto, aba]);

  useEffect(() => {
    if (!estado?.ligado) return;
    const pedido = new URLSearchParams(window.location.search).get("kubo");
    if (pedido === "ajuda") abrir({ aba: "ajuda" });
    else if (pedido === "1" || pedido === "configurar") abrir({ aba: "configurar", origem: "BOTAO_TELA" });
  }, [estado?.ligado, abrir]);

  useEffect(() => {
    if (!estado?.ligado || !estado.abrirSozinho || tentouAbrirSozinho.current || aberto) return;
    if (!podeAbrirAqui(caminho)) return;
    const atraso = Math.max(ATRASO_MINIMO_MS, (estado.atrasoSegundos ?? 8) * 1000);
    let repeticao: ReturnType<typeof setInterval> | undefined;
    const tentar = () => {
      if (document.visibilityState !== "visible" || outroModalAberto() || !podeAbrirAqui(window.location.pathname)) return false;
      tentouAbrirSozinho.current = true;
      abrir({ aba: "configurar", origem: "AUTOMATICA" });
      return true;
    };
    const relogio = setTimeout(() => {
      if (tentar()) return;
      repeticao = setInterval(() => {
        if (tentar()) clearInterval(repeticao);
      }, NOVA_TENTATIVA_MS);
    }, atraso);
    return () => {
      clearTimeout(relogio);
      clearInterval(repeticao);
    };
  }, [estado, caminho, aberto, abrir]);

  const mudarAberto = (valor: boolean) => {
    setAberto(valor);
    if (!valor) carregar();
  };

  if (!estado) return null;
  if (!estado.ligado) return <AssistenteIa />;
  if (caminho === "/ia" || caminho === "/equipe-ia" || caminho.startsWith("/equipe-ia/")) return null;

  const pendentes = estado.pendentes ?? 0;
  const nome = estado.nome ?? "Kubo";

  return (
    <>
      {!aberto && (
        <button
          type="button"
          onClick={() => abrir({ aba: "configurar", origem: "BOLHA" })}
          aria-label={pendentes > 0 ? `Abrir o ${nome}: ${pendentes} ${pendentes === 1 ? "pendência" : "pendências"} (Ctrl+J abre o Skubo IA)` : `Abrir o ${nome}`}
          title={`${nome}: configurar, ajuda e Skubo IA`}
          className={cn(
            "fixed z-30 flex items-center gap-2 rounded-full bg-card p-1.5 pr-3 shadow-lift ring-1 ring-border transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            "bottom-[5.25rem] left-4 md:bottom-6",
            isSidebarCollapsed ? "md:left-28" : "md:left-[19rem]"
          )}
          style={{ marginBottom: "env(safe-area-inset-bottom)" }}
          data-testid="kubo-flutuante"
        >
          <AvatarKubo tamanho={36} imagemUrl={estado.imagemUrl} nome={nome} />
          <span className="text-sm font-semibold text-foreground">{nome}</span>
          {pendentes > 0 && (
            <span className="min-w-5 rounded-full bg-primary px-1.5 text-center text-xs font-bold leading-5 text-primary-foreground tabular-nums">
              {pendentes > 99 ? "99+" : pendentes}
            </span>
          )}
        </button>
      )}
      <AgenteConfiguracao
        aberto={aberto}
        aoMudar={mudarAberto}
        aba={aba}
        aoMudarAba={(nova) => {
          setAba(nova);
          if (nova === "configurar" && !estadoConversa.sessaoId) abrirConversa("BOLHA");
        }}
        conversa={conversa}
        nome={nome}
        imagemUrl={estado.imagemUrl ?? null}
        audio={Boolean(estado.audio)}
        transcricaoServidor={Boolean(estado.transcricaoServidor)}
        perguntaLoja={perguntaLoja}
        aoPerguntarSobreLoja={(pergunta, enviar) => abrir({ aba: "loja", pergunta, enviar: Boolean(enviar) })}
        papel={(sessao?.user as { role?: string } | undefined)?.role ?? null}
        equipeDisponivel={equipeDisponivel}
        textoEquipe={textoEquipe}
      />
    </>
  );
}
