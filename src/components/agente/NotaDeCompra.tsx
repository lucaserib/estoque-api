"use client";

import { useRef, useState } from "react";
import { FileText } from "lucide-react";

export const MAXIMO_NOTAS = 20;
export const TAMANHO_MAXIMO_NOTA = 2 * 1024 * 1024;

interface Props {
  carregando: boolean;
  aoEnviar: (arquivos: File[]) => void;
}

export function NotaDeCompra({ carregando, aoEnviar }: Props) {
  const entrada = useRef<HTMLInputElement | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={carregando}
        onClick={() => entrada.current?.click()}
        className="flex min-h-9 items-center gap-1.5 rounded-full border border-dashed border-primary/50 px-3 text-xs font-medium text-primary hover:bg-primary/5 disabled:opacity-50"
      >
        <FileText className="h-3.5 w-3.5" />
        Tenho a nota de compra (XML)
      </button>
      <input
        ref={entrada}
        type="file"
        accept=".xml,text/xml,application/xml"
        multiple
        className="sr-only"
        aria-label="Enviar XML da nota de compra"
        data-testid="entrada-nfe"
        onChange={(e) => {
          const arquivos = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (arquivos.length === 0) return;
          if (arquivos.length > MAXIMO_NOTAS) {
            setErro(`Envie até ${MAXIMO_NOTAS} notas por vez.`);
            return;
          }
          if (arquivos.some((a) => a.size > TAMANHO_MAXIMO_NOTA)) {
            setErro("Cada XML pode ter até 2 MB.");
            return;
          }
          setErro(null);
          aoEnviar(arquivos);
        }}
      />
      {erro && (
        <p className="text-xs text-destructive" role="alert">
          {erro}
        </p>
      )}
    </div>
  );
}
