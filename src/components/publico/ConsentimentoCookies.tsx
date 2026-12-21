"use client";

import { useEffect, useState } from "react";
import Script from "next/script";
import Link from "next/link";
import { COOKIE_CONSENTIMENTO } from "@/lib/origemCadastro";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Escolha = "todos" | "essenciais";
const EVENTO = "skubo:cookies";

function lerEscolha(): Escolha | null {
  const valor = document.cookie
    .split("; ")
    .find((parte) => parte.startsWith(`${COOKIE_CONSENTIMENTO}=`))
    ?.split("=")[1];
  return valor === "todos" || valor === "essenciais" ? valor : null;
}

export function rastrearMeta(evento: string, idEvento: string, dados: Record<string, unknown> = {}) {
  const fbq = (window as typeof window & { fbq?: (...args: unknown[]) => void }).fbq;
  if (typeof fbq === "function") fbq("track", evento, dados, { eventID: idEvento });
}

export function ConsentimentoCookies({ classeDaBarra }: { classeDaBarra?: string } = {}) {
  const [escolha, setEscolha] = useState<Escolha | null | "carregando">("carregando");
  const pixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID;

  useEffect(() => {
    setEscolha(lerEscolha());
    const atualizar = () => setEscolha(lerEscolha());
    window.addEventListener(EVENTO, atualizar);
    return () => window.removeEventListener(EVENTO, atualizar);
  }, []);

  const escolher = (valor: Escolha) => {
    const segura = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${COOKIE_CONSENTIMENTO}=${valor}; Max-Age=${365 * 86400}; Path=/; SameSite=Lax${segura}`;
    setEscolha(valor);
    window.dispatchEvent(new Event(EVENTO));
  };

  return (
    <>
      {pixelId && escolha === "todos" && (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixelId.replace(/[^0-9]/g, "")}');fbq('track','PageView');`}
        </Script>
      )}
      {escolha === null && <div aria-hidden className="h-36 w-full flex-none sm:h-20" />}
      {escolha === null && (
        <div
          role="dialog"
          aria-label="Aviso de cookies"
          className={cn("fixed inset-x-0 bottom-0 z-50 border-t border-border bg-card px-5 py-3 text-sm shadow-lift sm:px-6", classeDaBarra)}
        >
          <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-foreground">
              Usamos cookies essenciais para o Skubo funcionar e, se você aceitar, cookies de marketing para medir nossos
              anúncios. Detalhes na{" "}
              <Link href="/privacidade" className="rounded-md font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
                Política de Privacidade
              </Link>
              .
            </p>
            <div className="flex shrink-0 gap-2">
              <Button type="button" variant="outline" size="sm" className="flex-1 sm:flex-none" onClick={() => escolher("essenciais")}>
                Só essenciais
              </Button>
              <Button type="button" variant="outline" size="sm" className="flex-1 sm:flex-none" onClick={() => escolher("todos")}>
                Aceitar
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
