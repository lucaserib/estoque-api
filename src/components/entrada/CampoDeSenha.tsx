"use client";

import { forwardRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, type InputProps } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const CampoDeSenha = forwardRef<HTMLInputElement, Omit<InputProps, "type">>(function CampoDeSenha({ className, ...props }, ref) {
  const [visivel, setVisivel] = useState(false);
  return (
    <div className="relative">
      <Input ref={ref} type={visivel ? "text" : "password"} altura="lg" className={cn("pr-24", className)} {...props} />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-pressed={visivel}
        aria-controls={props.id}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setVisivel((atual) => !atual)}
        className="absolute right-1.5 top-1.5 text-muted-foreground hover:text-foreground"
      >
        {visivel ? "Ocultar" : "Mostrar"}
      </Button>
    </div>
  );
});
