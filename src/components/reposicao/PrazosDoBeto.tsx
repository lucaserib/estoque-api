"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface PrazoAberto {
  tipo: "ENVIO" | "COMPRA";
  id: string;
  titulo: string;
  limite: string;
  dias: number;
  href: string;
  tarefaId: string | null;
  limiteTexto: string;
}

interface PrazosAbertos {
  prazos: PrazoAberto[];
  quadro: { id: string; nome: string; href: string } | null;
}

type Carga = { situacao: "CARREGANDO" } | { situacao: "ERRO" } | { situacao: "PRONTO"; dados: PrazosAbertos };

export function PrazosDoBeto() {
  const [carga, setCarga] = useState<Carga>({ situacao: "CARREGANDO" });

  useEffect(() => {
    let vivo = true;
    fetch("/api/reposicao/prazos-abertos", { cache: "no-store" })
      .then(async (resposta) => {
        if (!resposta.ok) throw new Error();
        const dados = (await resposta.json()) as Partial<PrazosAbertos>;
        if (vivo) setCarga({ situacao: "PRONTO", dados: { prazos: Array.isArray(dados.prazos) ? dados.prazos : [], quadro: dados.quadro ?? null } });
      })
      .catch(() => {
        if (vivo) setCarga({ situacao: "ERRO" });
      });
    return () => {
      vivo = false;
    };
  }, []);

  const prazos = carga.situacao === "PRONTO" ? carga.dados.prazos : [];
  const quadro = carga.situacao === "PRONTO" ? carga.dados.quadro : null;

  return (
    <div className="mt-4" data-testid="prazos-do-beto">
      <h3 className="text-sm font-semibold text-foreground">Prazos</h3>
      {carga.situacao === "CARREGANDO" ? (
        <p className="mt-1 text-sm text-muted-foreground">Carregando os prazos…</p>
      ) : carga.situacao === "ERRO" ? (
        <p className="mt-1 text-sm text-muted-foreground">Não deu para carregar os prazos agora.</p>
      ) : prazos.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">Nenhum prazo vence nos próximos 7 dias.</p>
      ) : (
        <ul className="mt-1 divide-y divide-divider">
          {prazos.map((prazo) => {
            const atrasado = prazo.dias < 0;
            const urgente = prazo.dias <= 1;
            return (
              <li key={`${prazo.tipo}-${prazo.id}`}>
                <Link href={prazo.href} data-prazo={prazo.id} data-urgente={urgente ? "true" : undefined} className="group block py-2.5">
                  <span className="block text-sm font-medium text-foreground underline-offset-4 group-hover:underline">{prazo.titulo}</span>
                  <span className={cn("mt-0.5 flex items-center gap-1 text-sm", atrasado ? "font-medium text-destructive-text" : urgente ? "font-medium text-warning-text" : "text-muted-foreground")}>
                    {urgente && <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden />}
                    {prazo.limiteTexto}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {quadro && (
        <Link href={quadro.href} className="mt-1 inline-flex min-h-[40px] items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline">
          Abrir o quadro <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      )}
    </div>
  );
}
