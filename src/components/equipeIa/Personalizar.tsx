"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import type { EstadoDaSala } from "@/modules/equipeIa/sala";
import { contraste, letreiroComContraste } from "./cena/paleta";
import { PoliticasDaLoja } from "./PoliticasDaLoja";
import { avisarQueASalaMudou } from "./useSala";

const AMBIENTES = [
  { id: "DIA", nome: "Dia", amostra: "#F4F1FE" },
  { id: "NOITE", nome: "Noite", amostra: "#34296F" },
  { id: "MENTA", nome: "Menta", amostra: "#D8F3EA" },
  { id: "LOJA", nome: "Cor da loja", amostra: null },
];

const TONS = [
  { id: "DIRETO", nome: "Direto" },
  { id: "ACOLHEDOR", nome: "Acolhedor" },
  { id: "FORMAL", nome: "Formal" },
];

function paraHora(minutos: number | null): string {
  if (minutos === null) return "";
  return `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;
}

function deHora(valor: string): number | null {
  if (!/^\d{2}:\d{2}$/.test(valor)) return null;
  const [h, m] = valor.split(":").map(Number);
  return h * 60 + m;
}

interface Aprendizado {
  id: string;
  regra: string;
  ativa: boolean;
}

export function Personalizar({ estado, aoFechar }: { estado: EstadoDaSala; aoFechar: () => void }) {
  const [ambiente, setAmbiente] = useState(estado.config.ambiente);
  const [corLoja, setCorLoja] = useState(estado.config.corLoja ?? "#5B3DF5");
  const [nomes, setNomes] = useState(estado.config.nomes);
  const [tom, setTom] = useState(estado.config.tom);
  const [silencioInicio, setSilencioInicio] = useState(paraHora(estado.config.silencioInicioMin));
  const [silencioFim, setSilencioFim] = useState(paraHora(estado.config.silencioFimMin));
  const [resumoPorEmail, setResumoPorEmail] = useState(estado.config.resumoPorEmail);
  const [enviarDireto, setEnviarDireto] = useState(estado.config.enviarAudioDireto);
  const [salvando, setSalvando] = useState(false);
  const [aprendizados, setAprendizados] = useState<Aprendizado[]>([]);
  const [novaRegra, setNovaRegra] = useState("");

  const letreiro = letreiroComContraste(corLoja);
  const ajustada = letreiro.fundo.toUpperCase() !== corLoja.toUpperCase();

  useEffect(() => {
    fetch("/api/equipe-ia/aprendizados")
      .then((r) => (r.ok ? r.json() : { aprendizados: [] }))
      .then((d) => setAprendizados(d.aprendizados ?? []))
      .catch(() => {});
  }, []);

  const salvar = async () => {
    setSalvando(true);
    const corpo = {
      ambiente,
      corLoja: letreiro.fundo,
      nomes,
      tom,
      silencioInicioMin: deHora(silencioInicio),
      silencioFimMin: deHora(silencioFim),
      resumoPorEmail,
      enviarAudioDireto: enviarDireto,
    };
    const resposta = await fetch("/api/equipe-ia/configuracao", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    const dados = await resposta.json().catch(() => ({}));
    setSalvando(false);
    if (!resposta.ok) return toast.error(dados.error ?? "Não consegui salvar.");
    toast.success("Pronto. O escritório já está do seu jeito.");
    avisarQueASalaMudou();
  };

  const ensinar = async () => {
    const resposta = await fetch("/api/equipe-ia/aprendizados", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agente: "nina", regra: novaRegra }) });
    const dados = await resposta.json().catch(() => ({}));
    if (!resposta.ok) return toast.error(dados.error ?? "Não consegui guardar a regra.");
    setAprendizados((lista) => [dados.aprendizado, ...lista]);
    setNovaRegra("");
  };

  const alternarRegra = async (item: Aprendizado) => {
    const resposta = await fetch(`/api/equipe-ia/aprendizados/${item.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ativa: !item.ativa }) });
    if (resposta.ok) setAprendizados((lista) => lista.map((a) => (a.id === item.id ? { ...a, ativa: !a.ativa } : a)));
  };

  return (
    <section aria-labelledby="titulo-personalizar" className="rounded-card border border-border/80 bg-card p-4 shadow-card">
      <div className="flex items-center justify-between">
        <h2 id="titulo-personalizar" className="font-display text-lg font-semibold text-foreground">
          Personalizar
        </h2>
        <button type="button" onClick={aoFechar} aria-label="Fechar" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-muted">
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-3 text-sm font-semibold text-foreground">Logo da loja</p>
      <p className="text-sm text-muted-foreground">
        A logo enviada em <Link href="/ajustes" className="text-primary underline-offset-4 hover:underline">Ajustes</Link> aparece no letreiro do escritório e no crachá da equipe, na hora.
      </p>

      <p className="mt-4 text-sm font-semibold text-foreground">Cor da marca</p>
      <p className="text-sm text-muted-foreground">Vai no letreiro e no uniforme de todos os agentes.</p>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2">
          <span className="text-foreground">Cor</span>
          <input type="color" value={corLoja} onChange={(e) => setCorLoja(e.target.value)} className="h-10 w-14 cursor-pointer rounded border border-border bg-transparent" aria-label="Cor da marca" />
        </label>
        <span className="rounded px-2 py-1 text-xs font-semibold" style={{ background: letreiro.fundo, color: letreiro.texto }}>
          Letreiro
        </span>
        <span className="text-xs text-muted-foreground">
          Contraste {contraste(letreiro.fundo, letreiro.texto).toFixed(1).replace(".", ",")} : 1{ajustada ? ". Escurecemos um pouco a cor para o nome ficar legível." : ""}
        </span>
      </div>

      <p className="mt-4 text-sm font-semibold text-foreground">Ambiente do escritório</p>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Ambiente do escritório">
        {AMBIENTES.map((opcao) => (
          <button
            key={opcao.id}
            type="button"
            role="radio"
            aria-checked={ambiente === opcao.id}
            onClick={() => setAmbiente(opcao.id)}
            className={cn("flex min-h-[44px] items-center gap-2 rounded-xl border px-3 text-sm", ambiente === opcao.id ? "border-primary font-semibold text-primary" : "border-border text-foreground")}
          >
            <span aria-hidden className="h-4 w-4 rounded-full border border-border" style={{ background: opcao.amostra ?? corLoja }} />
            {opcao.nome}
          </button>
        ))}
      </div>

      <p className="mt-4 text-sm font-semibold text-foreground">Nomes</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {estado.agentes.map((agente) => (
          <label key={agente.id} className="text-sm">
            <span className="text-muted-foreground">{agente.papel}</span>
            <input
              value={nomes[agente.id] ?? ""}
              maxLength={14}
              onChange={(e) => setNomes((atual) => ({ ...atual, [agente.id]: e.target.value }))}
              className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3 text-foreground"
            />
          </label>
        ))}
      </div>

      <p className="mt-4 text-sm font-semibold text-foreground">Tom do atendimento</p>
      <div className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-muted p-1" role="radiogroup" aria-label="Tom do atendimento">
        {TONS.map((opcao) => (
          <button key={opcao.id} type="button" role="radio" aria-checked={tom === opcao.id} onClick={() => setTom(opcao.id)} className={cn("min-h-[40px] rounded-lg text-sm", tom === opcao.id ? "bg-card font-semibold text-foreground shadow-sm" : "text-fg2")}>
            {opcao.nome}
          </button>
        ))}
      </div>

      <p className="mt-4 text-sm font-semibold text-foreground">Horário de silêncio</p>
      <p className="text-xs text-muted-foreground">Sem notificação neste intervalo. O trabalho continua.</p>
      <div className="mt-2 flex items-center gap-2 text-sm">
        <input type="time" aria-label="Começo do silêncio" value={silencioInicio} onChange={(e) => setSilencioInicio(e.target.value)} className="h-11 rounded-lg border border-input bg-background px-3 text-foreground" />
        <span className="text-muted-foreground">até</span>
        <input type="time" aria-label="Fim do silêncio" value={silencioFim} onChange={(e) => setSilencioFim(e.target.value)} className="h-11 rounded-lg border border-input bg-background px-3 text-foreground" />
      </div>

      <div className="mt-4 space-y-3">
        <label className="flex items-center justify-between gap-3 text-sm text-foreground">
          Resumo das 8h também por e-mail
          <Switch checked={resumoPorEmail} onCheckedChange={setResumoPorEmail} />
        </label>
        {estado.audio && (
          <label className="flex items-center justify-between gap-3 text-sm text-foreground">
            Enviar o áudio direto, sem conferir o texto
            <Switch checked={enviarDireto} onCheckedChange={setEnviarDireto} />
          </label>
        )}
      </div>

      <button type="button" onClick={salvar} disabled={salvando} className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50">
        {salvando && <Loader2 className="h-4 w-4 animate-spin" />} Salvar
      </button>

      <PoliticasDaLoja />

      <div className="mt-6 border-t border-divider pt-4">
        <p className="text-sm font-semibold text-foreground">Regras que a Nina segue</p>
        <p className="text-xs text-muted-foreground">Regra curta, em uma frase. Ex.: não ofereça brinde.</p>
        <div className="mt-2 flex gap-2">
          <input value={novaRegra} onChange={(e) => setNovaRegra(e.target.value.slice(0, 500))} aria-label="Nova regra" className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm text-foreground" />
          <button type="button" onClick={ensinar} disabled={novaRegra.trim().length < 3} className="min-h-[44px] rounded-lg border border-primary/40 px-3 text-sm font-semibold text-primary disabled:opacity-50">
            Ensinar
          </button>
        </div>
        <ul className="mt-3 space-y-2">
          {aprendizados.map((item) => (
            <li key={item.id} className="flex items-start justify-between gap-3 text-sm">
              <span className={cn("text-foreground", !item.ativa && "text-muted-foreground line-through")}>{item.regra}</span>
              <Switch checked={item.ativa} onCheckedChange={() => alternarRegra(item)} aria-label={item.ativa ? "Desligar regra" : "Ligar regra"} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
