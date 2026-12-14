import type { Metadata } from "next";
import { Suspense } from "react";
import { Planos } from "@/components/equipeIa/Planos";

export const metadata: Metadata = { title: "Planos da Equipe IA | Skubo" };

export default function PaginaPlanosDaEquipe() {
  return (
    <Suspense fallback={null}>
      <Planos />
    </Suspense>
  );
}
