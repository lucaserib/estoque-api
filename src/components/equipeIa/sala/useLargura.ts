"use client";

import { useEffect, useState } from "react";

export function useLargura<T extends HTMLElement>() {
  const [elemento, setElemento] = useState<T | null>(null);
  const [largura, setLargura] = useState(0);
  useEffect(() => {
    if (!elemento) return;
    const observador = new ResizeObserver(([entrada]) => setLargura(Math.round(entrada.contentRect.width)));
    observador.observe(elemento);
    return () => observador.disconnect();
  }, [elemento]);
  return [setElemento, largura] as const;
}
