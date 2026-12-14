import type { Metadata } from "next";
import { PaginaDoAgente } from "@/components/equipeIa/PaginaDoAgente";

export const metadata: Metadata = { title: "Agente | Skubo" };

export default async function PaginaAgente({ params }: { params: Promise<{ agente: string }> }) {
  const { agente } = await params;
  return <PaginaDoAgente agente={agente} />;
}
