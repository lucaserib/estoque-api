"use client";

import { useEffect, useState } from "react";
import { Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AGENTES } from "@/modules/equipeIa/agentes";
import { agenteResponsavel } from "@/modules/equipeIa/responsavel";

let quemAceita: Promise<string[]> | null = null;

function carregarQuemAceita(): Promise<string[]> {
  quemAceita ??= fetch("/api/equipe-ia/delegar")
    .then((r) => (r.ok ? r.json() : { agentes: [] }))
    .then((dados: { agentes?: string[] }) => dados.agentes ?? [])
    .catch(() => []);
  return quemAceita;
}

export function BotaoDelegar({ item }: { item: { id: string; area: string; titulo: string } }) {
  const agente = agenteResponsavel(item);
  const [pode, setPode] = useState(false);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!agente) return;
    let ativo = true;
    carregarQuemAceita().then((lista) => ativo && setPode(lista.includes(agente)));
    return () => {
      ativo = false;
    };
  }, [agente]);

  if (!agente || !pode) return null;
  const nome = AGENTES[agente].nome;

  const delegar = async () => {
    setEnviando(true);
    const resposta = await fetch("/api/equipe-ia/delegar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agente, itemId: item.id, titulo: item.titulo }),
    });
    const dados = await resposta.json().catch(() => ({}));
    setEnviando(false);
    if (!resposta.ok) return toast.error(dados.error ?? "Não consegui delegar agora.");
    toast.success(dados.status === "ACEITO" ? `${nome} recebeu e já está cuidando.` : `${nome} não pode agora. Ficou com você em Aprovações.`);
  };

  return (
    <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-primary hover:bg-primary/10 hover:text-primary" disabled={enviando} onClick={delegar}>
      <Users className="h-3.5 w-3.5" />
      Delegar a {nome}
    </Button>
  );
}
