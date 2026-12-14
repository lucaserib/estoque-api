import type { Metadata } from "next";
import { Suspense } from "react";
import { Aprovacoes } from "@/components/equipeIa/Aprovacoes";

export const metadata: Metadata = { title: "Aprovações | Skubo" };

export default function PaginaAprovacoes() {
  return (
    <Suspense fallback={null}>
      <Aprovacoes />
    </Suspense>
  );
}
