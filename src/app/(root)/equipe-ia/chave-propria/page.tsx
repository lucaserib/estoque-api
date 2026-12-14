import type { Metadata } from "next";
import { ChavePropria } from "@/components/equipeIa/ChavePropria";

export const metadata: Metadata = { title: "Chave própria | Skubo" };

export default function PaginaChavePropria() {
  return <ChavePropria />;
}
