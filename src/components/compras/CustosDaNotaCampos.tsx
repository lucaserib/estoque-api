"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface CustosDaNotaValores {
  freteCompra: number;
  ipi: number;
  icmsSt: number;
  seguro: number;
  outrasDespesas: number;
  desconto: number;
}

export const CUSTOS_DA_NOTA_ZERADOS: CustosDaNotaValores = {
  freteCompra: 0,
  ipi: 0,
  icmsSt: 0,
  seguro: 0,
  outrasDespesas: 0,
  desconto: 0,
};

const CAMPOS: Array<{ chave: keyof CustosDaNotaValores; rotulo: string }> = [
  { chave: "freteCompra", rotulo: "Frete" },
  { chave: "ipi", rotulo: "IPI" },
  { chave: "icmsSt", rotulo: "ICMS ST" },
  { chave: "seguro", rotulo: "Seguro" },
  { chave: "outrasDespesas", rotulo: "Outras despesas" },
  { chave: "desconto", rotulo: "Desconto" },
];

function paraCentavos(texto: string): number {
  const numero = Number(texto.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(numero) && numero > 0 ? Math.round(numero * 100) : 0;
}

export function CustosDaNotaCampos({
  valores,
  onChange,
  desabilitado,
}: {
  valores: CustosDaNotaValores;
  onChange: (valores: CustosDaNotaValores) => void;
  desabilitado?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const [textos, setTextos] = useState<Record<string, string>>({});
  const extras = valores.freteCompra + valores.ipi + valores.icmsSt + valores.seguro + valores.outrasDespesas - valores.desconto;

  return (
    <div className="rounded-md border border-border/70">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
      >
        <span>
          <span className="font-medium text-foreground">Custos da nota</span>
          <span className="ml-2 text-muted-foreground">
            {extras === 0 ? "frete, IPI, ST e desconto, se a nota tiver" : `${extras > 0 ? "+" : "-"}${formatBRL(Math.abs(extras))} rateados nos itens`}
          </span>
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", aberto && "rotate-180")} />
      </button>
      {aberto && (
        <div className="grid gap-3 border-t border-border/70 p-4 sm:grid-cols-3">
          {CAMPOS.map(({ chave, rotulo }) => (
            <div key={chave}>
              <Label className="text-xs">{rotulo} (R$)</Label>
              <Input
                inputMode="decimal"
                disabled={desabilitado}
                value={textos[chave] ?? (valores[chave] ? (valores[chave] / 100).toFixed(2).replace(".", ",") : "")}
                onChange={(e) => {
                  setTextos({ ...textos, [chave]: e.target.value });
                  onChange({ ...valores, [chave]: paraCentavos(e.target.value) });
                }}
                placeholder="0,00"
              />
            </div>
          ))}
          <p className="text-xs text-muted-foreground sm:col-span-3">
            O Skubo divide esses valores entre os itens pelo valor de cada linha e soma no custo de cada unidade.
          </p>
        </div>
      )}
    </div>
  );
}
