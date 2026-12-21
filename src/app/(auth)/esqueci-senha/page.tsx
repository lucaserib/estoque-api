"use client";

import { useState } from "react";
import { LinkDaEntrada, TituloDaEntrada } from "@/components/entrada/partes";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function EsqueciSenhaPage() {
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const enviar = async (evento: React.FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    setEnviando(true);
    setErro(null);
    const email = String(new FormData(evento.currentTarget).get("email") ?? "");
    try {
      const resposta = await fetch("/api/auth/senha/esqueci", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const corpo = await resposta.json().catch(() => null);
      if (!resposta.ok) throw new Error(corpo?.error ?? "Não foi possível enviar agora.");
      setMensagem(corpo.mensagem);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível enviar agora.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="w-full">
      <TituloDaEntrada titulo="Esqueci minha senha" subtitulo="Informe o e-mail da sua conta. Mandamos um link para você criar uma nova senha." />

      <div className="mt-7">
        {mensagem ? (
          <Alert variant="success" role="status">
            {mensagem}
          </Alert>
        ) : (
          <form className="space-y-4" onSubmit={enviar}>
            <div className="space-y-1.5">
              <Label htmlFor="email">E-mail</Label>
              <Input id="email" name="email" type="email" autoComplete="email" placeholder="Seu e-mail" required altura="lg" />
            </div>
            {erro && <Alert variant="destructive">{erro}</Alert>}
            <Button type="submit" size="lg" disabled={enviando} className="w-full">
              {enviando ? "Enviando..." : "Enviar link"}
            </Button>
          </form>
        )}
      </div>

      <p className="mt-6 text-center text-sm">
        <LinkDaEntrada href="/login">Voltar para o login</LinkDaEntrada>
      </p>
    </div>
  );
}
