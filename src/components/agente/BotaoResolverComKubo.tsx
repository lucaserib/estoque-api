"use client";

import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AvatarKubo } from "./AvatarKubo";
import { abrirKubo } from "./eventos";

interface Props {
  perguntaChave?: string | null;
  rotulo?: string;
  className?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
}

export function BotaoResolverComKubo({ perguntaChave = null, rotulo = "Resolver com o Kubo", className, variant = "outline", size = "sm" }: Props) {
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={cn("gap-1.5", className)}
      onClick={(e) => {
        e.stopPropagation();
        abrirKubo({ aba: "configurar", perguntaChave });
      }}
    >
      <AvatarKubo tamanho={18} estado="parado" />
      {rotulo}
    </Button>
  );
}
