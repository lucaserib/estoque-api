"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { FcGoogle } from "react-icons/fc";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  BannerConvite,
  CamposAceite,
  CamposLoja,
  DADOS_LOJA_VAZIOS,
  codigoDoCookieDeOrigem,
  type Aceites,
  type DadosLoja,
} from "@/components/cadastro/CamposLoja";
import { CampoDeSenha } from "@/components/entrada/CampoDeSenha";
import type { OfertaNaEntrada } from "@/components/entrada/diasDeTeste";
import { DivisorDaEntrada, LinkDaEntrada, TituloDaEntrada } from "@/components/entrada/partes";
import { rastrearMeta } from "@/components/publico/ConsentimentoCookies";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const SENHA_MINIMA = 8;

export function FormularioDeCadastro({
  fraseDoTeste,
  oferta = null,
  avisoDoCartao = null,
}: {
  fraseDoTeste: string | null;
  oferta?: OfertaNaEntrada | null;
  avisoDoCartao?: string | null;
}) {
  const [acesso, setAcesso] = useState({ name: "", email: "", password: "", whatsapp: "" });
  const [loja, setLoja] = useState<DadosLoja>(DADOS_LOJA_VAZIOS);
  const [aceites, setAceites] = useState<Aceites>({ termos: false, marketing: false });
  const [passo, setPasso] = useState<1 | 2>(1);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const inviteToken = searchParams.get("invite");
  const refDaUrl = searchParams.get("ref");

  useEffect(() => {
    const codigo = refDaUrl?.trim().toUpperCase() || codigoDoCookieDeOrigem();
    if (codigo) setLoja((anterior) => ({ ...anterior, codigoIndicacao: anterior.codigoIndicacao || codigo }));
  }, [refDaUrl]);

  useEffect(() => {
    if (!inviteToken) return;
    fetch(`/api/convites/${inviteToken}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.email) setAcesso((prev) => ({ ...prev, email: data.email }));
      });
  }, [inviteToken]);

  const validarPrimeiroPasso = (): boolean => {
    if (!acesso.name.trim() || !acesso.email.trim()) {
      setError("Preencha nome e e-mail.");
      return false;
    }
    if (acesso.password.length < SENHA_MINIMA) {
      setError(`A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`);
      return false;
    }
    setError("");
    return true;
  };

  const continuar = () => {
    if (validarPrimeiroPasso()) setPasso(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validarPrimeiroPasso()) {
      setPasso(1);
      return;
    }
    if (!inviteToken && (!loja.nomeLoja.trim() || !loja.faixaPedidosMes)) {
      setError("Conte o nome da loja e quantos pedidos ela tem por mês.");
      return;
    }
    if (!aceites.termos) {
      setError("Para criar a conta, aceite os Termos de uso e a Política de Privacidade.");
      return;
    }
    setError("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...acesso,
          ...(inviteToken ? {} : loja),
          inviteToken,
          aceitouTermos: aceites.termos,
          aceitouMarketing: aceites.marketing,
        }),
      });

      const corpo = await res.json().catch(() => null);
      if (!res.ok) {
        setError(corpo?.error ?? "Não foi possível criar a conta.");
        return;
      }
      if (corpo?.eventoId) rastrearMeta("CompleteRegistration", corpo.eventoId);

      const entrou = await signIn("credentials", {
        email: acesso.email,
        password: acesso.password,
        redirect: false,
      });
      if (entrou?.ok) {
        window.location.href = inviteToken ? "/" : "/comecar";
        return;
      }
      router.push("/login");
    } catch {
      setError("Ocorreu um erro ao criar sua conta. Tente novamente.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = () => {
    setIsLoading(true);
    signIn("google", { callbackUrl: inviteToken ? "/" : "/boas-vindas" });
  };

  const subtitulo = inviteToken
    ? "Você foi convidado para o Skubo. Defina sua senha para concluir o cadastro."
    : [fraseDoTeste, oferta ? oferta.preco : "Comece a controlar seu estoque em minutos."].filter(Boolean).join(" ");

  return (
    <div className="w-full" data-alinhar="topo">
      <TituloDaEntrada titulo="Crie sua conta" subtitulo={subtitulo} chamada={inviteToken ? null : oferta?.frase} />

      <div className={cn("mt-7", passo === 2 && "hidden sm:block")}>
        <Button type="button" variant="outline" size="lg" onClick={handleGoogleSignIn} disabled={isLoading} className="w-full [&_svg]:size-[18px]">
          <FcGoogle aria-hidden />
          Cadastrar com o Google
        </Button>
        <DivisorDaEntrada texto="ou use seu e-mail" />
      </div>

      {!inviteToken && refDaUrl && <BannerConvite codigo={refDaUrl} />}

      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <div className={cn("space-y-4", passo === 2 && "hidden sm:block")}>
          <div className="space-y-1.5">
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="Seu e-mail"
              value={acesso.email}
              onChange={(e) => setAcesso({ ...acesso, email: e.target.value })}
              required
              readOnly={!!inviteToken}
              altura="lg"
              className="read-only:opacity-60"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="name">Seu nome</Label>
            <Input
              id="name"
              name="name"
              type="text"
              autoComplete="name"
              placeholder="Nome e sobrenome"
              value={acesso.name}
              onChange={(e) => setAcesso({ ...acesso, name: e.target.value })}
              required
              altura="lg"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Senha</Label>
            <CampoDeSenha
              id="password"
              name="password"
              minLength={SENHA_MINIMA}
              autoComplete="new-password"
              placeholder={`Pelo menos ${SENHA_MINIMA} caracteres`}
              value={acesso.password}
              onChange={(e) => setAcesso({ ...acesso, password: e.target.value })}
              required
            />
          </div>
          {!inviteToken && (
            <div className="space-y-1.5">
              <Label htmlFor="whatsapp">
                WhatsApp <span className="font-normal text-muted-foreground">(opcional)</span>
              </Label>
              <Input
                id="whatsapp"
                name="whatsapp"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="(11) 99999-9999"
                value={acesso.whatsapp}
                onChange={(e) => setAcesso({ ...acesso, whatsapp: e.target.value })}
                altura="lg"
              />
            </div>
          )}
          {!inviteToken && (
            <Button type="button" size="lg" onClick={continuar} className="w-full sm:hidden">
              Continuar
            </Button>
          )}
        </div>

        <div className={cn("space-y-4", !inviteToken && passo === 1 && "hidden sm:block")}>
          {!inviteToken && (
            <>
              <Button type="button" variant="ghost" size="sm" onClick={() => setPasso(1)} className="-ml-2 text-muted-foreground sm:hidden">
                <ArrowLeft aria-hidden />
                Voltar
              </Button>
              <h2 className="border-t border-border pt-4 text-base font-semibold text-foreground">Sobre a sua loja</h2>
              <CamposLoja dados={loja} aoMudar={setLoja} />
            </>
          )}
          <CamposAceite aceites={aceites} aoMudar={setAceites} />
          {error && <Alert variant="destructive">{error}</Alert>}
          <Button type="submit" size="lg" disabled={isLoading} className="w-full">
            {isLoading ? "Criando conta..." : "Criar conta"}
          </Button>
          {avisoDoCartao && !inviteToken && (
            <p className="text-xs leading-relaxed text-muted-foreground" data-testid="aviso-cartao">
              {avisoDoCartao}
            </p>
          )}
        </div>
        {error && passo === 1 && <Alert variant="destructive" className="sm:hidden">{error}</Alert>}
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Já tem uma conta? <LinkDaEntrada href="/login">Faça login</LinkDaEntrada>
      </p>
    </div>
  );
}
