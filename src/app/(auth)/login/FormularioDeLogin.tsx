"use client";

import { signIn } from "next-auth/react";
import { useState } from "react";
import { FcGoogle } from "react-icons/fc";
import Link from "next/link";
import { CampoDeSenha } from "@/components/entrada/CampoDeSenha";
import type { OfertaNaEntrada } from "@/components/entrada/diasDeTeste";
import { DivisorDaEntrada, LinkDaEntrada, TituloDaEntrada } from "@/components/entrada/partes";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function destinoAposLogin(): string {
  if (typeof window === "undefined") return "/";
  const destino = new URLSearchParams(window.location.search).get("callbackUrl");
  if (!destino || !destino.startsWith("/") || destino.startsWith("//")) return "/";
  return destino;
}

function mensagemDeErro(codigo: string | undefined): string {
  if (codigo && /muitas tentativas|bloquead/i.test(codigo)) return codigo;
  return "E-mail ou senha inválidos";
}

export function FormularioDeLogin({ fraseDoTeste, oferta = null }: { fraseDoTeste: string | null; oferta?: OfertaNaEntrada | null }) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [falhas, setFalhas] = useState(0);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    const formData = new FormData(e.currentTarget);
    const email = formData.get("email") as string;
    const password = formData.get("password") as string;

    try {
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (result?.error) {
        setError(mensagemDeErro(result.error));
        setFalhas((atual) => atual + 1);
        return;
      }

      window.location.href = destinoAposLogin();
    } catch (error) {
      setError("Ocorreu um erro ao tentar fazer login");
      console.error("Login error:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = () => {
    setIsLoading(true);
    signIn("google", { callbackUrl: destinoAposLogin() });
  };

  return (
    <div className="w-full">
      {oferta ? (
        <TituloDaEntrada titulo="Entrar no Skubo" chamada={`${oferta.frase} ${oferta.preco}`} />
      ) : (
        <TituloDaEntrada titulo="Entrar no Skubo" subtitulo="Estoque, lucro e equipe de IA para quem vende no Mercado Livre." />
      )}

      <Button type="button" variant="outline" size="lg" onClick={handleGoogleSignIn} disabled={isLoading} className="mt-7 w-full [&_svg]:size-[18px]">
        <FcGoogle aria-hidden />
        Entrar com o Google
      </Button>

      <DivisorDaEntrada texto="ou com e-mail" />

      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-1.5">
          <Label htmlFor="email">E-mail</Label>
          <Input id="email" name="email" type="email" autoComplete="email" placeholder="Seu e-mail" required altura="lg" />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="password">Senha</Label>
            <LinkDaEntrada href="/esqueci-senha" className="text-sm">
              Esqueci minha senha
            </LinkDaEntrada>
          </div>
          <CampoDeSenha id="password" name="password" autoComplete="current-password" placeholder="Sua senha" required />
        </div>

        {error && (
          <Alert variant="destructive">
            {error}
            {falhas >= 2 && (
              <p className="mt-2 text-foreground">
                Se você criou a conta com o Google, use o botão &quot;Entrar com o Google&quot;. Esqueceu a senha?{" "}
                <Link href="/esqueci-senha" className="font-medium text-primary hover:underline">
                  Crie uma nova
                </Link>
                .
              </p>
            )}
          </Alert>
        )}

        <Button type="submit" size="lg" disabled={isLoading} className="w-full">
          {isLoading ? "Entrando…" : "Entrar"}
        </Button>
      </form>

      <div className="mt-6 space-y-1 text-center text-sm">
        <p className="text-muted-foreground">
          Ainda não tem conta? <LinkDaEntrada href="/register">Criar conta grátis</LinkDaEntrada>
        </p>
        {fraseDoTeste && <p className="text-xs text-muted-foreground">{fraseDoTeste}</p>}
      </div>
    </div>
  );
}
