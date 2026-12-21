"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { TituloDaEntrada } from "@/components/entrada/partes";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function ConfirmacaoEmail() {
  const token = useSearchParams().get("token") ?? "";
  const { status, update } = useSession();
  const [estado, setEstado] = useState<"confirmando" | "ok" | "erro">("confirmando");
  const [mensagem, setMensagem] = useState("");
  const enviado = useRef(false);

  useEffect(() => {
    if (enviado.current) return;
    enviado.current = true;
    if (!token) {
      setEstado("erro");
      setMensagem("Link inválido. Peça um novo.");
      return;
    }
    fetch("/api/auth/email/confirmar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => null);
        if (!resposta.ok) throw new Error(corpo?.error ?? "Não foi possível confirmar.");
        setEstado("ok");
      })
      .catch((e: unknown) => {
        setEstado("erro");
        setMensagem(e instanceof Error ? e.message : "Não foi possível confirmar.");
      });
  }, [token]);

  useEffect(() => {
    if (estado === "ok" && status === "authenticated") update({ recarregar: true }).catch(() => {});
  }, [estado, status, update]);

  return (
    <div className="w-full">
      <TituloDaEntrada titulo="Confirmar e-mail" />
      <div className="mt-6 space-y-4">
        {estado === "confirmando" && <p className="text-sm text-muted-foreground">Confirmando...</p>}
        {estado === "ok" && (
          <Alert variant="success" role="status">
            Pronto! Seu e-mail está confirmado.
          </Alert>
        )}
        {estado === "erro" && <Alert variant="destructive">{mensagem} Entre na sua conta e use &quot;Reenviar link&quot; no aviso do topo.</Alert>}
        {estado !== "confirmando" && (
          <Button asChild size="lg" className="w-full">
            <Link href={status === "authenticated" ? "/" : "/login"}>{status === "authenticated" ? "Ir para o Skubo" : "Entrar"}</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
