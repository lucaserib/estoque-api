"use client";

import { useState } from "react";
import { Inbox, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SectionCard } from "@/components/ui/section-card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export function PainelAdmin({
  titulo,
  children,
  acao,
  className,
}: {
  titulo: string;
  children: React.ReactNode;
  acao?: React.ReactNode;
  className?: string;
}) {
  return (
    <SectionCard title={titulo} actions={acao} className={cn("min-w-0", className)}>
      {children}
    </SectionCard>
  );
}

export function TabelaAdmin({
  colunas,
  linhas,
  vazio = "Nada por aqui.",
}: {
  colunas: Array<{ titulo: string; alinhar?: "direita" }>;
  linhas: React.ReactNode[][];
  vazio?: string;
}) {
  if (linhas.length === 0) return <EmptyState icon={Inbox} title={vazio} className="gap-2 px-4 py-6 [&_p:first-child]:text-sm" />;
  return (
    <div className="-mx-5">
      <Table style={{ minWidth: Math.max(360, colunas.length * 120) }} className="[&_td:first-child]:pl-5 [&_td:last-child]:pr-5 [&_th:first-child]:pl-5 [&_th:last-child]:pr-5">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {colunas.map((coluna) => (
              <TableHead key={coluna.titulo} className={cn(coluna.alinhar === "direita" && "text-right")}>
                {coluna.titulo}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {linhas.map((linha, i) => (
            <TableRow key={i}>
              {linha.map((celula, j) => (
                <TableCell key={j} className={cn("align-top", colunas[j]?.alinhar === "direita" && "text-right tabular-nums")}>
                  {celula}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function BarraDeFiltros({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "-mx-5 -mt-5 mb-5 grid grid-cols-2 gap-x-3 gap-y-2 border-b border-divider px-5 py-4 sm:flex sm:flex-wrap sm:items-end",
        className
      )}
    >
      {children}
    </div>
  );
}

export function CampoDoFiltro({ rotulo, children, className }: { rotulo: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("grid min-w-0 gap-1 text-xs text-muted-foreground", className)}>
      {rotulo}
      {children}
    </label>
  );
}

export function CampoDeBusca({
  valor,
  aoMudar,
  placeholder,
  rotulo,
  className,
}: {
  valor: string;
  aoMudar: (valor: string) => void;
  placeholder: string;
  rotulo: string;
  className?: string;
}) {
  return (
    <label className={cn("relative col-span-2 block sm:w-72", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 z-20 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input value={valor} onChange={(e) => aoMudar(e.target.value)} placeholder={placeholder} className="pl-9" aria-label={rotulo} />
    </label>
  );
}

export function EstadoDaCarga({
  falhou,
  aoTentarDeNovo,
  titulo = "Não foi possível carregar esta tela.",
  className,
}: {
  falhou: boolean;
  aoTentarDeNovo?: () => void;
  titulo?: string;
  className?: string;
}) {
  if (falhou) return <ErrorState title={titulo} onRetry={aoTentarDeNovo} />;
  return <Skeleton className={cn("h-96 w-full rounded-card", className)} />;
}

export async function chamarAdmin<T = Record<string, unknown>>(
  url: string,
  metodo: "POST" | "PUT" | "PATCH" | "DELETE",
  corpo?: unknown
): Promise<T> {
  const resposta = await fetch(url, {
    method: metodo,
    headers: { "Content-Type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) throw new Error(dados?.error ?? "Não foi possível concluir.");
  return dados as T;
}

export function DialogoAcaoAdmin({
  aberto,
  aoFechar,
  titulo,
  descricao,
  rotuloConfirmar = "Confirmar",
  perigoso = false,
  children,
  aoConfirmar,
  bloquearConfirmar = false,
}: {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  descricao?: string;
  rotuloConfirmar?: string;
  perigoso?: boolean;
  children?: React.ReactNode;
  aoConfirmar: (motivo: string) => Promise<string | void>;
  bloquearConfirmar?: boolean;
}) {
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);

  const confirmar = async () => {
    if (motivo.trim().length < 3) {
      toast.error("Escreva o motivo da ação.");
      return;
    }
    setEnviando(true);
    try {
      const mensagem = await aoConfirmar(motivo.trim());
      toast.success(mensagem || "Feito.");
      setMotivo("");
      aoFechar();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível concluir.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(valor) => !valor && aoFechar()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          {descricao && <DialogDescription>{descricao}</DialogDescription>}
        </DialogHeader>
        <div className="space-y-4">
          {children}
          <div className="space-y-1.5">
            <Label htmlFor="motivo-acao">Motivo (vai para a auditoria)</Label>
            <Textarea id="motivo-acao" value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={2} maxLength={1000} />
          </div>
        </div>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={aoFechar} disabled={enviando}>
            Voltar
          </Button>
          <Button variant={perigoso ? "destructive" : "default"} onClick={confirmar} disabled={enviando || bloquearConfirmar}>
            {enviando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {rotuloConfirmar}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export const ROTULO_SITUACAO: Record<string, { texto: string; tom: "success" | "info" | "warning" | "critical" | "neutral" }> = {
  TESTE: { texto: "Em teste", tom: "info" },
  ATIVA: { texto: "Ativa", tom: "success" },
  INADIMPLENTE: { texto: "Inadimplente", tom: "critical" },
  VENCIDA: { texto: "Vencida", tom: "warning" },
  CANCELADA: { texto: "Cancelada", tom: "neutral" },
  BLOQUEADA: { texto: "Bloqueada", tom: "critical" },
};

export function baixarArquivo(url: string) {
  const link = document.createElement("a");
  link.href = url;
  link.rel = "noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
}
