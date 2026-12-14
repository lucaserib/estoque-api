"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

const POLITICAS = [
  { tipo: "TROCA", nome: "Troca e devolução", exemplo: "Ex.: aceitamos troca em até 7 dias depois do recebimento, na embalagem original." },
  { tipo: "GARANTIA", nome: "Garantia", exemplo: "Ex.: 90 dias contra defeito de fabricação." },
  { tipo: "NOTA_FISCAL", nome: "Nota fiscal", exemplo: "Ex.: todas as vendas saem com nota fiscal." },
  { tipo: "ENVIO", nome: "Envio", exemplo: "Ex.: postamos no mesmo dia útil para compras até 14h." },
  { tipo: "HORARIO", nome: "Horário de atendimento", exemplo: "Ex.: segunda a sexta, das 9h às 18h." },
  { tipo: "OUTRA", nome: "Outra regra da loja", exemplo: "Ex.: não vendemos no atacado." },
] as const;

type Textos = Record<(typeof POLITICAS)[number]["tipo"], string>;

const VAZIO: Textos = { TROCA: "", GARANTIA: "", NOTA_FISCAL: "", ENVIO: "", HORARIO: "", OUTRA: "" };

export function PoliticasDaLoja() {
  const [textos, setTextos] = useState<Textos>(VAZIO);
  const [salvos, setSalvos] = useState<Textos>(VAZIO);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    fetch("/api/equipe-ia/politicas")
      .then((r) => (r.ok ? r.json() : { politicas: [] }))
      .then((dados: { politicas?: Array<{ tipo: keyof Textos; texto: string }> }) => {
        const lidos = { ...VAZIO };
        for (const politica of dados.politicas ?? []) lidos[politica.tipo] = politica.texto;
        setTextos(lidos);
        setSalvos(lidos);
      })
      .catch(() => {})
      .finally(() => setCarregando(false));
  }, []);

  const mudou = POLITICAS.some((p) => textos[p.tipo].trim() !== salvos[p.tipo].trim());

  const salvar = async () => {
    setSalvando(true);
    const resposta = await fetch("/api/equipe-ia/politicas", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ politicas: POLITICAS.map((p) => ({ tipo: p.tipo, texto: textos[p.tipo].trim() })) }),
    });
    const dados = await resposta.json().catch(() => ({}));
    setSalvando(false);
    if (!resposta.ok) return toast.error(dados.error ?? "Não consegui salvar as políticas.");
    setSalvos({ ...textos });
    toast.success("Políticas salvas. A equipe já usa nas respostas.");
  };

  return (
    <div className="mt-6 border-t border-divider pt-4">
      <p className="text-sm font-semibold text-foreground">Políticas da loja</p>
      <p className="text-xs text-muted-foreground">A equipe só afirma o que está aqui, no anúncio ou numa resposta que você já aprovou. Deixe em branco o que não vale para a sua loja.</p>
      <div className="mt-3 space-y-3">
        {POLITICAS.map((politica) => (
          <label key={politica.tipo} className="block text-sm">
            <span className="text-foreground">{politica.nome}</span>
            <textarea
              value={textos[politica.tipo]}
              onChange={(e) => setTextos((atual) => ({ ...atual, [politica.tipo]: e.target.value.slice(0, 1000) }))}
              placeholder={politica.exemplo}
              rows={2}
              disabled={carregando}
              className="mt-1 w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground disabled:opacity-60"
            />
          </label>
        ))}
      </div>
      <button
        type="button"
        onClick={salvar}
        disabled={!mudou || salvando}
        className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-primary/40 text-sm font-semibold text-primary disabled:opacity-50"
      >
        {salvando && <Loader2 className="h-4 w-4 animate-spin" />} Salvar políticas
      </button>
    </div>
  );
}
