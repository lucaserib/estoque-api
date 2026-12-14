"use client";

import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { abrirKubo } from "@/components/agente/eventos";

export function PedirAEquipe({ contexto, rotulo = "Pedir à equipe" }: { contexto: string; rotulo?: string }) {
  return (
    <Button type="button" variant="outline" className="gap-2" onClick={() => abrirKubo({ aba: "equipe", pergunta: `${contexto}: ` })}>
      <Users className="h-4 w-4" aria-hidden="true" />
      {rotulo}
    </Button>
  );
}
