"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import "../../styles/global.css";
import { CascaSolta } from "@/components/publico/CascaSolta";
import { Button } from "@/components/ui/button";
import { classesDasFontes } from "./fontes";

const TEMA_ANTES_DE_PINTAR = `(function(){try{var a=localStorage.getItem("skubo-theme");var b=localStorage.getItem("theme");var escuro=a==="ESCURO"||(a!=="CLARO"&&(b==="dark"||((!b||b==="system")&&window.matchMedia("(prefers-color-scheme: dark)").matches)));document.documentElement.classList.toggle("dark",escuro);}catch(e){}})();`;

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
      Sentry.captureException(error);
    }
  }, [error]);

  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: TEMA_ANTES_DE_PINTAR }} />
      </head>
      <body className={`${classesDasFontes} bg-background font-sans text-foreground antialiased`}>
        <CascaSolta>
          <div className="space-y-6 text-center">
            <div className="space-y-2">
              <h1 className="font-display text-2xl font-semibold text-foreground sm:text-title">Algo deu errado</h1>
              <p className="text-sm text-muted-foreground">Nossa equipe já foi notificada. Tente recarregar a página.</p>
            </div>
            <Button type="button" onClick={reset}>
              Tentar de novo
            </Button>
          </div>
        </CascaSolta>
      </body>
    </html>
  );
}
