"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CampoDeSenha } from "@/components/entrada/CampoDeSenha";
import { LinkDaEntrada, TituloDaEntrada } from "@/components/entrada/partes";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

const SENHA_MINIMA = 8;

export function FormularioRedefinirSenha() {
  const token = useSearchParams().get("token") ?? "";
  const [enviando, setEnviando] = useState(false);
  const [concluido, setConcluido] = useState(false);
  const [erro, setErro] = useState<string | null>(token ? null : "Link inválido. Peça um novo.");

  const enviar = async (evento: React.FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    const dados = new FormData(evento.currentTarget);
    const senha = String(dados.get("senha") ?? "");
    const confirmacao = String(dados.get("confirmacao") ?? "");
    if (senha.length < SENHA_MINIMA) {
      setErro(`A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`);
      return;
    }
    if (senha !== confirmacao) {
      setErro("As duas senhas não são iguais.");
      return;
    }
    setEnviando(true);
    setErro(null);
    try {
      const resposta = await fetch("/api/auth/senha/redefinir", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, senha }),
      });
      const corpo = await resposta.json().catch(() => null);
      if (!resposta.ok) throw new Error(corpo?.error ?? "Não foi possível trocar a senha.");
      setConcluido(true);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível trocar a senha.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="w-full">
      <TituloDaEntrada titulo="Criar nova senha" subtitulo="Depois da troca, os outros aparelhos saem da sua conta." />

      <div className="mt-7">
        {concluido ? (
          <div className="space-y-4">
            <Alert variant="success" role="status">
              Senha alterada. Entre com a nova senha.
            </Alert>
            <Button asChild size="lg" className="w-full">
              <Link href="/login">Entrar</Link>
            </Button>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={enviar}>
            <div className="space-y-1.5">
              <Label htmlFor="senha">Nova senha</Label>
              <CampoDeSenha id="senha" name="senha" autoComplete="new-password" minLength={SENHA_MINIMA} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirmacao">Repita a nova senha</Label>
              <CampoDeSenha id="confirmacao" name="confirmacao" autoComplete="new-password" minLength={SENHA_MINIMA} required />
            </div>
            {erro && (
              <Alert variant="destructive">
                {erro}{" "}
                {/expirou|inválido|usado/i.test(erro) && (
                  <Link href="/esqueci-senha" className="font-medium text-primary hover:underline">
                    Pedir outro link
                  </Link>
                )}
              </Alert>
            )}
            <Button type="submit" size="lg" disabled={enviando || !token} className="w-full">
              {enviando ? "Salvando..." : "Salvar nova senha"}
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
