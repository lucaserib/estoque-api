"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { EstadoDaSala } from "@/modules/equipeIa/sala";
import { BarraDePedido } from "./BarraDePedido";

export function AbaEquipe({
  aoNavegar,
  pedidoInicial = null,
  textoInicial = null,
}: {
  aoNavegar: () => void;
  pedidoInicial?: { texto: string; chave: number } | null;
  textoInicial?: { texto: string; chave: number } | null;
}) {
  const caminho = usePathname();
  const [estado, setEstado] = useState<EstadoDaSala | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/equipe-ia/estado", { cache: "no-store" })
      .then(async (r) => {
        const corpo = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(corpo.error ?? "A Equipe IA não abriu agora.");
        setEstado(corpo as EstadoDaSala);
      })
      .catch((e: Error) => setErro(e.message));
  }, []);

  if (erro) return <p className="m-4 rounded-lg bg-muted px-3 py-3 text-sm text-fg2">{erro}</p>;
  if (!estado) return <p className="m-4 text-sm text-muted-foreground">Abrindo a equipe…</p>;
  const nomes = Object.fromEntries(estado.agentes.map((a) => [a.id, a.nome]));

  return (
    <div className="space-y-4 p-4">
      <p className="text-sm text-fg2">
        Peça para a equipe, por texto{estado.audio ? " ou áudio" : ""}. Eu divido o trabalho e respondo aqui. Cada pedido usa até 5 créditos.
      </p>
      {estado.totalEsperando > 0 && (
        <Link href="/equipe-ia/aprovacoes" onClick={aoNavegar} className="flex min-h-[44px] items-center justify-between rounded-lg border border-warning/40 bg-warning/[0.08] px-3 text-sm font-medium text-foreground">
          {estado.totalEsperando} {estado.totalEsperando === 1 ? "decisão espera" : "decisões esperam"} por você
          <span className="text-primary">Ver</span>
        </Link>
      )}
      {estado.podePedir ? (
        <BarraDePedido audio={estado.audio} enviarAudioDireto={estado.config.enviarAudioDireto} avisoDitadoVisto={estado.config.avisoDitadoVisto} pagina={caminho} nomes={nomes} compacta pedidoInicial={pedidoInicial} textoInicial={textoInicial} />
      ) : (
        <p className="text-sm text-muted-foreground">Seu papel só acompanha a equipe.</p>
      )}
      <Link href="/equipe-ia" onClick={aoNavegar} className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary underline-offset-4 hover:underline">
        Abrir a Sala de comando
      </Link>
    </div>
  );
}
