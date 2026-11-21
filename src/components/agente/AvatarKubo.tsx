"use client";

import { useId } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

export type EstadoAvatar = "parado" | "ouvindo" | "pensando" | "falando" | "comemorando";

const CLASSE_ESTADO: Record<EstadoAvatar, string> = {
  parado: "kubo-parado",
  ouvindo: "kubo-ouvindo",
  pensando: "kubo-pensando",
  falando: "kubo-falando",
  comemorando: "kubo-comemorando",
};

export function AvatarKubo({
  estado = "parado",
  imagemUrl,
  nome = "Kubo",
  tamanho = 40,
  className,
}: {
  estado?: EstadoAvatar;
  imagemUrl?: string | null;
  nome?: string;
  tamanho?: number;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  return (
    <span
      className={cn("kubo-avatar relative inline-flex shrink-0 items-center justify-center", CLASSE_ESTADO[estado], className)}
      style={{ width: tamanho, height: tamanho }}
      role="img"
      aria-label={`${nome}${estado === "pensando" ? ", pensando" : estado === "ouvindo" ? ", ouvindo" : ""}`}
    >
      <span className="kubo-aro" aria-hidden="true" />
      {imagemUrl ? (
        <Image src={imagemUrl} alt="" width={tamanho} height={tamanho} unoptimized className="kubo-corpo h-full w-full rounded-full object-cover" />
      ) : (
        <svg viewBox="92 40 328 430" className="kubo-corpo h-full w-full" aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id={`${id}e`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#7C5CFF" />
              <stop offset="1" stopColor="#5B3DF5" />
            </linearGradient>
            <linearGradient id={`${id}d`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#4A2EE0" />
              <stop offset="1" stopColor="#3519B8" />
            </linearGradient>
            <linearGradient id={`${id}t`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#45F0C0" />
              <stop offset="1" stopColor="#14C497" />
            </linearGradient>
          </defs>
          <g className="kubo-tampa">
            <path d="M106 151 L256 237.6 L256 263.6 L106 177 Z" fill={`url(#${id}t)`} opacity={0.85} />
            <path d="M256 237.6 L406 151 L406 177 L256 263.6 Z" fill={`url(#${id}t)`} opacity={0.7} />
            <path d="M106 151 L256 237.6 L406 151 L256 64.4 Z" fill={`url(#${id}t)`} />
          </g>
          <path d="M106 211 L256 297.6 L256 447.6 L106 361 Z" fill={`url(#${id}e)`} />
          <path d="M256 297.6 L406 211 L406 361 L256 447.6 Z" fill={`url(#${id}d)`} />
          <g className="kubo-rosto" fill="#FFFFFF">
            <ellipse className="kubo-olho" cx="166" cy="314" rx="13" ry="17" />
            <ellipse className="kubo-olho" cx="216" cy="343" rx="13" ry="17" />
            <path className="kubo-boca" d="M170 372 Q192 392 214 384" stroke="#FFFFFF" strokeWidth="9" fill="none" strokeLinecap="round" />
          </g>
        </svg>
      )}
    </span>
  );
}
